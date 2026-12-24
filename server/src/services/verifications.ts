import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "@/config/env.js";
import { OrphanageApplication, User, VerificationRecord } from "@/models/index.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import type { VerificationImage, VerificationRecordDoc } from "@/models/VerificationRecord.js";
import {
  requiredImages,
  type CaptureSource,
  type VerificationDecisionBody,
  type VerificationImageKind,
  type VerificationResult,
  type VerificationStartBody,
} from "@shared/schemas/verifications.js";
import { can, type Actor } from "@/policy/index.js";
import { AppError } from "@/util/errors.js";
import { log } from "@/util/log.js";
import { writeAudit } from "./audit.js";
import { readImageDimensions, scanBuffer, sniffBuffer, stripJpegMetadata } from "./mediaProcessing.js";
import {
  decryptField,
  decryptImage,
  encryptField,
  encryptImage,
  identityKeyReady,
  imageFingerprint,
} from "./identityCrypto.js";
import { enqueue } from "./outbox.js";
import {
  bucketName,
  deleteObject,
  getObject,
  isLocalMode,
  isStorageConfigured,
  putObject,
} from "./storage.js";
import type { RequestCtx } from "./users.js";

// =============================================================================
// Identity verification, reviewed by the foundation's own staff.
//
//   applicant: start -> capture photos -> submit
//   reviewer:  approve | ask for new photos | decline
//
// Rules enforced here and not in any screen:
//   1. Only decideVerification() can mark a representative verified, only for
//      a founder/director with MFA, and only with every check confirmed.
//   2. Photos are encrypted before storage and every staff view is audited.
//   3. Photos and date of birth are deleted after the retention period.
// =============================================================================

const MAX_ATTEMPTS = 5;
const MIN_EDGE_PX = 360;
const DAY_MS = 24 * 60 * 60 * 1000;

export function verificationReady(): boolean {
  return identityKeyReady() && (isStorageConfigured() || isLocalMode());
}

function assertReady(): void {
  if (!verificationReady()) {
    throw new AppError("unavailable", "identity verification is not available yet");
  }
}

function newInquiryId(): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  let out = "VER-";
  for (let i = 0; i < 8; i++) out += alphabet[crypto.randomInt(alphabet.length)];
  return out;
}

const purgeDate = (from = new Date()) =>
  new Date(from.getTime() + env.IDENTITY_IMAGE_RETENTION_DAYS * DAY_MS);

const isDuplicate = (err: unknown) => (err as { code?: number }).code === 11000;

async function latestFor(application_id: mongoose.Types.ObjectId) {
  return VerificationRecord.findOne({ application_id })
    .sort({ attempt: -1 })
    .lean<VerificationRecordDoc | null>();
}

/* ───────────────────────── Applicant ───────────────────────── */

export type ApplicantVerification = {
  state: "unconfigured" | "not_started" | VerificationResult;
  inquiry_id?: string;
  checked_at?: Date;
  document_type?: string;
  document_country?: string;
  required?: VerificationImageKind[];
  captured?: VerificationImageKind[];
  message?: string | null;
  attempts_left?: number;
};

function applicantView(r: VerificationRecordDoc): ApplicantVerification {
  return {
    state: r.result,
    inquiry_id: r.inquiry_id,
    checked_at: r.updated_at,
    document_type: r.document_type,
    document_country: r.document_country,
    required: requiredImages(r.document_type),
    captured: Object.keys(r.images ?? {}) as VerificationImageKind[],
    message: r.applicant_message,
    attempts_left: Math.max(0, MAX_ATTEMPTS - r.attempt),
  };
}

export async function getApplicantVerification(
  app: OrphanageApplicationDoc
): Promise<ApplicantVerification> {
  const latest = await latestFor(app._id);
  // A submitted or decided check stays visible even if the feature is off.
  if (latest && (latest.result !== "pending" || verificationReady())) return applicantView(latest);
  return { state: verificationReady() ? "not_started" : "unconfigured" };
}

