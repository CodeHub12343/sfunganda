import mongoose from "mongoose";
import { OrphanageApplication, Partner, User, VerificationRecord } from "@/models/index.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import {
  ORG_CHECKS,
  type ApplicationDecisionBody,
  type ApplicationStatus,
  type OrgCheckBody,
  type OrgCheckKey,
} from "@shared/schemas/applications.js";
import { can, type Action, type Actor } from "@/policy/index.js";
import { AppError } from "@/util/errors.js";
import {
  LINEUP_STATUSES,
  applicationEvent,
  getApplicationForStaff,
  renumberLineup,
  toPublicApplicant,
} from "./applications.js";
import { writeAudit } from "./audit.js";
import { enqueue } from "./outbox.js";
import type { RequestCtx } from "./users.js";

// =============================================================================
// Staff side of an application: organisation checks, decisions, publishing.
//
// Rules enforced here and not in any screen:
//   1. An application is approved only when the representative's identity AND
//      the organisation are verified.
//   2. The organisation is verified only when every check has passed and a
//      founder or director confirms it.
//   3. The person who reviewed an application cannot also decide it.
//   4. Publishing needs consent, both verifications and a lineup status. Losing
//      any verification, or consent, takes the home off the lineup.
// =============================================================================

export type Staff = { actor: Actor; primary_role: string | null; ctx: RequestCtx };

const oid = (id: string) => new mongoose.Types.ObjectId(id);

function assertCan(actor: Actor, action: Action): void {
  if (!can(actor, action)) throw new AppError("forbidden", "you do not have permission to do this");
}

async function load(staff: Staff, id: string, version?: number): Promise<OrphanageApplicationDoc> {
  if (!mongoose.isValidObjectId(id)) throw new AppError("not_found", "application not found");
  const doc = await getApplicationForStaff(staff.actor, id);
  if (version !== undefined && doc.version !== version) {
    throw new AppError("version_conflict", "this application changed, reload and try again");
  }
  return doc;
}

type Change = {
  action: string;
  set?: Record<string, unknown>;
  note?: string | null;
  to_status?: ApplicationStatus;
  visible?: boolean;
  mail?: string;
  after?: Record<string, unknown>;
  also?: (session: mongoose.ClientSession) => Promise<void>;
};

/** One change, its history entry, its audit row and its email, or none of them. */
async function commit(staff: Staff, doc: OrphanageApplicationDoc, c: Change): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const updated = await OrphanageApplication.findOneAndUpdate(
        { _id: doc._id, version: doc.version },
        {
          ...(c.set ? { $set: c.set } : {}),
          $inc: { version: 1 },
          $push: {
            events: applicationEvent({
              action: c.action,
              actor_user_id: oid(staff.actor.user_id),
              from_status: c.to_status ? doc.status : null,
              to_status: c.to_status ?? null,
              note: c.note ?? null,
              visible_to_applicant: c.visible ?? false,
            }),
          },
        },
        { new: true, session }
      ).lean<OrphanageApplicationDoc | null>();
      if (!updated) {
        throw new AppError("version_conflict", "this application changed, reload and try again");
      }
      await c.also?.(session);
      await writeAudit(
        {
          organization_id: doc.organization_id,
          actor_id: oid(staff.actor.user_id),
          actor_role: staff.primary_role,
          action: `application.${c.action}`,
          entity_type: "orphanage_application",
          entity_id: doc._id,
          before: { status: doc.status },
          after: { status: updated.status, ...c.after },
          ...staff.ctx,
        },
        session
      );
      if (c.mail) {
        await enqueue(
          {
            organization_id: doc.organization_id,
            topic: "mail.application_update",
            payload: {
              to: doc.contact_email,
              reference: doc.reference,
              update: c.mail,
              message: c.visible ? (c.note ?? null) : null,
              slug: updated.public_slug,
            },
          },
          session
        );
      }
    });
  } finally {
    await session.endSession();
  }
}

