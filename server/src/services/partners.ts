import mongoose from "mongoose";
import {
  AssistanceRequest,
  FundingAgreement,
  OrphanageApplication,
  Partner,
  PartnerAchievement,
  PartnerMilestone,
  PartnerReport,
  PayForwardContribution,
  RoleAssignment,
  User,
  type AssistanceRequestDoc,
  type PartnerAchievementDoc,
  type PartnerDoc,
  type PartnerMilestoneDoc,
  type PartnerPhoto,
  type PartnerReportDoc,
} from "@/models/index.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import {
  MAX_REPLIES,
  MAX_REPORT_PHOTOS,
  currentPeriod,
  isPastDue,
  periodsSince,
  reportData,
  reportDue,
  type ReportDraftData,
} from "@shared/schemas/partners.js";
import { can, type Action, type Actor } from "@/policy/index.js";
import { AppError } from "@/util/errors.js";
import { log } from "@/util/log.js";
import { LINEUP_STATUSES, setPublicConsent } from "./applications.js";
import type { Staff } from "./applicationReview.js";
import { writeAudit } from "./audit.js";
import { decryptImage, encryptImage } from "./identityCrypto.js";
import { scanBuffer, sniffBuffer, stripMetadata } from "./mediaProcessing.js";
import { enqueue } from "./outbox.js";
import { bucketName, deleteObject, getObject, putObject } from "./storage.js";
import { assignRole, inviteUser, revokeRole } from "./users.js";
import { verificationReady } from "./verifications.js";

// =============================================================================
// Partner homes.
//
// The one rule that keeps homes apart: a home is found from the login, never
// from the request. `homeOf()` is the only way in for a partner, and every
// query after it is filtered by that home's id.
// =============================================================================

/** The person acting, on either side. */
export type Person = Staff;

type Id = mongoose.Types.ObjectId;
const oid = (id: string): Id => {
  if (!mongoose.isValidObjectId(id)) throw new AppError("not_found", "not found");
  return new mongoose.Types.ObjectId(id);
};

export async function homeOf(actor: Actor): Promise<PartnerDoc> {
  const scope = actor.assignments.find((a) => a.role === "partner_manager" && a.scope_type === "partner");
  if (!scope?.scope_id || !can(actor, "partner.open", { kind: "partner", id: scope.scope_id })) {
    throw new AppError("forbidden", "this login is not linked to a partner home");
  }
  const home = await Partner.findOne({
    _id: scope.scope_id,
    organization_id: actor.organization_id,
  }).lean<PartnerDoc | null>();
  if (!home) throw new AppError("not_found", "partner home not found");
  if (home.status !== "active") {
    throw new AppError("forbidden", "this dashboard is closed, please contact the foundation");
  }
  return home;
}

/** A home as staff see it. */
export async function homeForStaff(actor: Actor, id: string, action: Action = "partners.read"): Promise<PartnerDoc> {
  if (!can(actor, action)) throw new AppError("forbidden", "you do not have permission to do this");
  const home = await Partner.findOne({ _id: oid(id), organization_id: actor.organization_id }).lean<PartnerDoc | null>();
  if (!home) throw new AppError("not_found", "partner home not found");
  return home;
}

async function audit(
  who: Person,
  home: PartnerDoc,
  action: string,
  entity: { type?: string; id?: Id } = {},
  after: Record<string, unknown> = {}
): Promise<void> {
  await writeAudit({
    organization_id: home.organization_id,
    actor_id: oid(who.actor.user_id),
    actor_role: who.primary_role,
    action: `partner.${action}`,
    entity_type: entity.type ?? "partner",
    entity_id: entity.id ?? home._id,
    after: { partner_id: home._id.toString(), ...after },
    ...who.ctx,
  });
}

async function managers(home: PartnerDoc) {
  const live = await RoleAssignment.find({
    organization_id: home.organization_id,
    role: "partner_manager",
    scope_type: "partner",
    scope_id: home._id,
    revoked_at: null,
  }).lean();
  const users = await User.find({ _id: { $in: live.map((a) => a.user_id) } })
    .select("email display_name status last_login_at")
    .lean();
  return live.flatMap((a) => {
    const u = users.find((x) => x._id.equals(a.user_id));
    return u
      ? [{ id: a._id.toString(), name: u.display_name, email: u.email, status: u.status, last_login_at: u.last_login_at }]
      : [];
  });
}