export async function startVerification(
  app: OrphanageApplicationDoc,
  body: VerificationStartBody
): Promise<ApplicantVerification> {
  assertReady();
  if (app.identity_verified) {
    throw new AppError("conflict", "this representative is already verified");
  }
  if (app.status !== "draft" && app.status !== "additional_info_required") {
    throw new AppError("conflict", "this application can no longer be changed");
  }
  const name = (app.representative as Record<string, unknown>).full_name;
  if (typeof name !== "string" || name.trim() === "") {
    throw new AppError("bad_request", "add the representative's full legal name first", {
      fields: { "representative.full_name": "required" },
    });
  }

  const latest = await latestFor(app._id);
  if (latest?.result === "processing") {
    throw new AppError("conflict", "your check has already been submitted and is being reviewed");
  }
  if (latest?.result === "failed") {
    throw new AppError("conflict", "this check was declined, please contact the foundation");
  }

  const details = {
    person_name: name.trim(),
    document_type: body.document_type,
    document_country: body.document_country,
    date_of_birth: encryptField(body.date_of_birth),
    consent_at: new Date(),
    purge_after: purgeDate(),
  };

  // An unfinished attempt is continued. Changing the document type drops the
  // ID photos, because they show the wrong document.
  if (latest?.result === "pending") {
    const changed = latest.document_type !== body.document_type;
    const updated = await VerificationRecord.findOneAndUpdate(
      { _id: latest._id, result: "pending", version: latest.version },
      {
        $set: details,
        $inc: { version: 1 },
        ...(changed ? { $unset: { "images.id_front": 1, "images.id_back": 1 } } : {}),
      },
      { new: true }
    ).lean<VerificationRecordDoc | null>();
    if (!updated) throw new AppError("version_conflict", "this check changed, please try again");
    if (changed) {
      await removeObjects([latest.images.id_front, latest.images.id_back]);
    }
    return applicantView(updated);
  }

  const attempt = (latest?.attempt ?? 0) + 1;
  if (attempt > MAX_ATTEMPTS) {
    throw new AppError("conflict", "no attempts left, please contact the foundation");
  }
  try {
    const doc = await VerificationRecord.create({
      organization_id: app.organization_id,
      application_id: app._id,
      inquiry_id: newInquiryId(),
      attempt,
      result: "pending",
      open: true,
      images: {},
      started_at: new Date(),
      ...details,
    });
    return applicantView(doc.toObject() as VerificationRecordDoc);
  } catch (err) {
    if (isDuplicate(err)) {
      throw new AppError("conflict", "a check is already in progress, please reload");
    }
    throw err;
  }
}

export async function saveVerificationImage(
  app: OrphanageApplicationDoc,
  kind: VerificationImageKind,
  source: CaptureSource,
  raw: Buffer
): Promise<ApplicantVerification> {
  assertReady();
  const record = await latestFor(app._id);
  if (!record || record.result !== "pending") {
    throw new AppError("conflict", "there is no check in progress");
  }
  if (!requiredImages(record.document_type).includes(kind)) {
    throw new AppError("bad_request", "this photo is not needed for the chosen document");
  }

  // The browser always re-encodes to JPEG, so anything else did not come from
  // our capture screen.
  if (sniffBuffer(raw).kind !== "jpeg") {
    throw new AppError("bad_request", "the photo must be a JPEG image");
  }
  const jpeg = stripJpegMetadata(raw);
  const dim = readImageDimensions(jpeg);
  if (!dim) throw new AppError("bad_request", "the photo could not be read");
  if (Math.min(dim.width, dim.height) < MIN_EDGE_PX) {
    throw new AppError("bad_request", "the photo is too small, please take it again");
  }
  const scan = await scanBuffer(jpeg);
  if (!scan.ok) throw new AppError("bad_request", "the photo could not be accepted");

  const { ciphertext, ...envelope } = encryptImage(jpeg, `${record._id}:${kind}`);
  const bucket = bucketName("documents");
  const key = `identity/${record._id}/${crypto.randomUUID()}.bin`;
  await putObject(bucket, key, ciphertext, "application/octet-stream");

  const image: VerificationImage = {
    bucket,
    key,
    ...envelope,
    byte_size: jpeg.length,
    width: dim.width,
    height: dim.height,
    fingerprint: imageFingerprint(jpeg),
    source,
    captured_at: new Date(),
  };
  const before = await VerificationRecord.findOneAndUpdate(
    { _id: record._id, result: "pending", document_type: record.document_type },
    { $set: { [`images.${kind}`]: image }, $inc: { version: 1 } },
    { new: false }
  ).lean<VerificationRecordDoc | null>();
  if (!before) {
    await removeObjects([image]);
    throw new AppError("conflict", "this check changed, please reload");
  }
  await removeObjects([before.images?.[kind]]);
  return applicantView({ ...before, images: { ...before.images, [kind]: image } });
}