/* ───────────────────────── Publishing ───────────────────────── */

const OFF_LINEUP = { public_listing: false, queue_position: null };

async function slugFor(doc: OrphanageApplicationDoc): Promise<string> {
  // Kept after unpublishing, so shared links work again if it is republished.
  if (doc.public_slug) return doc.public_slug;
  const base = String((doc.organisation as Record<string, unknown>).name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-|-$/g, "");
  const reference = doc.reference.toLowerCase();
  if (!base) return reference;
  const taken = await OrphanageApplication.exists({
    organization_id: doc.organization_id,
    public_slug: base,
  });
  return taken ? `${base}-${reference}` : base;
}

/** What still stands between this application and the public lineup. */
export function publishBlockers(doc: OrphanageApplicationDoc): string[] {
  const out: string[] = [];
  if ((doc.agreement as Record<string, unknown>).consents_to_public_listing !== true) {
    out.push("The applicant has not agreed to be shown publicly.");
  }
  if (!doc.identity_verified) out.push("The representative's identity is not verified.");
  if (!doc.org_verified) out.push("The organisation is not verified.");
  if (!LINEUP_STATUSES.includes(doc.status)) {
    out.push("The application must be approved and moved to awaiting funding.");
  }
  return out;
}

export async function publishApplication(
  staff: Staff,
  id: string,
  body: { version: number; position?: number }
): Promise<void> {
  assertCan(staff.actor, "applications.publish");
  const doc = await load(staff, id, body.version);
  const blockers = publishBlockers(doc);
  if (blockers.length > 0) throw new AppError("conflict", blockers.join(" "));
  const first = !doc.public_listing;
  await commit(staff, doc, {
    action: first ? "published" : "lineup_moved",
    set: { public_listing: true, public_slug: await slugFor(doc) },
    note: first ? "Your home is now shown in the public lineup." : null,
    visible: first,
    mail: first ? "published" : undefined,
    after: { public_listing: true, position: body.position ?? null },
    also: (session) =>
      renumberLineup(doc.organization_id, session, { id: doc._id, position: body.position }),
  });
}

export async function unpublishApplication(
  staff: Staff,
  id: string,
  body: { version: number }
): Promise<void> {
  assertCan(staff.actor, "applications.publish");
  const doc = await load(staff, id, body.version);
  if (!doc.public_listing) throw new AppError("conflict", "this application is not published");
  await commit(staff, doc, {
    action: "unpublished",
    set: OFF_LINEUP,
    note: "Your home is no longer shown in the public lineup.",
    visible: true,
    after: { public_listing: false },
    also: (session) => renumberLineup(doc.organization_id, session),
  });
}

/* ───────────────────────── Organisation checks ───────────────────────── */

const allPassed = (doc: OrphanageApplicationDoc) =>
  ORG_CHECKS.every((k) => doc.org_checks?.[k]?.passed === true);

/** Removing trust in the organisation also removes it from public view. */
function withdrawTrust(doc: OrphanageApplicationDoc): Pick<Change, "set" | "also"> {
  return {
    set: {
      org_verified: false,
      org_verified_at: null,
      ...(doc.public_listing ? OFF_LINEUP : {}),
    },
    also: doc.public_listing
      ? (session) => renumberLineup(doc.organization_id, session)
      : undefined,
  };
}

export async function recordOrgCheck(
  staff: Staff,
  id: string,
  key: OrgCheckKey,
  body: OrgCheckBody
): Promise<void> {
  assertCan(staff.actor, "applications.review");
  const doc = await load(staff, id, body.version);
  if (["rejected", "withdrawn"].includes(doc.status)) {
    throw new AppError("conflict", "this application is closed");
  }
  if (doc.org_verified && !body.passed) {
    // Undoing a confirmed verification is a decision, not a review step.
    assertCan(staff.actor, "applications.decide");
  }
  const trust = body.passed ? {} : withdrawTrust(doc);
  await commit(staff, doc, {
    action: body.passed ? "org_check_passed" : "org_check_failed",
    ...trust,
    set: {
      ...("set" in trust ? trust.set : {}),
      [`org_checks.${key}`]: {
        passed: body.passed,
        note: body.note || null,
        by: oid(staff.actor.user_id),
        at: new Date(),
      },
    },
    note: `${key.replace(/_/g, " ")}${body.note ? `: ${body.note}` : ""}`,
    after: { check: key, passed: body.passed },
  });
}

