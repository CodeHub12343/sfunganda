import crypto from "node:crypto";
import mongoose from "mongoose";
import { IdSequence, OrphanageApplication, VerificationRecord } from "@/models/index.js";
import type {
  OrphanageApplicationDoc,
  ApplicationEvent,
} from "@/models/OrphanageApplication.js";
import {
  submittableApplication,
  type ApplicationDraftBody,
  type ApplicationStatus,
  type ApplicationDecisionBody,
} from "@shared/schemas/applications.js";
import { AppError } from "@/util/errors.js";
import { can, type Actor } from "@/policy/index.js";

// =============================================================================
// Programme application service.
//
// Rules this module is responsible for, none of which may be enforced only in
// the UI:
//   1. An application cannot be submitted until every required field is
//      present AND Persona has returned a successful identity result.
//   2. Only a decision action can change status once submitted, and decisions
//      are role-gated through `can()`.
//   3. The decider may not be the person who last reviewed it.
//   4. Nothing reaches the public lineup without explicit applicant consent
//      AND a publish decision, and the public projection is allow-listed.
// =============================================================================

const SECTIONS = [
  "organisation",
  "representative",
  "children",
  "finance",
  "facilities",
  "plan",
  "agreement",
] as const;

type Section = (typeof SECTIONS)[number];

/** Statuses from which an applicant may still edit their own draft. */
const APPLICANT_EDITABLE: ApplicationStatus[] = ["draft", "additional_info_required"];

export function hashAccessToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function newAccessToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

async function allocateReference(
  organization_id: mongoose.Types.ObjectId,
  year: number,
  session?: mongoose.ClientSession
): Promise<string> {
  const seq = await IdSequence.findOneAndUpdate(
    { organization_id, kind: "orphanage_application", year },
    {
      $inc: { next_value: 1 },
      $setOnInsert: { organization_id, kind: "orphanage_application", year },
    },
    { upsert: true, new: true, ...(session ? { session } : {}) }
  );
  const n = (seq.next_value - 1).toString().padStart(4, "0");
  return `SSP-${year}-${n}`;
}

/**
 * Only the last four characters of an identity document number are retained.
 * Enough for a reviewer to match a record to the document Persona checked,
 * without the record becoming an identity document in its own right.
 */
function maskIdNumber(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  return `••••${trimmed.slice(-4)}`;
}

function event(e: Partial<ApplicationEvent> & { action: string }): ApplicationEvent {
  return {
    at: new Date(),
    actor_user_id: e.actor_user_id ?? null,
    action: e.action,
    from_status: e.from_status ?? null,
    to_status: e.to_status ?? null,
    note: e.note ?? null,
    visible_to_applicant: e.visible_to_applicant ?? false,
  };
}

/* ───────────────────────── Applicant-facing ───────────────────────── */

export async function startApplication(input: {
  organization_id: mongoose.Types.ObjectId;
  organisation_name: string;
  country: string;
  representative_email: string;
  representative_name: string;
}): Promise<{ reference: string; access_token: string; application_id: string }> {
  const year = new Date().getUTCFullYear();
  const reference = await allocateReference(input.organization_id, year);
  const access_token = newAccessToken();

  const doc = await OrphanageApplication.create({
    organization_id: input.organization_id,
    reference,
    status: "draft",
    version: 0,
    access_token_hash: hashAccessToken(access_token),
    contact_email: input.representative_email,
    organisation: { name: input.organisation_name, country: input.country },
    representative: {
      full_name: input.representative_name,
      email: input.representative_email,
    },
    children: {},
    finance: {},
    facilities: {},
    plan: {},
    agreement: {},
    documents: [],
    events: [event({ action: "created", to_status: "draft" })],
  });

  // The token is returned exactly once. Only its hash is stored, so a lost
  // token cannot be recovered — it has to be reissued to the contact email.
  return {
    reference: doc.reference,
    access_token,
    application_id: doc._id.toString(),
  };
}

export async function findByAccessToken(
  organization_id: mongoose.Types.ObjectId,
  token: string
): Promise<OrphanageApplicationDoc> {
  const doc = await OrphanageApplication.findOne({
    organization_id,
    access_token_hash: hashAccessToken(token),
  }).lean();
  if (!doc) throw new AppError("not_found", "application not found");
  return doc as OrphanageApplicationDoc;
}

