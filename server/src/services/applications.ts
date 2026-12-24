import crypto from "node:crypto";
import mongoose from "mongoose";
import { IdSequence, OrphanageApplication, Partner, PartnerAchievement } from "@/models/index.js";
import type {
  OrphanageApplicationDoc,
  ApplicationEvent,
} from "@/models/OrphanageApplication.js";
import {
  submittableApplication,
  type ApplicationDraftBody,
  type ApplicationStatus,
} from "@shared/schemas/applications.js";
import { AppError } from "@/util/errors.js";
import { can, type Actor } from "@/policy/index.js";
import { enqueue } from "./outbox.js";
import { identityNameLocked } from "./verifications.js";

// =============================================================================
// Programme application service.
//
// Rules this module is responsible for, none of which may be enforced only in
// the UI:
//   1. An application cannot be submitted until every required field is
//      present AND a reviewer has verified the representative's identity.
//   2. Nothing reaches the public lineup without explicit applicant consent
//      AND a publish decision, and the public projection is allow-listed.
//
// Staff checks, decisions and publishing live in applicationReview.ts.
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

const CHECKED_DETAILS = [
  "name", "country", "region", "address", "registration_number", "email", "phone",
];

/** Statuses from which an applicant may still edit their own draft. */
export const APPLICANT_EDITABLE: ApplicationStatus[] = ["draft", "additional_info_required"];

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
 * Enough for a reviewer to match a record to the document in the identity check,
 * without the record becoming an identity document in its own right.
 */
function maskIdNumber(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  return `••••${trimmed.slice(-4)}`;
}