/** Tells a home that something changed. */
export async function tellHome(home: PartnerDoc, subject: string, message: string, path: string): Promise<void> {
  for (const m of await managers(home)) {
    if (m.status !== "active") continue;
    await enqueue({
      organization_id: home.organization_id,
      topic: "mail.partner_update",
      payload: { to: m.email, subject, message, path },
    });
  }
}

export async function tellStaff(home: PartnerDoc, subject: string): Promise<void> {
  await enqueue({
    organization_id: home.organization_id,
    topic: "notify.partner_activity",
    payload: { subject, partner_id: home._id.toString(), home: home.name },
  });
}

/* ───────────────────────── Views ───────────────────────── */

const reportView = (r: PartnerReportDoc) => ({
  period: r.period,
  status: r.status,
  version: r.version,
  data: r.data ?? {},
  photos: r.photos.map((p) => ({ id: p.id })),
  submitted_at: r.submitted_at,
  review_note: r.review_note,
  reviewed_at: r.reviewed_at,
});

const milestoneView = (m: PartnerMilestoneDoc) => ({
  id: m._id.toString(),
  title: m.title,
  detail: m.detail,
  due_on: m.due_on,
  status: m.status,
  partner_note: m.partner_note,
  staff_note: m.staff_note,
  done_at: m.done_at,
});

const requestView = (r: AssistanceRequestDoc, staff: boolean) => ({
  id: r._id.toString(),
  kind: r.kind,
  subject: r.subject,
  closed: r.closed,
  updated_at: r.updated_at,
  // Homes hear from the foundation, not from a named member of staff.
  messages: r.messages.map((m) => ({
    at: m.at,
    from: m.from,
    name: m.from === "partner" || staff ? m.name : "Sarah's Foundation",
    message: m.message,
  })),
});

const achievementView = (a: PartnerAchievementDoc) => ({
  id: a._id.toString(),
  title: a.title,
  story: a.story,
  happened_on: a.happened_on,
  status: a.status,
  staff_note: a.staff_note,
});

const waitingForHome = (r: { status: string } | undefined) =>
  !r || r.status === "draft" || r.status === "changes_requested";

export const overduePeriods = (home: PartnerDoc, reports: { period: string; status: string }[]): string[] =>
  periodsSince(home.first_period).filter(
    (p) => isPastDue(p) && waitingForHome(reports.find((r) => r.period === p))
  );

async function records(home: PartnerDoc, staff: boolean) {
  const mine = { partner_id: home._id };
  const [reports, milestones, requests, achievements, application, toSign, gift] = await Promise.all([
    PartnerReport.find(mine).sort({ period: -1 }).lean<PartnerReportDoc[]>(),
    PartnerMilestone.find(mine).sort({ due_on: 1, created_at: 1 }).lean<PartnerMilestoneDoc[]>(),
    AssistanceRequest.find(mine).sort({ closed: 1, updated_at: -1 }).limit(100).lean<AssistanceRequestDoc[]>(),
    PartnerAchievement.find(mine).sort({ happened_on: -1 }).limit(200).lean<PartnerAchievementDoc[]>(),
    OrphanageApplication.findOne({ _id: home.application_id, organization_id: home.organization_id })
      .select("agreement.consents_to_public_listing public_listing public_slug")
      .lean<OrphanageApplicationDoc | null>(),
    FundingAgreement.exists({ ...mine, status: "offered" }),
    PayForwardContribution.exists({ ...mine, status: "approved" }),
  ]);
  // A home's unsent draft is its own business until it is sent.
  const seen = staff ? reports.filter((r) => r.status !== "draft") : reports;
  return {
    home: {
      id: home._id.toString(),
      name: home.name,
      country: home.country,
      region: home.region,
      project_title: home.project_title,
      currency: home.currency,
      first_period: home.first_period,
      children_supported: home.children_supported,
      status: home.status,
      profile: home.profile,
      listing: {
        allowed: (application?.agreement as { consents_to_public_listing?: boolean })?.consents_to_public_listing === true,
        public: application?.public_listing === true,
        slug: application?.public_listing ? application.public_slug : null,
      },
    },
    periods: periodsSince(home.first_period).map((p) => ({ period: p, due_on: reportDue(p) })),
    overdue: overduePeriods(home, reports),
    reports: seen.map(reportView),
    milestones: milestones.map(milestoneView),
    requests: requests.map((r) => requestView(r, staff)),
    achievements: achievements.map(achievementView),
    agreement_to_sign: toSign !== null,
    gift_to_decide: gift !== null,
  };
}