export async function setOrgVerified(
  staff: Staff,
  id: string,
  body: { version: number; verified: boolean }
): Promise<void> {
  assertCan(staff.actor, "applications.decide");
  const doc = await load(staff, id, body.version);
  if (doc.org_verified === body.verified) {
    throw new AppError("conflict", body.verified ? "already verified" : "not verified");
  }
  if (!body.verified) {
    await commit(staff, doc, { action: "org_unverified", ...withdrawTrust(doc) });
    return;
  }
  if (["rejected", "withdrawn"].includes(doc.status)) {
    throw new AppError("conflict", "this application is closed");
  }
  if (!allPassed(doc)) {
    throw new AppError("conflict", "every organisation check must pass first");
  }
  await commit(staff, doc, {
    action: "org_verified",
    set: { org_verified: true, org_verified_at: new Date() },
    note: "Your organisation has been verified.",
    visible: true,
  });
}

/* ───────────────────────── Decisions ───────────────────────── */

const DECISION_RULES: Record<
  ApplicationDecisionBody["decision"],
  {
    from: ApplicationStatus[];
    to: ApplicationStatus;
    action: "applications.review" | "applications.decide";
    mail?: string;
  }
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
    mail: "information",
  },
  approve: { from: ["under_review"], to: "approved", action: "applications.decide", mail: "approved" },
  reject: {
    from: ["submitted", "under_review", "additional_info_required"],
    to: "rejected",
    action: "applications.decide",
    mail: "rejected",
  },
  mark_awaiting_funding: {
    from: ["approved"],
    to: "awaiting_funding",
    action: "applications.decide",
    mail: "awaiting_funding",
  },
};

/** Separation of duties: whoever last reviewed it may not also decide it. */
function reviewedBy(doc: OrphanageApplicationDoc, actor: Actor): boolean {
  const last = [...doc.events]
    .reverse()
    .find((e) => e.action === "start_review" || e.action === "request_information");
  return last?.actor_user_id?.toString() === actor.user_id;
}

/** Why this person cannot take this decision now; null when they can. */
function decisionBlocker(
  doc: OrphanageApplicationDoc,
  actor: Actor,
  decision: ApplicationDecisionBody["decision"]
): string | null {
  const rule = DECISION_RULES[decision];
  if (!can(actor, rule.action)) return "Only a founder or director can do this.";
  if (rule.action === "applications.decide" && reviewedBy(doc, actor)) {
    return "You reviewed this application, so another founder or director must decide it.";
  }
  if (decision === "approve") {
    if (!doc.identity_verified) return "The representative's identity is not verified yet.";
    if (!doc.org_verified) return "The organisation is not verified yet.";
  }
  return null;
}

export async function decideApplication(
  staff: Staff,
  application_id: string,
  body: ApplicationDecisionBody
): Promise<void> {
  const rule = DECISION_RULES[body.decision];
  assertCan(staff.actor, rule.action);
  const doc = await load(staff, application_id, body.version);
  if (!rule.from.includes(doc.status)) {
    throw new AppError(
      "conflict",
      `an application that is "${doc.status.replace(/_/g, " ")}" cannot be moved to "${rule.to.replace(/_/g, " ")}"`
    );
  }
  const blocker = decisionBlocker(doc, staff.actor, body.decision);
  if (blocker) {
    throw new AppError(reviewedBy(doc, staff.actor) ? "forbidden" : "conflict", blocker);
  }
  const terminal = rule.to === "approved" || rule.to === "rejected";
  await commit(staff, doc, {
    action: body.decision,
    set: { status: rule.to, ...(terminal ? { decided_at: new Date() } : {}) },
    to_status: rule.to,
    note: body.note,
    visible: true,
    mail: rule.mail,
  });
}