export function applicationEvent(e: Partial<ApplicationEvent> & { action: string }): ApplicationEvent {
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
    events: [applicationEvent({ action: "created", to_status: "draft" })],
  });

  // The token is returned exactly once. Only its hash is stored, so a lost
  // token cannot be recovered. The contact email can ask for a link instead
  // (see accessLinks.ts).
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
  const hash = hashAccessToken(token);
  const doc = await OrphanageApplication.findOne({
    organization_id,
    $or: [{ access_token_hash: hash }, { device_token_hashes: hash }],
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

  const nextName = body.representative?.full_name;
  if (
    nextName !== undefined &&
    nextName !== (existing.representative as Record<string, unknown>).full_name &&
    (await identityNameLocked(existing))
  ) {
    throw new AppError(
      "conflict",
      "the representative's name cannot be changed after their identity check was submitted",
      { fields: { "representative.full_name": "locked" } }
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

    // Staff checked these exact details, so changing one undoes the checks.
    const before = existing.organisation as Record<string, unknown>;
    if (section === "organisation" && CHECKED_DETAILS.some((k) => (before[k] ?? "") !== (merged[k] ?? ""))) {
      $set.org_checks = {};
      $set.org_verified = false;
      $set.org_verified_at = null;
    }
  }
  if (Object.keys($set).length === 0) return existing;

  // A corrected address is where our emails and access links go from now on.
  const email = body.representative?.email;
  if (email && email !== existing.contact_email) {
    $set.contact_email = email;
    $set.link_token_hash = null;
    $set.link_expires_at = null;
  }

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
  if (!doc.documents.some((d) => d.kind === "registration")) {
    fields["documents.registration"] = "required";
  }
  return { fields, identity_outstanding: !doc.identity_verified };
}

export async function submitApplication(
  organization_id: mongoose.Types.ObjectId,
  token: string,
  message?: string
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

  const again = existing.status === "additional_info_required";
  const session = await mongoose.startSession();
  try {
    let out!: OrphanageApplicationDoc;
    await session.withTransaction(async () => {
      const updated = await OrphanageApplication.findOneAndUpdate(
        { _id: existing._id, version: existing.version },
        {
          $set: { status: "submitted", submitted_at: existing.submitted_at ?? new Date() },
          $inc: { version: 1 },
          $push: {
            events: applicationEvent({
              action: again ? "resubmitted" : "submitted",
              from_status: existing.status,
              to_status: "submitted",
              visible_to_applicant: true,
              note: message || null,
            }),
          },
        },
        { new: true, session }
      ).lean<OrphanageApplicationDoc | null>();
      if (!updated) {
        throw new AppError("version_conflict", "this application changed, reload and retry");
      }
      out = updated;
      await enqueue(
        {
          organization_id,
          topic: "mail.application_update",
          payload: { to: updated.contact_email, reference: updated.reference, update: "submitted" },
        },
        session
      );
      await enqueue(
        {
          organization_id,
          topic: "notify.application_submitted",
          payload: { application_id: updated._id.toString(), reference: updated.reference },
        },
        session
      );
    });
    return out;
  } finally {
    await session.endSession();
  }
}

/** The applicant can give or withdraw permission to be listed at any time. */
export async function setPublicConsent(
  existing: OrphanageApplicationDoc,
  consent: boolean
): Promise<OrphanageApplicationDoc> {
  const { organization_id } = existing;
  const listed = existing.public_listing;
  const session = await mongoose.startSession();
  try {
    let out!: OrphanageApplicationDoc;
    await session.withTransaction(async () => {
      const updated = await OrphanageApplication.findOneAndUpdate(
        { _id: existing._id, version: existing.version },
        {
          $set: {
            "agreement.consents_to_public_listing": consent,
            ...(consent ? {} : { public_listing: false, queue_position: null }),
          },
          $inc: { version: 1 },
          $push: {
            events: applicationEvent({
              action: consent ? "listing_allowed" : "listing_withdrawn",
              visible_to_applicant: true,
            }),
          },
        },
        { new: true, session }
      ).lean<OrphanageApplicationDoc | null>();
      if (!updated) {
        throw new AppError("version_conflict", "this application changed, reload and retry");
      }
      out = updated;
      if (listed && !consent) await renumberLineup(organization_id, session);
    });
    return out;
  } finally {
    await session.endSession();
  }
}

/* ───────────────────────── Admin-facing ───────────────────────── */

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

export const LINEUP_STATUSES: ApplicationStatus[] = [
  "awaiting_funding",
  "funding_allocated",
  "development_active",
];

/** Every condition is required, so losing any one of them hides the home. */
export const publicFilter = (
  organization_id: mongoose.Types.ObjectId
): mongoose.FilterQuery<OrphanageApplicationDoc> => ({
  organization_id,
  public_listing: true,
  public_slug: { $type: "string" },
  identity_verified: true,
  org_verified: true,
  "agreement.consents_to_public_listing": true,
  status: { $in: LINEUP_STATUSES },
});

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
    ...publicFilter(organization_id),
    ...(opts.status ? { status: opts.status as ApplicationStatus } : {}),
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
    ...publicFilter(organization_id),
    public_slug: slug,
  }).lean();
  if (!doc) throw new AppError("not_found", "this profile is not published");
  const partner = await Partner.findOne({ application_id: doc._id, organization_id }).select("_id").lean();
  const achievements = partner
    ? await PartnerAchievement.find({ partner_id: partner._id, status: "published" })
        .sort({ happened_on: -1 })
        .limit(20)
        .lean()
    : [];
  return {
    ...toPublicApplicant(doc as OrphanageApplicationDoc),
    achievements: achievements.map(({ title, story, happened_on }) => ({ title, story, happened_on })),
  };
}

/** Countries that currently have a published applicant, for the lineup filter. */
export async function lineupFilters(organization_id: mongoose.Types.ObjectId) {
  const countries = await OrphanageApplication.distinct("organisation.country", publicFilter(organization_id));
  return { countries: countries.filter((c): c is string => typeof c === "string").sort() };
}

/* ───────────────────────── Lineup order ───────────────────────── */

/** Keeps public positions a clean 1..n, optionally placing one home. */
export async function renumberLineup(
  organization_id: mongoose.Types.ObjectId,
  session: mongoose.ClientSession,
  place?: { id: mongoose.Types.ObjectId; position?: number }
): Promise<void> {
  const rows = await OrphanageApplication.find({
    organization_id,
    public_listing: true,
    status: { $in: LINEUP_STATUSES },
  })
    .sort({ queue_position: 1, submitted_at: 1 })
    .select("_id")
    .session(session)
    .lean();
  const ids = rows.map((r) => r._id).filter((id) => !place || !id.equals(place.id));
  if (place) ids.splice((place.position ?? ids.length + 1) - 1, 0, place.id);
  if (ids.length === 0) return;
  await OrphanageApplication.bulkWrite(
    ids.map((_id, i) => ({
      updateOne: { filter: { _id }, update: { $set: { queue_position: i + 1 } } },
    })),
    { session }
  );
}