export const partnerOverview = async (actor: Actor) => records(await homeOf(actor), false);

export async function partnerDetail(actor: Actor, id: string) {
  const home = await homeForStaff(actor, id);
  const [rest, people] = await Promise.all([records(home, true), managers(home)]);
  return {
    ...rest,
    application_id: home.application_id.toString(),
    managers: people,
    can: { review: can(actor, "partners.review"), manage: can(actor, "partners.manage") },
  };
}

export async function listPartners(actor: Actor) {
  if (!can(actor, "partners.read")) throw new AppError("forbidden", "you do not have permission to do this");
  const homes = await Partner.find({ organization_id: actor.organization_id })
    .sort({ status: 1, name: 1 })
    .limit(500)
    .lean<PartnerDoc[]>();
  const theirs = { partner_id: { $in: homes.map((h) => h._id) } };
  const [reports, requests, achievements, milestones] = await Promise.all([
    PartnerReport.find(theirs).select("partner_id period status").lean(),
    AssistanceRequest.find({ ...theirs, closed: false }).select("partner_id kind").lean(),
    PartnerAchievement.find({ ...theirs, status: "submitted" }).select("partner_id").lean(),
    PartnerMilestone.find({ ...theirs, status: "ready" }).select("partner_id").lean(),
  ]);
  return homes.map((h) => {
    const own = <T extends { partner_id: Id }>(rows: T[]) => rows.filter((r) => r.partner_id.equals(h._id));
    return {
      id: h._id.toString(),
      name: h.name,
      country: h.country,
      project_title: h.project_title,
      children_supported: h.children_supported,
      status: h.status,
      overdue: h.status === "active" ? overduePeriods(h, own(reports)) : [],
      to_review: own(reports).filter((r) => r.status === "submitted").length,
      open_requests: own(requests).length,
      urgent: own(requests).some((r) => r.kind === "urgent"),
      to_approve: own(achievements).length + own(milestones).length,
    };
  });
}

/* ───────────────────────── Setting a home up ───────────────────────── */

export async function createPartner(
  staff: Staff,
  input: { application_id: string; currency: string; first_period: string }
): Promise<string> {
  if (!can(staff.actor, "partners.manage")) {
    throw new AppError("forbidden", "only a founder or director can set up a partner home");
  }
  const app = await OrphanageApplication.findOne({
    _id: oid(input.application_id),
    organization_id: staff.actor.organization_id,
  }).lean<OrphanageApplicationDoc | null>();
  if (!app) throw new AppError("not_found", "application not found");
  if (![...LINEUP_STATUSES, "approved", "completed"].includes(app.status) || !app.identity_verified || !app.org_verified) {
    throw new AppError("conflict", "the application must be approved and fully verified first");
  }
  if (input.first_period > currentPeriod()) {
    throw new AppError("bad_request", "the first report cannot be for a future month");
  }
  const s = (section: Record<string, unknown>, key: string, max: number) =>
    typeof section[key] === "string" ? (section[key] as string).slice(0, max) : "";
  try {
    const home = await Partner.create({
      organization_id: app.organization_id,
      application_id: app._id,
      name: s(app.organisation, "name", 200),
      country: s(app.organisation, "country", 80),
      region: s(app.organisation, "region", 120),
      project_title: s(app.plan, "title", 200),
      currency: input.currency,
      first_period: input.first_period,
      children_supported:
        typeof app.children.children_supported === "number" ? app.children.children_supported : null,
      profile: {
        about: "",
        phone: s(app.organisation, "phone", 32),
        email: s(app.organisation, "email", 254),
        website: s(app.organisation, "website", 300),
      },
    });
    await audit(staff, home, "created");
    return home._id.toString();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new AppError("conflict", "this home already has a dashboard");
    }
    throw err;
  }
}