export async function submitVerification(
  app: OrphanageApplicationDoc
): Promise<ApplicantVerification> {
  assertReady();
  const record = await latestFor(app._id);
  if (!record || record.result !== "pending") {
    throw new AppError("conflict", "there is no check in progress");
  }
  const missing = requiredImages(record.document_type).filter((k) => !record.images?.[k]);
  if (missing.length > 0) {
    throw new AppError("bad_request", "some photos are still missing", {
      fields: Object.fromEntries(missing.map((k) => [k, "required"])),
    });
  }

  const now = new Date();
  const name = (app.representative as Record<string, unknown>).full_name;
  const session = await mongoose.startSession();
  try {
    let out!: VerificationRecordDoc;
    await session.withTransaction(async () => {
      const updated = await VerificationRecord.findOneAndUpdate(
        { _id: record._id, result: "pending", version: record.version },
        {
          $set: {
            result: "processing",
            submitted_at: now,
            purge_after: null,
            person_name: typeof name === "string" && name.trim() ? name.trim() : record.person_name,
          },
          $inc: { version: 1 },
        },
        { new: true, session }
      ).lean<VerificationRecordDoc | null>();
      if (!updated) throw new AppError("version_conflict", "this check changed, please try again");
      out = updated;
      await enqueue(
        {
          organization_id: app.organization_id,
          topic: "notify.verification_submitted",
          payload: { verification_id: record._id.toString(), inquiry_id: record.inquiry_id },
        },
        session
      );
    });
    return applicantView(out);
  } finally {
    await session.endSession();
  }
}

/** True while changing the representative's name would invalidate the check. */
export async function identityNameLocked(app: OrphanageApplicationDoc): Promise<boolean> {
  if (app.identity_verified) return true;
  return Boolean(
    await VerificationRecord.exists({ application_id: app._id, result: "processing" })
  );
}

/* ───────────────────────── Reviewer ───────────────────────── */

function assertCanRead(actor: Actor): void {
  if (!can(actor, "verifications.read")) {
    throw new AppError("forbidden", "you do not have permission to view identity checks");
  }
}

