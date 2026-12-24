import mongoose from "mongoose";
import { log } from "@/util/log.js";
import { sendMail, inviteTemplate, volunteerTemplate } from "@/mail/index.js";
import { env } from "@/config/env.js";
import { MediaAsset } from "@/models/index.js";
import {
  allowedMimeForKind,
  readImageDimensions,
  scanBuffer,
  sniffBuffer,
  stripMetadata,
} from "@/services/mediaProcessing.js";
import { bucketName, deleteObject, getObject, putObject } from "@/services/storage.js";
import { sweepOrphans } from "@/services/media.js";
import { sendApplicationLinks, sendPasswordChanged, sendPasswordReset } from "@/services/accessLinks.js";

// Topic handlers. Each must be idempotent — the worker guarantees "at least
// once" delivery, so handlers must detect-and-skip repeated work.
export type HandlerCtx = {
  event_id: string;
  organization_id: mongoose.Types.ObjectId;
};

export type HandlerFn = (payload: Record<string, unknown>, ctx: HandlerCtx) => Promise<void>;

/** Staff who follow applications and partner homes. */
function programmeStaff(): string[] {
  return (process.env.APPLICATION_NOTIFY_TO ?? process.env.REVIEW_NOTIFY_TO ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const handlers: Record<string, HandlerFn> = {
  async "mail.invite"(payload) {
    const to = String(payload.to);
    const tpl = inviteTemplate({
      invitee_name: String(payload.invitee_name),
      inviter_name: String(payload.inviter_name),
      organization_name: String(payload.organization_name),
      accept_url: String(payload.accept_url),
      expires_at: new Date(String(payload.expires_at)),
    });
    await sendMail({ ...tpl, to });
  },

  async "mail.password_reset"(payload) {
    await sendPasswordReset(String(payload.email));
  },

  async "mail.password_changed"(payload) {
    await sendPasswordChanged(String(payload.to), String(payload.name));
  },

  async "mail.application_link"(payload, ctx) {
    await sendApplicationLinks(ctx.organization_id, String(payload.email));
  },

  async "mail.volunteer_notify"(payload) {
    const to = String(payload.to);
    const tpl = volunteerTemplate({
      full_name: String(payload.full_name),
      email: String(payload.email),
      phone: (payload.phone as string | null) ?? null,
      country: String(payload.country),
      city_region: String(payload.city_region),
      tasks: payload.tasks as string[],
      address: (payload.address as string | null) ?? null,
      note: (payload.note as string | null) ?? null,
    });
    await sendMail({ ...tpl, to });
  },

  async "noop"(payload, ctx) {
    log.info({ ctx, payload }, "noop handler");
  },

  async "media.process"(payload) {
    const id = String(payload.asset_id);
    if (!mongoose.isValidObjectId(id)) return;
    const asset = await MediaAsset.findById(id);
    if (!asset) return;
    if (asset.status === "ready" || asset.status === "deleted" || asset.status === "rejected") return;

    // 1. Fetch the original. Video via provider is handled by the webhook.
    if (asset.kind === "video" && asset.provider.name === "stream") return;
    const original = await getObject(asset.bucket, asset.key);
    if (!original) {
      asset.status = "rejected";
      await asset.save();
      log.warn({ id }, "media.process.no_object");
      return;
    }

    // 2. MIME sniff — reject type confusion.
    const sniffed = sniffBuffer(original);
    asset.mime_detected = sniffed.mime;
    if (!allowedMimeForKind(asset.kind, sniffed.mime)) {
      asset.status = "rejected";
      await asset.save();
      log.warn({ id, declared: asset.mime_declared, detected: sniffed.mime }, "media.process.type_mismatch");
      return;
    }

    // 3. Scan.
    asset.status = "pending_scan";
    await asset.save();
    const scan = await scanBuffer(original);
    asset.scan = { status: scan.ok ? "clean" : "infected", signature: scan.signature, at: new Date() };
    if (!scan.ok) {
      asset.status = "rejected";
      await asset.save();
      // Infected content is deleted from storage immediately.
      await deleteObject(asset.bucket, asset.key).catch(() => undefined);
      log.warn({ id, signature: scan.signature }, "media.process.infected");
      return;
    }

    // 4. Metadata strip (photos). We WRITE the stripped version back to the
    // originals bucket under a `.sanitized` sibling key, and keep the raw
    // original only long enough for operator review (lifecycle rule drops
    // it after 7 days — enforced by R2 lifecycle policy, not here).
    if (asset.kind === "photo") {
      const stripped = stripMetadata(original, sniffed.mime);
      if (stripped.stripped) {
        const sanitizedKey = asset.key.replace(/(\.[^./]+)?$/, ".sanitized$1");
        await putObject(asset.bucket, sanitizedKey, stripped.buf, sniffed.mime);
        asset.key = sanitizedKey;
        asset.exif_stripped = true;
      }
      const dim = readImageDimensions(stripped.buf);
      if (dim) {
        asset.width = dim.width;
        asset.height = dim.height;
      }

      // Publish a public derivative copy if visibility is public.
      if (asset.visibility === "public") {
        const derivKey = asset.key.replace(/^photo\//, "web/");
        const derivBucket = bucketName("derivatives");
        await putObject(derivBucket, derivKey, stripped.buf, sniffed.mime);
        asset.derivatives.push({
          variant: "web",
          key: derivKey,
          bucket: derivBucket,
          bytes: stripped.buf.length,
          width: dim?.width ?? null,
          height: dim?.height ?? null,
          mime: sniffed.mime,
        });
      }
    }

    asset.bytes = original.length;
    asset.status = "ready";
    await asset.save();
  },

  async "media.cleanup"(payload) {
    const id = String(payload.asset_id);
    if (!mongoose.isValidObjectId(id)) return;
    const asset = await MediaAsset.findById(id);
    if (!asset) return;
    // Only wipe storage for deleted or rejected assets.
    if (asset.status !== "deleted" && asset.status !== "rejected") return;
    await deleteObject(asset.bucket, asset.key).catch(() => undefined);
    for (const d of asset.derivatives) {
      await deleteObject(d.bucket, d.key).catch(() => undefined);
    }
  },

  async "media.sweep_orphans"() {
    const n = await sweepOrphans(24 * 60 * 60 * 1000);
    log.info({ swept: n }, "media.sweep");
  },

  async "notify.review_queue"(payload) {
    // Email staff with the accomplishments.review action that a new item is
    // waiting. We don't dynamically resolve inboxes here — a `REVIEW_NOTIFY_TO`
    // env var carries a comma-separated list configured by ops. In Phase 1's
    // volunteer handler the same convention is already in use.
    const to = (process.env.REVIEW_NOTIFY_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (to.length === 0) {
      log.warn({ payload }, "notify.review_queue.no_recipients");
      return;
    }
    const title = String(payload.title ?? "Untitled");
    const id = String(payload.accomplishment_id ?? "");
    const link = `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/admin/queue/${id}`;
    const subject = `Review needed: ${title}`;
    const html = `<p>A new accomplishment is awaiting review:</p><p><a href="${link}">${title}</a></p>`;
    for (const rcpt of to) {
      await sendMail({ to: rcpt, subject, html, text: `${subject}\n${link}` });
    }
  },

  async "notify.verification_submitted"(payload) {
    // No personal details in the email, only a link behind sign-in and MFA.
    const to = (process.env.VERIFICATION_NOTIFY_TO ?? process.env.REVIEW_NOTIFY_TO ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const link = `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/admin/verifications/${payload.verification_id}`;
    for (const rcpt of to) {
      await sendMail({
        to: rcpt,
        subject: `Identity check to review: ${payload.inquiry_id}`,
        text: `A representative's identity check is waiting for review:\n${link}`,
      });
    }
  },

  async "mail.verification_outcome"(payload) {
    const lines: Record<string, [string, string]> = {
      verified: ["Your identity is verified", "Your identity has been verified. You can now finish and submit your application."],
      retake: ["We need new photos", "We could not complete your identity check with the photos you sent. Please take them again."],
      failed: ["Your identity check was declined", "We were not able to verify your identity."],
    };
    const [subject, body] = lines[String(payload.result)] ?? [];
    if (!subject || !body) return;
    await sendMail({
      to: String(payload.to),
      subject: `${subject} (${payload.reference})`,
      text: [
        `Hi ${payload.name},`,
        "",
        body,
        ...(payload.message ? ["", String(payload.message)] : []),
        "",
        "Open your application here. On a new device, enter your email there to get a link:",
        `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/apply`,
        "",
        "Sarah's Foundation",
      ].join("\n"),
    });
  },

  async "notify.application_submitted"(payload) {
    const to = programmeStaff();
    const link = `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/admin/applications/${payload.application_id}`;
    for (const rcpt of to) {
      await sendMail({
        to: rcpt,
        subject: `Application to review: ${payload.reference}`,
        text: `A programme application is waiting for review:\n${link}`,
      });
    }
  },

  async "mail.application_update"(payload) {
    const site = env.PUBLIC_SITE_URL.replace(/\/$/, "");
    const lines: Record<string, [string, string]> = {
      submitted: ["We have your application", "Thank you. Your application has reached our team and is waiting for review."],
      information: ["We need more information", "We need something more before we can continue. Please update your application and send it again."],
      approved: ["Your application is approved", "Your application to the programme has been approved. This is not yet a promise of funding. We will contact you about the next step."],
      rejected: ["About your application", "After careful review, we are not able to accept your application."],
      awaiting_funding: ["You are waiting for funding", "Your application is now in line for funding. We will contact you when funding is found. No amount or date is promised yet."],
      published: ["Your home is in the public lineup", `Supporters can now see your project: ${site}/lineup/${payload.slug}\n\nYou can remove it at any time from your application page.`],
    };
    const [subject, body] = lines[String(payload.update)] ?? [];
    if (!subject || !body) return;
    const message = payload.update === "published" ? null : payload.message;
    await sendMail({
      to: String(payload.to),
      subject: `${subject} (${payload.reference})`,
      text: [
        "Hello,",
        "",
        body,
        ...(message ? ["", "Message from our team:", String(message)] : []),
        "",
        "Open your application here. On a new device, enter your email there to get a link:",
        `${site}/apply`,
        "",
        "Sarah's Foundation",
      ].join("\n"),
    });
  },

  async "mail.partner_update"(payload) {
    const site = env.PUBLIC_SITE_URL.replace(/\/$/, "");
    const message = String(payload.message ?? "").trim();
    await sendMail({
      to: String(payload.to),
      subject: String(payload.subject),
      text: [
        "Hello,",
        "",
        `${payload.subject}.`,
        ...(message ? ["", "Message from our team:", message] : []),
        "",
        "Open your dashboard:",
        `${site}${payload.path}`,
        "",
        "Sarah's Foundation",
      ].join("\n"),
    });
  },

  async "notify.partner_activity"(payload) {
    const link = `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/admin/partners/${payload.partner_id}`;
    for (const to of programmeStaff()) {
      await sendMail({
        to,
        subject: `${payload.home}: ${payload.subject}`,
        text: `${payload.home}\n${payload.subject}\n\n${link}`,
      });
    }
  },

  async "notify.author_revision"(payload) {
    const authorId = String(payload.author_id ?? "");
    if (!authorId || !mongoose.isValidObjectId(authorId)) return;
    const { User } = await import("@/models/index.js");
    const author = await User.findById(authorId).lean();
    if (!author?.email) return;
    const link = `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/field/draft/${payload.accomplishment_id}`;
    const subject = "Changes requested on your accomplishment";
    const note = String(payload.note ?? "").slice(0, 2000);
    const html = `<p>A reviewer has requested changes:</p><blockquote>${escapeHtml(note)}</blockquote><p><a href="${link}">Open the draft</a></p>`;
    await sendMail({ to: author.email, subject, html, text: `${subject}\n${note}\n${link}` });
  },

  async "finance.integrity"() {
    const { runIntegrity } = await import("@/services/integrity.js");
    const r = await runIntegrity();
    log.info({ ok: r.ok, reports: r.reports.length }, "finance.integrity.done");
  },

  async "finance.state_changed"(payload) {
    log.info({ payload }, "finance.state_changed");
  },

  async "email.send_template"(payload, ctx) {
    // Enqueues an EmailDelivery (idempotent) and fires immediate send. The
    // scan_queue path handles bulk fan-out; this one services small, latency-
    // sensitive paths (signup verification, receipts).
    const { EmailDelivery } = await import("@/models/index.js");
    const to = String(payload.to ?? "");
    const template = String(payload.template ?? "");
    const data = (payload.data ?? {}) as Record<string, unknown>;
    const idempotency_key = String(payload.idempotency_key ?? `${template}-${to}-${Date.now()}`);
    const subject = subjectFor(template, data);
    const orgId = ctx.organization_id;
    const user_id = payload.user_id ? new mongoose.Types.ObjectId(String(payload.user_id)) : null;
    try {
      await EmailDelivery.create({
        organization_id: orgId,
        user_id,
        to_email: to.toLowerCase(),
        template,
        idempotency_key,
        subject,
        payload: data,
        status: "queued",
        attempts: 1,
      });
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      // Already queued — a replay. Fall through and try sending again.
    }
    const { sendTemplatedEmail } = await import("@/services/emailSender.js");
    try {
      const providerId = await sendTemplatedEmail({ to, subject, template, payload: data });
      await EmailDelivery.updateOne(
        { organization_id: orgId, idempotency_key },
        { $set: { status: "sent", sent_at: new Date(), provider_message_id: providerId, error_message: null } }
      );
    } catch (err) {
      await EmailDelivery.updateOne(
        { organization_id: orgId, idempotency_key },
        { $set: { status: "queued", error_message: (err as Error).message } }
      );
      throw err;
    }
  },

  async "notification.fanout_accomplishment_published"(payload, ctx) {
    const { fanoutAccomplishmentPublished } = await import("@/services/notifications.js");
    const r = await fanoutAccomplishmentPublished({
      organization_id: ctx.organization_id.toString(),
      accomplishment_id: String(payload.accomplishment_id ?? ""),
    });
    log.info(r, "notification.fanout.done");
  },

  async "email.scan_queue"(payload) {
    // Scan the queue for ready-to-send emails. Lease them with
    // findOneAndUpdate so a sibling worker never claims the same row.
    const { EmailDelivery, Organization } = await import("@/models/index.js");
    const { sendTemplatedEmail } = await import("@/services/emailSender.js");
    const now = new Date();
    const MAX_PER_TICK = 50;
    let sent = 0;
    while (sent < MAX_PER_TICK) {
      const row = await EmailDelivery.findOneAndUpdate(
        { status: "queued" },
        { $set: { status: "sending", updated_at: now }, $inc: { attempts: 1 } },
        { new: true, sort: { created_at: 1 } }
      );
      if (!row) break;
      const orgCount = await Organization.countDocuments();
      try {
        const providerId = await sendTemplatedEmail({
          to: row.to_email,
          subject: row.subject,
          template: row.template,
          payload: row.payload as Record<string, unknown>,
        });
        await EmailDelivery.updateOne(
          { _id: row._id },
          { $set: { status: "sent", sent_at: new Date(), provider_message_id: providerId, error_message: null } }
        );
        sent++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "unknown";
        const nextStatus = row.attempts >= 5 ? "failed" : "queued";
        await EmailDelivery.updateOne(
          { _id: row._id },
          { $set: { status: nextStatus, error_message: msg } }
        );
      }
      void orgCount; // keep import live
      void payload;
    }
    log.info({ sent }, "email.scan.done");
  },

  async "cache.revalidate"(payload) {
    const tags = Array.isArray(payload.tags) ? (payload.tags as string[]) : [];
    const base = process.env.REVALIDATE_URL;
    const secret = process.env.REVALIDATE_SECRET;
    if (!base || !secret) {
      log.info({ tags }, "cache.revalidate.dry_run");
      return;
    }
    for (const tag of tags) {
      try {
        const res = await fetch(`${base}?tag=${encodeURIComponent(tag)}`, {
          method: "POST",
          headers: { "x-revalidate-secret": secret },
        });
        if (!res.ok) log.warn({ tag, status: res.status }, "cache.revalidate.failed");
      } catch (err) {
        log.warn({ tag, err: (err as Error).message }, "cache.revalidate.error");
      }
    }
  },

  // Phase 9 — PDF rendering for an impact report export.
  //
  // Idempotent via the export row's `state`: a replay on a `ready`/`failed`
  // row short-circuits. We write to the "documents" bucket under a key
  // namespaced by period + content hash, so a redelivery doesn't overwrite
  // the file a visitor is downloading.
  // Phase 12 — fan out an approved accomplishment's videos to every
  // active connection. One child `social.post` event per (video,
  // connection). The fan-out itself is cheap and idempotent; the
  // publishing work is in the per-row handler below.
  async "social.fanout_accomplishment_published"(payload, ctx) {
    const { fanOutAccomplishment } = await import("@/services/social/fanout.js");
    const accId = String(payload.accomplishment_id ?? "");
    if (!mongoose.isValidObjectId(accId)) return;
    const r = await fanOutAccomplishment({
      organization_id: ctx.organization_id,
      accomplishment_id: new mongoose.Types.ObjectId(accId),
    });
    log.info(r, "social.fanout.done");
  },

  // Phase 12 — publish one social post. Idempotent via its state
  // machine (claim with findOneAndUpdate on state=queued). Terminal
  // failures stay as `failed`; retryable failures return to `queued`
  // so the outbox retries with its own backoff.
  async "social.post"(payload) {
    const { processSocialPost } = await import("@/services/social/fanout.js");
    const id = String(payload.post_id ?? "");
    if (!mongoose.isValidObjectId(id)) return;
    const r = await processSocialPost(id);
    if (r.retry) {
      // The outbox retries on throw; keep terminal-vs-retry distinct
      // by throwing only when the handler wants another attempt.
      throw new Error(r.error_message ?? "social.post retry");
    }
  },

  // Phase 10 — pull captions from the video provider once the asset is
  // `ready`. The handler is idempotent on the (asset_id, language) unique
  // index. If the provider has no captions (upload too new, no
  // speech-to-text), we leave the row in `pending` and let the next trigger
  // retry.
  async "ai.video_transcribe"(payload, ctx) {
    const { MediaAsset } = await import("@/models/index.js");
    const { upsertTranscript } = await import("@/services/ai/videoSummary.js");
    const id = String(payload.asset_id ?? "");
    if (!mongoose.isValidObjectId(id)) return;
    const asset = await MediaAsset.findOne({ _id: id, organization_id: ctx.organization_id });
    if (!asset || asset.kind !== "video" || asset.status !== "ready") return;
    const providerId = asset.provider?.asset_id ?? null;
    if (!providerId) return;

    const streamAccount = process.env.STREAM_ACCOUNT_ID;
    const streamToken = process.env.STREAM_API_TOKEN;
    if (!streamAccount || !streamToken) {
      // No provider — in dev we skip. The transcript can also be pasted
      // in via the admin screen.
      return;
    }
    const url = `https://api.cloudflare.com/client/v4/accounts/${streamAccount}/stream/${providerId}/captions/en/vtt`;
    const res = await fetch(url, { headers: { authorization: `Bearer ${streamToken}` } });
    if (res.status === 404) return; // captions not generated yet; retry later
    if (!res.ok) throw new Error(`stream captions failed: ${res.status}`);
    const vtt = await res.text();
    const { text, cues } = parseVtt(vtt);
    await upsertTranscript({
      organization_id: ctx.organization_id.toString(),
      media_asset_id: id,
      language: "en",
      text,
      cues,
      provider: "stream",
      provider_asset_id: providerId,
    });
  },

  async "report.generate_pdf"(payload) {
    const { ImpactReport, ReportExport } = await import("@/models/index.js");
    const { renderReportPdf } = await import("@/services/reportPdf.js");
    const { markExportReady, markExportFailed } = await import("@/services/reports.js");
    const { bucketName, putObject } = await import("@/services/storage.js");

    const idStr = String(payload.export_id ?? "");
    if (!mongoose.isValidObjectId(idStr)) {
      log.warn({ payload }, "report.generate_pdf.bad_id");
      return;
    }
    const exportId = new mongoose.Types.ObjectId(idStr);

    const exp = await ReportExport.findById(exportId);
    if (!exp) return;
    if (exp.state === "ready" || exp.state === "failed") return;
    exp.state = "rendering";
    exp.started_at = new Date();
    await exp.save();

    const report = await ImpactReport.findById(exp.report_id);
    if (!report || !report.snapshot) {
      await markExportFailed(exportId, "report missing or has no snapshot");
      return;
    }
    if (report.snapshot.content_hash !== exp.snapshot_content_hash) {
      // The report was recompiled after this export was queued. Abandon
      // this one — a new export has to be requested with the new hash.
      await markExportFailed(
        exportId,
        `snapshot hash drifted (export=${exp.snapshot_content_hash.slice(0, 8)}, now=${report.snapshot.content_hash.slice(0, 8)})`
      );
      return;
    }

    try {
      const { buffer, pages, sha256 } = await renderReportPdf(report);
      const bucket = bucketName("documents");
      const key = `reports/${report.period_code}/${report.snapshot.content_hash.slice(0, 16)}-${sha256.slice(0, 8)}.pdf`;
      await putObject(bucket, key, buffer, "application/pdf");
      await markExportReady(exportId, { bucket, key, bytes: buffer.length, pages, sha256 });
      log.info({ export_id: idStr, pages, bytes: buffer.length }, "report.generate_pdf.ready");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "unknown";
      await markExportFailed(exportId, msg);
      log.error({ export_id: idStr, err: msg }, "report.generate_pdf.failed");
      throw err; // Let the worker surface it and retry per its backoff policy.
    }
  },

  // Phase 9 — scheduled monthly draft. Called by the cron (`report.schedule`)
  // handler below with `{ period_code: "YYYY-MM" }`. It creates a draft
  // report for the previous month if one does not already exist, compiles
  // it with the current ledger state, and leaves it in `compiled` state
  // for a human reviewer to pick up. Idempotent: a repeat invocation
  // short-circuits on the unique (org, period_code) index.
  async "report.schedule_monthly"(payload, ctx) {
    const { ImpactReport, Organization } = await import("@/models/index.js");
    const { compileSnapshot } = await import("@/services/reportCompiler.js");

    const period = String(payload.period_code ?? "");
    if (!/^\d{4}-\d{2}$/.test(period)) {
      log.warn({ period }, "report.schedule_monthly.bad_period");
      return;
    }

    const orgId = ctx.organization_id;
    const org = await Organization.findById(orgId).lean();
    if (!org) return;

    let report = await ImpactReport.findOne({
      organization_id: orgId,
      period_kind: "month",
      period_code: period,
    });
    if (!report) {
      try {
        report = await ImpactReport.create({
          organization_id: orgId,
          period_kind: "month",
          period_code: period,
          title: `${org.name} — ${period}`,
          state: "draft",
          // Scheduled drafts have no human author yet; stamp the
          // organisation's root user if available, else a sentinel. The
          // reviewer who edits it is captured on first edit.
          created_by: orgId, // reuse org id as a stable "system" value
        });
      } catch (err) {
        // Race / duplicate: another tick created it. Pick up the live row.
        if ((err as { code?: number }).code === 11000) {
          report = await ImpactReport.findOne({
            organization_id: orgId,
            period_kind: "month",
            period_code: period,
          });
          if (!report) return;
        } else {
          throw err;
        }
      }
    }

    if (report.state !== "draft") return; // already underway — leave alone

    const snapshot = await compileSnapshot({
      organization_id: orgId,
      period_code: period,
      compiled_by: "system:scheduler",
    });
    report.snapshot = snapshot;
    report.state = "compiled";
    report.version += 1;
    await report.save();
    log.info({ period, report_id: report._id.toString() }, "report.schedule_monthly.compiled");
  },
};

function subjectFor(template: string, data: Record<string, unknown>): string {
  switch (template) {
    case "supporter_verify":
      return "Confirm your email — Sarah's Foundation";
    case "supporter_already_registered":
      return "You already have a Sarah's Foundation account";
    case "supporter_email_verify":
      return "Confirm this email for your Sarah's Foundation account";
    case "donation_claim_code":
      return `Your donation claim code (${String(data.donation_id ?? "")})`;
    case "accomplishment_published":
      return `${String(data.project_name ?? "Sarah's Foundation")}: ${String(data.accomplishment_title ?? "A new update")}`;
    case "donation_receipt":
      return `Thank you for your donation (${String(data.donation_id ?? "")})`;
    default:
      return "Sarah's Foundation";
  }
}

// Minimal WebVTT parser — Cloudflare Stream serves WEBVTT with "HH:MM:SS.mmm"
// timecodes. We don't need styling or regions, so a line-oriented pass is
// sufficient and avoids a dependency.
function parseVtt(vtt: string): { text: string; cues: Array<{ start_ms: number; end_ms: number; text: string }> } {
  const lines = vtt.split(/\r?\n/);
  const cues: Array<{ start_ms: number; end_ms: number; text: string }> = [];
  const text: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const m = /^(\d{2}:)?(\d{2}):(\d{2})\.(\d{3})\s+-->\s+(\d{2}:)?(\d{2}):(\d{2})\.(\d{3})/.exec(line);
    if (m) {
      const start_ms =
        Number(m[1]?.slice(0, 2) ?? 0) * 3_600_000 +
        Number(m[2]) * 60_000 +
        Number(m[3]) * 1_000 +
        Number(m[4]);
      const end_ms =
        Number(m[5]?.slice(0, 2) ?? 0) * 3_600_000 +
        Number(m[6]) * 60_000 +
        Number(m[7]) * 1_000 +
        Number(m[8]);
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i]!.trim().length > 0) {
        buf.push(lines[i]!);
        i++;
      }
      const cueText = buf.join(" ").trim();
      if (cueText) {
        cues.push({ start_ms, end_ms, text: cueText.slice(0, 500) });
        text.push(cueText);
      }
    } else {
      i++;
    }
  }
  return { text: text.join(" "), cues };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"
  );
}

// Allow MAIL recipient env override at handler time (not stored in audit).
export function resolveVolunteerRecipient(): string | null {
  return process.env.VOLUNTEER_NOTIFY_TO ?? null;
}

// Keep env unused warning silenced in this file — env is referenced indirectly
// through mail wrapper.
void env;

export function getHandler(topic: string): HandlerFn | undefined {
  return handlers[topic];
}