/** Returns a sign-up link, or null when the person already has an account. */
export async function inviteManager(
  staff: Staff,
  id: string,
  input: { email: string; display_name: string }
): Promise<{ token: string | null }> {
  const home = await homeForStaff(staff.actor, id, "partners.manage");
  if (home.status !== "active") throw new AppError("conflict", "open the dashboard again first");
  const scope = { role: "partner_manager", scope_type: "partner", scope_id: home._id.toString() } as const;

  // Someone removed earlier keeps their account, so they only need access back.
  const known = await User.findOne({
    organization_id: home.organization_id,
    email: input.email,
    status: "active",
  }).lean();
  if (known) {
    const all = await RoleAssignment.find({ user_id: known._id }).lean();
    const only = all.length > 0 && all.every((a) => a.role === "partner_manager" && a.scope_id?.equals(home._id));
    if (!only) throw new AppError("conflict", "that email already has an account, use another one");
    await assignRole(staff.actor, { user_id: known._id.toString(), ...scope }, staff.ctx);
    return { token: null };
  }
  const { token } = await inviteUser(staff.actor, { ...input, ...scope }, staff.ctx);
  return { token };
}

export async function removeManager(staff: Staff, id: string, assignment_id: string): Promise<void> {
  const home = await homeForStaff(staff.actor, id, "partners.manage");
  const found = await RoleAssignment.exists({
    _id: oid(assignment_id),
    role: "partner_manager",
    scope_type: "partner",
    scope_id: home._id,
  });
  if (!found) throw new AppError("not_found", "login not found");
  await revokeRole(staff.actor, { assignment_id }, staff.ctx);
}

export async function setPartnerActive(staff: Staff, id: string, active: boolean): Promise<void> {
  const home = await homeForStaff(staff.actor, id, "partners.manage");
  await Partner.updateOne({ _id: home._id }, { $set: { status: active ? "active" : "closed" } });
  await audit(staff, home, active ? "reopened" : "closed");
}

/* ───────────────────────── Profile ───────────────────────── */

export async function saveProfile(who: Person, profile: PartnerDoc["profile"]): Promise<void> {
  const home = await homeOf(who.actor);
  await Partner.updateOne({ _id: home._id }, { $set: { profile } });
  await audit(who, home, "profile_updated");
}

export async function setListing(who: Person, consent: boolean): Promise<void> {
  const home = await homeOf(who.actor);
  const app = await OrphanageApplication.findOne({
    _id: home.application_id,
    organization_id: home.organization_id,
  }).lean<OrphanageApplicationDoc | null>();
  if (!app) throw new AppError("not_found", "application not found");
  await setPublicConsent(app, consent);
  await audit(who, home, consent ? "listing_allowed" : "listing_withdrawn");
}

/* ───────────────────────── Monthly reports ───────────────────────── */

const HOME_EDITABLE = ["draft", "changes_requested"];
const isDuplicate = (err: unknown) => (err as { code?: number }).code === 11000;

function assertPeriod(home: PartnerDoc, period: string): void {
  if (period < home.first_period || period > currentPeriod()) {
    throw new AppError("bad_request", "there is no report for this month");
  }
}

const findReport = (home: PartnerDoc, period: string) =>
  PartnerReport.findOne({ partner_id: home._id, period }).lean<PartnerReportDoc | null>();

/**
 * Saves a report, and sends it when `submit` is set. On a weak connection the
 * reply to a successful send can be lost, so sending the same report twice
 * succeeds both times and is recorded once.
 */
export async function saveReport(who: Person, period: string, data: ReportDraftData, submit: boolean) {
  const home = await homeOf(who.actor);
  assertPeriod(home, period);
  if (submit) {
    const r = reportData.safeParse(data);
    if (!r.success) {
      throw new AppError("bad_request", "some answers are missing", {
        fields: Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message])),
      });
    }
  }
  try {
    const saved = await PartnerReport.findOneAndUpdate(
      { partner_id: home._id, period, status: { $in: HOME_EDITABLE } },
      {
        $set: {
          data,
          ...(submit
            ? { status: "submitted", submitted_at: new Date(), submitted_by: oid(who.actor.user_id) }
            : {}),
        },
        $inc: { version: 1 },
        $setOnInsert: { organization_id: home.organization_id },
      },
      { new: true, upsert: true }
    ).lean<PartnerReportDoc>();
    if (submit) {
      await audit(who, home, "report_submitted", { type: "partner_report", id: saved._id }, { period });
      await tellStaff(home, `Report for ${period} is ready to review`);
    }
    return reportView(saved);
  } catch (err) {
    if (!isDuplicate(err)) throw err;
    const existing = await findReport(home, period);
    const keys = Object.keys(data) as (keyof ReportDraftData)[];
    if (submit && existing?.status === "submitted" && keys.every((k) => existing.data[k] === data[k])) {
      return reportView(existing);
    }
    throw new AppError("conflict", "this report has already been sent");
  }
}