export async function listVerifications(
  actor: Actor,
  opts: { result?: VerificationResult; q?: string; limit: number }
) {
  assertCanRead(actor);
  const organization_id = new mongoose.Types.ObjectId(actor.organization_id);
  const filter: mongoose.FilterQuery<VerificationRecordDoc> = { organization_id };
  if (opts.result) filter.result = opts.result;
  if (opts.q) {
    const rx = new RegExp(opts.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const apps = await OrphanageApplication.find({
      organization_id,
      $or: [{ reference: rx }, { "organisation.name": rx }],
    })
      .select("_id")
      .limit(200)
      .lean();
    filter.$or = [
      { person_name: rx },
      { inquiry_id: rx },
      { application_id: { $in: apps.map((a) => a._id) } },
    ];
  }

  const [records, grouped] = await Promise.all([
    VerificationRecord.find(filter)
      // Longest-waiting first in the review queue, newest first elsewhere.
      .sort(opts.result === "processing" ? { submitted_at: 1 } : { updated_at: -1 })
      .limit(opts.limit)
      .lean<VerificationRecordDoc[]>(),
    VerificationRecord.aggregate<{ _id: VerificationResult; n: number }>([
      { $match: { organization_id } },
      { $group: { _id: "$result", n: { $sum: 1 } } },
    ]),
  ]);
  const apps = await OrphanageApplication.find({
    organization_id,
    _id: { $in: records.map((r) => r.application_id) },
  })
    .select("reference organisation.name")
    .lean<OrphanageApplicationDoc[]>();
  const byId = new Map(apps.map((a) => [a._id.toString(), a]));

  return {
    counts: Object.fromEntries(grouped.map((g) => [g._id, g.n])),
    items: records.map((r) => {
      const app = byId.get(r.application_id.toString());
      const org = app?.organisation as Record<string, unknown> | undefined;
      return {
        id: r._id.toString(),
        inquiry_id: r.inquiry_id,
        person_name: r.person_name,
        organisation_name: typeof org?.name === "string" ? org.name : "",
        application_reference: app?.reference ?? "",
        document_type: r.document_type,
        result: r.result,
        attempt: r.attempt,
        submitted_at: r.submitted_at,
        updated_at: r.updated_at,
      };
    }),
  };
}

async function findForStaff(actor: Actor, id: string): Promise<VerificationRecordDoc> {
  assertCanRead(actor);
  const record = mongoose.isValidObjectId(id)
    ? await VerificationRecord.findOne({
        _id: id,
        organization_id: actor.organization_id,
      }).lean<VerificationRecordDoc | null>()
    : null;
  if (!record) throw new AppError("not_found", "identity check not found");
  return record;
}

function ageOn(dob: string, on: Date): number {
  const [y = 0, m = 1, d = 1] = dob.split("-").map(Number);
  const before =
    on.getUTCMonth() + 1 < m || (on.getUTCMonth() + 1 === m && on.getUTCDate() < d);
  return on.getUTCFullYear() - y - (before ? 1 : 0);
}

export async function getVerificationForStaff(actor: Actor, id: string) {
  const r = await findForStaff(actor, id);
  const images = Object.entries(r.images ?? {}) as [VerificationImageKind, VerificationImage][];
  const [app, attempts, reused] = await Promise.all([
    OrphanageApplication.findById(r.application_id).lean<OrphanageApplicationDoc | null>(),
    VerificationRecord.find({ application_id: r.application_id })
      .sort({ attempt: -1 })
      .lean<VerificationRecordDoc[]>(),
    images.length === 0
      ? []
      : VerificationRecord.find({
          organization_id: r.organization_id,
          application_id: { $ne: r.application_id },
          $or: images.flatMap(([, img]) =>
            (["id_front", "id_back", "selfie_front", "selfie_left", "selfie_right"] as const).map(
              (k) => ({ [`images.${k}.fingerprint`]: img.fingerprint })
            )
          ),
        })
          .select("inquiry_id")
          .limit(5)
          .lean<Pick<VerificationRecordDoc, "inquiry_id">[]>(),
  ]);
  const reviewerIds = attempts.map((a) => a.decided_by).filter((x) => x !== null);
  const reviewers = await User.find({ _id: { $in: reviewerIds } }).select("display_name").lean();
  const nameOf = (uid: mongoose.Types.ObjectId | null) =>
    reviewers.find((u) => u._id.toString() === uid?.toString())?.display_name ?? null;

  const dob = r.date_of_birth ? decryptField(r.date_of_birth) : null;
  const signals: { level: "warning" | "info"; text: string }[] = [];
  if (reused.length > 0) {
    signals.push({
      level: "warning",
      text: `The same photo was used on another application (${reused.map((x) => x.inquiry_id).join(", ")}).`,
    });
  }
  if (dob && ageOn(dob, r.submitted_at ?? new Date()) < 18) {
    signals.push({ level: "warning", text: "The date of birth given makes this person under 18." });
  }
  const uploaded = images.filter(([k, i]) => k.startsWith("selfie") && i.source === "upload");
  if (uploaded.length > 0) {
    signals.push({
      level: "warning",
      text: "One or more selfies were uploaded from a file instead of taken with the camera.",
    });
  }
  const org = app?.organisation as Record<string, unknown> | undefined;
  const rep = app?.representative as Record<string, unknown> | undefined;
  const text = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);

  return {
    id: r._id.toString(),
    inquiry_id: r.inquiry_id,
    result: r.result,
    version: r.version,
    attempt: r.attempt,
    can_decide: can(actor, "verifications.decide"),
    is_latest: attempts[0]?._id.toString() === r._id.toString(),
    person_name: r.person_name,
    date_of_birth: dob,
    document_type: r.document_type,
    document_country: r.document_country,
    id_number_ending: text(rep?.id_document_number),
    role: text(rep?.role),
    organisation_name: text(org?.name),
    organisation_country: text(org?.country),
    application_reference: app?.reference ?? null,
    consent_at: r.consent_at,
    submitted_at: r.submitted_at,
    purge_after: r.purge_after,
    purged_at: r.purged_at,
    required: requiredImages(r.document_type),
    images: images.map(([kind, i]) => ({
      kind,
      width: i.width,
      height: i.height,
      source: i.source,
      captured_at: i.captured_at,
    })),
    signals,
    history: attempts.map((a) => ({
      id: a._id.toString(),
      inquiry_id: a.inquiry_id,
      attempt: a.attempt,
      result: a.result,
      submitted_at: a.submitted_at,
      decided_at: a.completed_at,
      decided_by: nameOf(a.decided_by),
      reason: a.reason_code,
      message: a.applicant_message,
      note: a.internal_note,
    })),
  };
}