export async function addStaffNote(staff: Staff, id: string, note: string): Promise<void> {
  assertCan(staff.actor, "applications.review");
  await commit(staff, await load(staff, id), { action: "staff_note", note });
}

/* ───────────────────────── Detail view ───────────────────────── */

export async function applicationDetail(actor: Actor, id: string) {
  if (!mongoose.isValidObjectId(id)) throw new AppError("not_found", "application not found");
  const doc = await getApplicationForStaff(actor, id);
  const checks = Object.entries(doc.org_checks ?? {});
  const [people, identity, partner] = await Promise.all([
    User.find({
      _id: {
        $in: [
          ...doc.events.flatMap((e) => (e.actor_user_id ? [e.actor_user_id] : [])),
          ...checks.map(([, c]) => c.by),
        ],
      },
    })
      .select("display_name")
      .lean(),
    VerificationRecord.findOne({ application_id: doc._id })
      .sort({ attempt: -1 })
      .select("result")
      .lean(),
    Partner.findOne({ application_id: doc._id }).select("_id").lean(),
  ]);
  const nameOf = (uid: mongoose.Types.ObjectId | null) =>
    people.find((p) => p._id.toString() === uid?.toString())?.display_name ?? null;

  return {
    id: doc._id.toString(),
    reference: doc.reference,
    status: doc.status,
    version: doc.version,
    submitted_at: doc.submitted_at,
    contact_email: doc.contact_email,
    organisation: doc.organisation ?? {},
    representative: doc.representative ?? {},
    children: doc.children ?? {},
    finance: doc.finance ?? {},
    facilities: doc.facilities ?? {},
    plan: doc.plan ?? {},
    agreement: doc.agreement ?? {},
    // Storage locations and encryption details stay on the server.
    documents: doc.documents.map((d) => ({
      id: d.id,
      kind: d.kind,
      filename: d.filename,
      mime: d.mime,
      byte_size: d.byte_size,
      uploaded_at: d.uploaded_at,
    })),
    events: doc.events.map((e) => ({
      at: e.at,
      action: e.action,
      by: e.actor_user_id ? (nameOf(e.actor_user_id) ?? "Staff") : null,
      to_status: e.to_status,
      note: e.note,
      visible_to_applicant: e.visible_to_applicant,
    })),
    identity_verified: doc.identity_verified,
    identity_check: identity
      ? {
          result: identity.result,
          id: can(actor, "verifications.read") ? identity._id.toString() : null,
        }
      : null,
    org_verified: doc.org_verified,
    org_verified_at: doc.org_verified_at,
    org_checks: Object.fromEntries(
      checks.map(([k, c]) => [k, { passed: c.passed, note: c.note, at: c.at, by: nameOf(c.by) }])
    ),
    public_listing: doc.public_listing,
    public_slug: doc.public_slug,
    queue_position: doc.queue_position,
    publish_blockers: publishBlockers(doc),
    public_preview: toPublicApplicant(doc),
    partner_id: partner?._id.toString() ?? null,
    can: {
      review: can(actor, "applications.review"),
      decide: can(actor, "applications.decide"),
      publish: can(actor, "applications.publish"),
      set_up_partner: can(actor, "partners.manage"),
    },
    decisions: Object.entries(DECISION_RULES)
      .filter(([, r]) => r.from.includes(doc.status))
      .map(([k]) => ({
        decision: k,
        blocked: decisionBlocker(doc, actor, k as ApplicationDecisionBody["decision"]),
      })),
  };
}