const photoContext = (home: PartnerDoc, period: string, id: string) => `partner:${home._id}:${period}:${id}`;

async function dropPhoto(p: PartnerPhoto): Promise<void> {
  await deleteObject(p.bucket, p.key).catch((err: unknown) => {
    log.warn({ key: p.key, err: (err as Error).message }, "partner_photo.delete_failed");
  });
}

/** The phone picks the id, so a photo that is retried is stored once. */
export async function addReportPhoto(who: Person, period: string, id: string, body: Buffer) {
  if (!verificationReady()) throw new AppError("unavailable", "photo upload is not available yet");
  const home = await homeOf(who.actor);
  assertPeriod(home, period);
  const before = await findReport(home, period);
  if (before?.photos.some((p) => p.id === id)) return reportView(before);

  const sniffed = sniffBuffer(body);
  if (sniffed.kind !== "jpeg" && sniffed.kind !== "png") {
    throw new AppError("bad_request", "please choose a JPG or PNG photo");
  }
  if (!(await scanBuffer(body)).ok) throw new AppError("bad_request", "this photo could not be accepted");
  const { buf } = stripMetadata(body, sniffed.mime);
  const { ciphertext, ...envelope } = encryptImage(buf, photoContext(home, period, id));
  const photo: PartnerPhoto = {
    id,
    mime: sniffed.mime,
    byte_size: buf.length,
    bucket: bucketName("documents"),
    // Each attempt has its own file, so clearing up one never harms another.
    key: `partners/${home._id}/${period}/${id}-${new mongoose.Types.ObjectId()}.bin`,
    ...envelope,
  };
  await putObject(photo.bucket, photo.key, ciphertext, "application/octet-stream");
  try {
    const saved = await PartnerReport.findOneAndUpdate(
      {
        partner_id: home._id,
        period,
        status: { $in: HOME_EDITABLE },
        "photos.id": { $ne: id },
        [`photos.${MAX_REPORT_PHOTOS - 1}`]: { $exists: false },
      },
      { $push: { photos: photo }, $inc: { version: 1 }, $setOnInsert: { organization_id: home.organization_id } },
      { new: true, upsert: true }
    ).lean<PartnerReportDoc>();
    return reportView(saved);
  } catch (err) {
    await dropPhoto(photo);
    if (!isDuplicate(err)) throw err;
    const now = await findReport(home, period);
    if (now?.photos.some((p) => p.id === id)) return reportView(now);
    throw new AppError(
      "conflict",
      now && HOME_EDITABLE.includes(now.status)
        ? `no more photos can be added (the limit is ${MAX_REPORT_PHOTOS})`
        : "this report has already been sent"
    );
  }
}

export async function removeReportPhoto(who: Person, period: string, id: string) {
  const home = await homeOf(who.actor);
  const before = await PartnerReport.findOneAndUpdate(
    { partner_id: home._id, period, status: { $in: HOME_EDITABLE }, "photos.id": id },
    { $pull: { photos: { id } }, $inc: { version: 1 } }
  ).lean<PartnerReportDoc | null>();
  if (!before) throw new AppError("not_found", "photo not found");
  await dropPhoto(before.photos.find((p) => p.id === id)!);
}

async function openPhoto(home: PartnerDoc, period: string, id: string) {
  const report = await findReport(home, period);
  const photo = report?.photos.find((p) => p.id === id);
  if (!report || !photo) throw new AppError("not_found", "photo not found");
  return {
    report,
    read: async () => {
      const ct = await getObject(photo.bucket, photo.key);
      if (!ct) throw new AppError("not_found", "photo not found");
      return { body: decryptImage(ct, photo, photoContext(home, period, id)), mime: photo.mime };
    },
  };
}

export const readOwnPhoto = async (actor: Actor, period: string, id: string) =>
  (await openPhoto(await homeOf(actor), period, id)).read();

export async function readPhotoAsStaff(staff: Staff, home_id: string, period: string, id: string) {
  const home = await homeForStaff(staff.actor, home_id);
  const { report, read } = await openPhoto(home, period, id);
  if (report.status === "draft") throw new AppError("not_found", "photo not found");
  // Written first: a view that cannot be recorded does not happen.
  await audit(staff, home, "photo_viewed", { type: "partner_report", id: report._id }, { period, photo_id: id });
  return read();
}