export async function readVerificationImage(
  actor: Actor,
  primary_role: string | null,
  id: string,
  kind: VerificationImageKind,
  ctx: RequestCtx
): Promise<Buffer> {
  const r = await findForStaff(actor, id);
  const image = r.images?.[kind];
  if (!image) throw new AppError("not_found", "photo not found");

  // Written first: a view that cannot be recorded does not happen.
  await writeAudit({
    organization_id: r.organization_id,
    actor_id: new mongoose.Types.ObjectId(actor.user_id),
    actor_role: primary_role,
    action: "verification.image_viewed",
    entity_type: "verification_record",
    entity_id: r._id,
    after: { kind },
    ...ctx,
  });
  const ciphertext = await getObject(image.bucket, image.key);
  if (!ciphertext) throw new AppError("not_found", "photo not found");
  return decryptImage(ciphertext, image, `${r._id}:${kind}`);
}

const DECISIONS: Record<
  VerificationDecisionBody["decision"],
  { from: VerificationResult[]; to: VerificationResult }
> = {
  approve: { from: ["processing"], to: "verified" },
  // From "failed" as well, so a declined applicant can be given another try.
  retake: { from: ["processing", "failed"], to: "retake" },
  decline: { from: ["processing"], to: "failed" },
};

export async function decideVerification(
  actor: Actor,
  primary_role: string | null,
  id: string,
  body: VerificationDecisionBody,
  ctx: RequestCtx
): Promise<void> {
  if (!can(actor, "verifications.decide")) {
    throw new AppError("forbidden", "you do not have permission to decide identity checks");
  }
  const record = await findForStaff(actor, id);
  const rule = DECISIONS[body.decision];
  if (record.version !== body.version) {
    throw new AppError("version_conflict", "this check changed, reload and try again");
  }
  if (!rule.from.includes(record.result)) {
    throw new AppError("conflict", "this check has already been decided");
  }
  if (body.decision === "approve") {
    const gone = requiredImages(record.document_type).some((k) => !record.images?.[k]);
    if (gone) throw new AppError("conflict", "some photos are missing, ask for new ones");
  }

  const now = new Date();
  const actorId = new mongoose.Types.ObjectId(actor.user_id);
  const message = body.decision === "approve" ? null : body.message;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const moved = await VerificationRecord.updateOne(
        { _id: record._id, result: record.result, version: record.version },
        {
          $set: {
            result: rule.to,
            open: false,
            completed_at: now,
            decided_by: actorId,
            checklist: body.decision === "approve" ? body.checklist : null,
            reason_code: body.decision === "approve" ? null : body.reason,
            applicant_message: message,
            internal_note: body.note || null,
            purge_after: purgeDate(now),
          },
          $inc: { version: 1 },
        },
        { session }
      );
      if (moved.modifiedCount !== 1) {
        throw new AppError("version_conflict", "this check changed, reload and try again");
      }

      const approved = rule.to === "verified";
      const updated = await OrphanageApplication.findOneAndUpdate(
        {
          _id: record.application_id,
          // The reviewer matched this exact name to the document.
          ...(approved
            ? { identity_verified: false, "representative.full_name": record.person_name }
            : {}),
        },
        {
          ...(approved ? { $set: { identity_verified: true, identity_verified_at: now } } : {}),
          $inc: { version: 1 },
          $push: {
            events: {
              at: now,
              actor_user_id: actorId,
              action: `identity_${rule.to}`,
              from_status: null,
              to_status: null,
              note: approved ? "The representative's identity was verified." : message,
              visible_to_applicant: true,
            },
          },
        },
        { new: true, session }
      ).lean<OrphanageApplicationDoc | null>();
      if (!updated) {
        throw new AppError("conflict", "the representative's name has changed since this check");
      }

      await writeAudit(
        {
          organization_id: record.organization_id,
          actor_id: actorId,
          actor_role: primary_role,
          action: `verification.${body.decision}`,
          entity_type: "verification_record",
          entity_id: record._id,
          before: { result: record.result },
          after: {
            result: rule.to,
            reason: body.decision === "approve" ? null : body.reason,
          },
          ...ctx,
        },
        session
      );
      await enqueue(
        {
          organization_id: record.organization_id,
          topic: "mail.verification_outcome",
          payload: {
            to: updated.contact_email,
            name: record.person_name,
            reference: updated.reference,
            result: rule.to,
            message,
          },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }
}

/* ───────────────────────── Retention ───────────────────────── */

async function removeObjects(images: (VerificationImage | undefined)[]): Promise<void> {
  for (const i of images) {
    if (!i) continue;
    await deleteObject(i.bucket, i.key).catch((err: unknown) => {
      log.warn({ key: i.key, err: (err as Error).message }, "verification.delete_failed");
    });
  }
}

/**
 * Deletes photos and dates of birth that have passed their retention date and
 * expires abandoned checks. Safe to run from several processes at once.
 */
export async function purgeVerifications(now = new Date()): Promise<number> {
  const due = await VerificationRecord.find({ purged_at: null, purge_after: { $lte: now } })
    .limit(200)
    .lean<VerificationRecordDoc[]>();
  let purged = 0;
  for (const r of due) {
    // Claim first, so a check submitted this instant keeps its photos.
    const claimed = await VerificationRecord.findOneAndUpdate(
      { _id: r._id, purged_at: null, purge_after: { $lte: now } },
      {
        $set: {
          purged_at: now,
          images: {},
          date_of_birth: null,
          ...(r.result === "pending" ? { result: "expired", open: false } : {}),
        },
        $inc: { version: 1 },
      },
      { new: false }
    ).lean<VerificationRecordDoc | null>();
    if (!claimed) continue;
    await removeObjects(Object.values(claimed.images ?? {}));
    purged++;
  }
  return purged;
}