export async function saveDraft(
  organization_id: mongoose.Types.ObjectId,
  token: string,
  body: ApplicationDraftBody
): Promise<OrphanageApplicationDoc> {
  const existing = await findByAccessToken(organization_id, token);
  if (!APPLICANT_EDITABLE.includes(existing.status)) {
    throw new AppError(
      "conflict",
      "this application is being reviewed and can no longer be edited"
    );
  }

  // Merge section by section so a partial save never clears untouched fields.
  const $set: Record<string, unknown> = {};
  for (const section of SECTIONS) {
    const patch = body[section as Section] as Record<string, unknown> | undefined;
    if (!patch) continue;
    const merged: Record<string, unknown> = {
      ...(existing[section] as Record<string, unknown>),
      ...patch,
    };
    if (section === "representative" && "id_document_number" in patch) {
      merged.id_document_number = maskIdNumber(patch.id_document_number);
    }
    $set[section] = merged;
  }
  if (Object.keys($set).length === 0) return existing;

  const updated = await OrphanageApplication.findOneAndUpdate(
    { _id: existing._id, version: existing.version },
    { $set, $inc: { version: 1 } },
    { new: true }
  ).lean();
  if (!updated) throw new AppError("version_conflict", "this application changed, reload and retry");
  return updated as OrphanageApplicationDoc;
}

/**
 * Returns the field paths that still block submission. The portal uses this to
 * show the applicant exactly what is outstanding rather than a generic error.
 */
export function submissionBlockers(doc: OrphanageApplicationDoc): {
  fields: Record<string, string>;
  identity_outstanding: boolean;
} {
  const parsed = submittableApplication.safeParse({
    organisation: doc.organisation,
    representative: doc.representative,
    children: doc.children,
    finance: doc.finance,
    facilities: doc.facilities,
    plan: doc.plan,
    agreement: doc.agreement,
  });
  const fields: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      fields[issue.path.join(".") || "_"] = issue.message;
    }
  }
  return { fields, identity_outstanding: !doc.identity_verified };
}

export async function submitApplication(
  organization_id: mongoose.Types.ObjectId,
  token: string
): Promise<OrphanageApplicationDoc> {
  const existing = await findByAccessToken(organization_id, token);
  if (!APPLICANT_EDITABLE.includes(existing.status)) {
    throw new AppError("conflict", "this application has already been submitted");
  }

  const { fields, identity_outstanding } = submissionBlockers(existing);
  if (identity_outstanding) {
    // The gate is here, in the service — not in the portal. A crafted request
    // cannot route around it.
    throw new AppError(
      "unprocessable",
      "identity verification must be completed before this application can be submitted",
      { fields: { identity_verification: "required" } }
    );
  }
  if (Object.keys(fields).length > 0) {
    throw new AppError("bad_request", "some required information is missing", { fields });
  }

  const now = new Date();
  const updated = await OrphanageApplication.findOneAndUpdate(
    { _id: existing._id, version: existing.version },
    {
      $set: { status: "submitted", submitted_at: now },
      $inc: { version: 1 },
      $push: {
        events: event({
          action: "submitted",
          from_status: existing.status,
          to_status: "submitted",
          visible_to_applicant: true,
          note: "Application submitted for review.",
        }),
      },
    },
    { new: true }
  ).lean();
  if (!updated) throw new AppError("version_conflict", "this application changed, reload and retry");
  return updated as OrphanageApplicationDoc;
}

/* ───────────────────────── Admin-facing ───────────────────────── */

const DECISION_RULES: Record<
  ApplicationDecisionBody["decision"],
  { from: ApplicationStatus[]; to: ApplicationStatus; action: "applications.review" | "applications.decide" }
> = {
  start_review: {
    from: ["submitted", "identity_verified", "org_verification_pending"],
    to: "under_review",
    action: "applications.review",
  },
  request_information: {
    from: ["submitted", "under_review", "org_verification_pending"],
    to: "additional_info_required",
    action: "applications.review",
  },
  approve: { from: ["under_review"], to: "approved", action: "applications.decide" },
  reject: {
    from: ["submitted", "under_review", "additional_info_required"],
    to: "rejected",
    action: "applications.decide",
  },
  mark_awaiting_funding: {
    from: ["approved"],
    to: "awaiting_funding",
    action: "applications.decide",
  },
};