export async function reviewReport(
  staff: Staff,
  home_id: string,
  period: string,
  input: { version: number; approve: boolean; note: string }
): Promise<void> {
  const home = await homeForStaff(staff.actor, home_id, "partners.review");
  const saved = await PartnerReport.findOneAndUpdate(
    { partner_id: home._id, period, status: "submitted", version: input.version },
    {
      $set: {
        status: input.approve ? "approved" : "changes_requested",
        review_note: input.note,
        reviewed_at: new Date(),
        reviewed_by: oid(staff.actor.user_id),
      },
      $inc: { version: 1 },
    },
    { new: true }
  ).lean<PartnerReportDoc | null>();
  if (!saved) throw new AppError("version_conflict", "this report changed, reload and try again");
  if (input.approve) {
    // Only the latest approved month says how many children live there now.
    const newer = await PartnerReport.exists({ partner_id: home._id, status: "approved", period: { $gt: period } });
    if (!newer) {
      await Partner.updateOne({ _id: home._id }, { $set: { children_supported: saved.data.children_supported } });
    }
  }
  await audit(
    staff,
    home,
    input.approve ? "report_approved" : "report_returned",
    { type: "partner_report", id: saved._id },
    { period }
  );
  await tellHome(
    home,
    input.approve ? `Your report for ${period} is approved` : `Your report for ${period} needs a change`,
    input.note,
    `/partner/reports/${period}`
  );
}

/* ───────────────────────── Milestones ───────────────────────── */

export async function addMilestone(
  staff: Staff,
  home_id: string,
  input: { title: string; detail: string; due_on: string | null }
): Promise<void> {
  const home = await homeForStaff(staff.actor, home_id, "partners.review");
  const m = await PartnerMilestone.create({ organization_id: home.organization_id, partner_id: home._id, ...input });
  await audit(staff, home, "milestone_added", { type: "partner_milestone", id: m._id }, { title: input.title });
}

export async function removeMilestone(staff: Staff, home_id: string, id: string): Promise<void> {
  const home = await homeForStaff(staff.actor, home_id, "partners.review");
  if (await FundingAgreement.exists({ "stages.milestone_id": oid(id), status: { $in: ["draft", "offered", "active"] } })) {
    throw new AppError("conflict", "a funding agreement depends on this milestone");
  }
  // One the home has worked on is part of its history.
  const m = await PartnerMilestone.findOneAndDelete({ _id: oid(id), partner_id: home._id, status: "planned" }).lean();
  if (!m) throw new AppError("conflict", "only a milestone that has not started can be removed");
  await audit(staff, home, "milestone_removed", { type: "partner_milestone", id: m._id }, { title: m.title });
}

export async function progressMilestone(
  who: Person,
  id: string,
  input: { status: "in_progress" | "ready"; note: string }
): Promise<void> {
  const home = await homeOf(who.actor);
  const m = await PartnerMilestone.findOneAndUpdate(
    { _id: oid(id), partner_id: home._id, status: { $ne: "done" } },
    { $set: { status: input.status, partner_note: input.note } }
  ).lean();
  if (!m) throw new AppError("not_found", "milestone not found");
  if (input.status === "ready" && m.status !== "ready") await tellStaff(home, `"${m.title}" is ready to check`);
}

export async function checkMilestone(
  staff: Staff,
  home_id: string,
  id: string,
  input: { done: boolean; note: string }
): Promise<void> {
  const home = await homeForStaff(staff.actor, home_id, "partners.review");
  const m = await PartnerMilestone.findOneAndUpdate(
    { _id: oid(id), partner_id: home._id },
    {
      $set: {
        status: input.done ? "done" : "in_progress",
        staff_note: input.note,
        done_at: input.done ? new Date() : null,
      },
    }
  ).lean();
  if (!m) throw new AppError("not_found", "milestone not found");
  await audit(
    staff,
    home,
    input.done ? "milestone_done" : "milestone_reopened",
    { type: "partner_milestone", id: m._id },
    { title: m.title }
  );
  await tellHome(
    home,
    input.done ? `Milestone reached: ${m.title}` : `More to do: ${m.title}`,
    input.note,
    "/partner/milestones"
  );
}

/* ───────────────────────── Requests and messages ───────────────────────── */

async function message(who: Person, from: "partner" | "staff", text: string) {
  const user = await User.findById(who.actor.user_id).select("display_name").lean();
  return { at: new Date(), by: oid(who.actor.user_id), from, name: user?.display_name ?? "", message: text };
}

export async function openRequest(
  who: Person,
  input: { kind: AssistanceRequestDoc["kind"]; subject: string; message: string }
): Promise<void> {
  const home = await homeOf(who.actor);
  await AssistanceRequest.create({
    organization_id: home.organization_id,
    partner_id: home._id,
    kind: input.kind,
    subject: input.subject,
    messages: [await message(who, "partner", input.message)],
  });
  await tellStaff(home, `${input.kind === "urgent" ? "URGENT: " : ""}${input.subject}`);
}

async function addReply(home: PartnerDoc, id: string, reply: Awaited<ReturnType<typeof message>>) {
  const r = await AssistanceRequest.findOneAndUpdate(
    { _id: oid(id), partner_id: home._id, [`messages.${MAX_REPLIES - 1}`]: { $exists: false } },
    { $push: { messages: reply }, $set: { closed: false } }
  ).lean();
  if (!r) throw new AppError("not_found", "this conversation cannot be answered, please start a new one");
  return r;
}

export async function replyAsHome(who: Person, id: string, text: string): Promise<void> {
  const home = await homeOf(who.actor);
  const r = await addReply(home, id, await message(who, "partner", text));
  await tellStaff(home, `New reply: ${r.subject}`);
}

export async function replyAsStaff(staff: Staff, home_id: string, id: string, text: string): Promise<void> {
  const home = await homeForStaff(staff.actor, home_id, "partners.review");
  const r = await addReply(home, id, await message(staff, "staff", text));
  await tellHome(home, `New reply: ${r.subject}`, text, "/partner/help");
}

export async function setRequestClosed(staff: Staff, home_id: string, id: string, closed: boolean): Promise<void> {
  const home = await homeForStaff(staff.actor, home_id, "partners.review");
  const r = await AssistanceRequest.findOneAndUpdate({ _id: oid(id), partner_id: home._id }, { $set: { closed } }).lean();
  if (!r) throw new AppError("not_found", "request not found");
  await audit(staff, home, closed ? "request_closed" : "request_reopened", { type: "assistance_request", id: r._id });
}

/* ───────────────────────── Achievements ───────────────────────── */

export async function addAchievement(
  who: Person,
  input: { title: string; story: string; happened_on: string }
): Promise<void> {
  const home = await homeOf(who.actor);
  await PartnerAchievement.create({ organization_id: home.organization_id, partner_id: home._id, ...input });
  await tellStaff(home, `Achievement to approve: ${input.title}`);
}

export async function withdrawAchievement(who: Person, id: string): Promise<void> {
  const home = await homeOf(who.actor);
  const a = await PartnerAchievement.findOneAndUpdate(
    { _id: oid(id), partner_id: home._id, status: { $in: ["submitted", "published"] } },
    { $set: { status: "withdrawn" } }
  ).lean();
  if (!a) throw new AppError("not_found", "achievement not found");
  await audit(who, home, "achievement_withdrawn", { type: "partner_achievement", id: a._id });
}

export async function decideAchievement(
  staff: Staff,
  home_id: string,
  id: string,
  input: { publish: boolean; note: string }
): Promise<void> {
  const home = await homeForStaff(staff.actor, home_id, "partners.manage");
  const a = await PartnerAchievement.findOneAndUpdate(
    { _id: oid(id), partner_id: home._id, status: { $in: input.publish ? ["submitted"] : ["submitted", "published"] } },
    {
      $set: {
        status: input.publish ? "published" : "declined",
        staff_note: input.note,
        decided_by: oid(staff.actor.user_id),
        decided_at: new Date(),
      },
    }
  ).lean();
  if (!a) throw new AppError("conflict", "this achievement changed, reload and try again");
  await audit(staff, home, input.publish ? "achievement_published" : "achievement_declined", {
    type: "partner_achievement",
    id: a._id,
  });
  await tellHome(
    home,
    input.publish ? `Your achievement is approved: ${a.title}` : `About your achievement: ${a.title}`,
    input.note,
    "/partner/home"
  );
}