export async function decideApplication(
  actor: Actor,
  application_id: string,
  body: ApplicationDecisionBody
): Promise<OrphanageApplicationDoc> {
  const rule = DECISION_RULES[body.decision];
  if (!can(actor, rule.action)) {
    throw new AppError("forbidden", "you do not have permission to make this decision");
  }

  const doc = await OrphanageApplication.findOne({
    _id: application_id,
    organization_id: actor.organization_id,
  }).lean();
  if (!doc) throw new AppError("not_found", "application not found");
  if (doc.version !== body.version) {
    throw new AppError("version_conflict", "this application changed, reload and retry");
  }
  if (!rule.from.includes(doc.status)) {
    throw new AppError(
      "conflict",
      `an application that is "${doc.status}" cannot be moved to "${rule.to}"`
    );
  }

  // Separation of duties: whoever last reviewed it may not also decide it.
  if (rule.action === "applications.decide") {
    const lastReview = [...doc.events]
      .reverse()
      .find((e) => e.action === "start_review" || e.action === "request_information");
    if (lastReview?.actor_user_id && lastReview.actor_user_id.toString() === actor.user_id) {
      throw new AppError(
        "forbidden",
        "the reviewer of an application cannot also decide it — ask another director"
      );
    }
  }

  const terminal = rule.to === "approved" || rule.to === "rejected";
  const updated = await OrphanageApplication.findOneAndUpdate(
    { _id: doc._id, version: doc.version },
    {
      $set: { status: rule.to, ...(terminal ? { decided_at: new Date() } : {}) },
      $inc: { version: 1 },
      $push: {
        events: event({
          action: body.decision,
          actor_user_id: new mongoose.Types.ObjectId(actor.user_id),
          from_status: doc.status,
          to_status: rule.to,
          note: body.note,
          visible_to_applicant: true,
        }),
      },
    },
    { new: true }
  ).lean();
  if (!updated) throw new AppError("version_conflict", "this application changed, reload and retry");
  return updated as OrphanageApplicationDoc;
}

export async function listApplications(
  actor: Actor,
  opts: { status?: ApplicationStatus; q?: string; limit?: number }
): Promise<{ items: OrphanageApplicationDoc[]; total: number }> {
  if (!can(actor, "applications.read")) {
    throw new AppError("forbidden", "you do not have permission to read applications");
  }
  const filter: mongoose.FilterQuery<OrphanageApplicationDoc> = {
    organization_id: actor.organization_id,
    // A draft belongs to the applicant until they submit it; staff never see
    // unsubmitted drafts.
    status: { $ne: "draft" },
  };
  if (opts.status) filter.status = opts.status;
  if (opts.q) {
    const rx = new RegExp(opts.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ reference: rx }, { "organisation.name": rx }];
  }
  const limit = Math.min(opts.limit ?? 50, 100);
  const [items, total] = await Promise.all([
    OrphanageApplication.find(filter).sort({ submitted_at: -1 }).limit(limit).lean(),
    OrphanageApplication.countDocuments(filter),
  ]);
  return { items: items as OrphanageApplicationDoc[], total };
}

export async function getApplicationForStaff(
  actor: Actor,
  application_id: string
): Promise<OrphanageApplicationDoc> {
  if (!can(actor, "applications.read")) {
    throw new AppError("forbidden", "you do not have permission to read applications");
  }
  const doc = await OrphanageApplication.findOne({
    _id: application_id,
    organization_id: actor.organization_id,
    status: { $ne: "draft" },
  }).lean();
  if (!doc) throw new AppError("not_found", "application not found");
  return doc as OrphanageApplicationDoc;
}

/* ───────────────────────── Public lineup ───────────────────────── */

const LINEUP_STATUSES: ApplicationStatus[] = [
  "awaiting_funding",
  "funding_allocated",
  "development_active",
];

/**
 * Allow-listed public projection. Everything a visitor can see is named here
 * explicitly, so a new private field cannot leak by being added to the model.
 * Children's details, financial records, documents, contact details and the
 * event log are all absent by construction.
 */
export function toPublicApplicant(doc: OrphanageApplicationDoc) {
  const org = doc.organisation as Record<string, unknown>;
  const plan = doc.plan as Record<string, unknown>;
  const children = doc.children as Record<string, unknown>;
  const agreement = doc.agreement as Record<string, unknown>;

  return {
    slug: doc.public_slug,
    name: typeof org.name === "string" ? org.name : "",
    country: typeof org.country === "string" ? org.country : "",
    region: typeof org.region === "string" ? org.region : undefined,
    background: typeof plan.opportunity === "string" ? plan.opportunity.slice(0, 400) : "",
    project_title: typeof plan.title === "string" ? plan.title : "",
    project_category: typeof plan.category === "string" ? plan.category : "",
    children_supported:
      typeof children.children_supported === "number" ? children.children_supported : undefined,
    funding_requested_cents:
      typeof agreement.requested_cents === "number" ? agreement.requested_cents : undefined,
    status: doc.status,
    identity_verified: doc.identity_verified,
    org_verified: doc.org_verified,
    queue_position: doc.queue_position ?? undefined,
    applied_at: doc.submitted_at ? doc.submitted_at.toISOString().slice(0, 10) : undefined,
  };
}

export async function listPublicLineup(
  organization_id: mongoose.Types.ObjectId,
  opts: { country?: string; category?: string; status?: string; limit?: number }
) {
  const filter: mongoose.FilterQuery<OrphanageApplicationDoc> = {
    organization_id,
    // All three conditions are required, not just the status: consent and a
    // publish decision (which is what sets the slug) must both be present.
    public_listing: true,
    public_slug: { $type: "string" },
    status: opts.status
      ? (opts.status as ApplicationStatus)
      : { $in: LINEUP_STATUSES },
  };
  if (opts.country) filter["organisation.country"] = opts.country;
  if (opts.category) filter["plan.category"] = opts.category;

  const items = await OrphanageApplication.find(filter)
    .sort({ queue_position: 1, submitted_at: 1 })
    .limit(Math.min(opts.limit ?? 30, 60))
    .lean();
  return (items as OrphanageApplicationDoc[]).map(toPublicApplicant);
}

export async function getPublicApplicant(
  organization_id: mongoose.Types.ObjectId,
  slug: string
) {
  const doc = await OrphanageApplication.findOne({
    organization_id,
    public_slug: slug,
    public_listing: true,
    status: { $in: LINEUP_STATUSES },
  }).lean();
  if (!doc) throw new AppError("not_found", "this profile is not published");
  return toPublicApplicant(doc as OrphanageApplicationDoc);
}

/** Countries that currently have a published applicant, for the lineup filter. */
export async function lineupFilters(organization_id: mongoose.Types.ObjectId) {
  const countries = await OrphanageApplication.distinct("organisation.country", {
    organization_id,
    public_listing: true,
    public_slug: { $type: "string" },
    status: { $in: LINEUP_STATUSES },
  });
  return { countries: countries.filter((c): c is string => typeof c === "string").sort() };
}

/* ───────────────────────── Verification ───────────────────────── */

export async function listVerifications(
  actor: Actor,
  opts: { result?: string; q?: string; limit?: number }
) {
  if (!can(actor, "verifications.read")) {
    throw new AppError("forbidden", "you do not have permission to read verification records");
  }
  const filter: mongoose.FilterQuery<{ organization_id: mongoose.Types.ObjectId }> = {
    organization_id: actor.organization_id,
  };
  if (opts.result) (filter as Record<string, unknown>).result = opts.result;
  if (opts.q) {
    const rx = new RegExp(opts.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    (filter as Record<string, unknown>).$or = [{ person_name: rx }, { inquiry_id: rx }];
  }
  const items = await VerificationRecord.find(filter)
    .sort({ updated_at: -1 })
    .limit(Math.min(opts.limit ?? 50, 100))
    .lean();
  return items;
}

/**
 * Applies a Persona result to its application. Called only by the verified
 * webhook handler. Idempotent and monotonic: a replayed or out-of-order event
 * cannot regress a verified record, and only a "verified" result from Persona
 * sets `identity_verified`.
 */
export async function applyVerificationResult(input: {
  inquiry_id: string;
  result: "pending" | "processing" | "verified" | "failed" | "expired";
  provider_status: string | null;
  provider_reason: string | null;
  event_at: Date;
}): Promise<{ applied: boolean }> {
  const record = await VerificationRecord.findOne({ inquiry_id: input.inquiry_id }).lean();
  if (!record) {
    // An inquiry we never created. Ignore rather than inventing a record.
    return { applied: false };
  }
  if (record.last_event_at && record.last_event_at >= input.event_at) {
    return { applied: false };
  }

  const completed = input.result === "verified" || input.result === "failed";
  await VerificationRecord.updateOne(
    { _id: record._id },
    {
      $set: {
        result: input.result,
        provider_status: input.provider_status,
        provider_reason: input.provider_reason,
        last_event_at: input.event_at,
        ...(completed ? { completed_at: input.event_at } : {}),
      },
    }
  );

  if (input.result === "verified") {
    await OrphanageApplication.updateOne(
      { _id: record.application_id, identity_verified: false },
      {
        $set: { identity_verified: true, identity_verified_at: input.event_at },
        $inc: { version: 1 },
        $push: {
          events: event({
            action: "identity_verified",
            to_status: null,
            note: "Persona confirmed the authorised representative's identity.",
            visible_to_applicant: true,
          }),
        },
      }
    );
  }
  return { applied: true };
}
