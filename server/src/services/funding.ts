import { createHash } from "node:crypto";
import mongoose from "mongoose";
import {
  FinancialTransaction,
  Fund,
  FundingAgreement,
  FundingMovement,
  IdSequence,
  LedgerEntry,
  OrphanageApplication,
  Partner,
  PartnerMilestone,
  PayForwardRulesModel,
  type FinancialTransactionDoc,
  type FundingAgreementDoc,
  type FundingMovementDoc,
  type PartnerDoc,
} from "@/models/index.js";
import type { FundDoc } from "@/models/Fund.js";
import type { ApplicationStatus } from "@shared/schemas/applications.js";
import { installments, type AgreementBody } from "@shared/schemas/funding.js";
import { env } from "@/config/env.js";
import { can, type Action, type Actor } from "@/policy/index.js";
import { AppError } from "@/util/errors.js";
import { applicationEvent } from "./applications.js";
import { writeAudit } from "./audit.js";
import {
  allocatePublicId,
  assertRestrictedFundRules,
  requiresDualApproval,
} from "./finance.js";
import { PARTNER_LOAN_PREFIX, assertFundingOpen, fundingOpen } from "./fundingGate.js";
import { postToLedger, reversalLines } from "./ledger.js";
import { homeForStaff, homeOf, tellHome, tellStaff, type Person } from "./partners.js";
import { assertPeriodWritable } from "./periods.js";

// =============================================================================
// Funding partner homes.
//
// Rules enforced here and not in any screen:
//   1. Nothing that binds a home or moves money works until the legal switch is
//      on. Reading, drafting, refusing and pausing always work.
//   2. An agreement is fixed once offered. Its hash is checked before each use.
//   3. The person who asked for a movement cannot approve it, and the person
//      who approved it cannot record it. Large amounts need two approvers.
//   4. What a home owes is read from the ledger, never stored. If it disagrees
//      with the recorded movements, money actions stop.
// =============================================================================

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;
const oid = (id: string): Id => {
  if (!mongoose.isValidObjectId(id)) throw new AppError("not_found", "not found");
  return new mongoose.Types.ObjectId(id);
};
const today = () => new Date().toISOString().slice(0, 10);
const same = (a: Id | null | undefined, b: string) => a?.toString() === b;
const accountOf = (a: { _id: Id }) => `${PARTNER_LOAN_PREFIX}${a._id.toString()}`;

export async function inTransaction<T>(run: (s: Session) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return (await session.withTransaction(() => run(session))) as T;
  } finally {
    await session.endSession();
  }
}

function hashOf(a: FundingAgreementDoc, home: { _id: Id }): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        a.reference,
        home._id.toString(),
        a.title,
        a.terms,
        a.currency,
        a.amount_cents,
        a.stages.map((s) => [s._id.toString(), s.title, s.amount_cents, s.milestone_id?.toString() ?? null]),
        a.schedule.map((s) => [s.due_on, s.amount_cents]),
      ])
    )
    .digest("hex");
}

async function audit(who: Person, home: PartnerDoc, action: string, id: Id, after: object, session?: Session) {
  await writeAudit(
    {
      organization_id: home.organization_id,
      actor_id: oid(who.actor.user_id),
      actor_role: who.primary_role,
      action: `funding.${action}`,
      entity_type: "funding_agreement",
      entity_id: id,
      after: { partner_id: home._id.toString(), ...after },
      ...who.ctx,
    },
    session
  );
}

/** What a home owes on one agreement, from the ledger. */
export async function ledgerBalance(a: { _id: Id; organization_id: Id }, session?: Session): Promise<number> {
  const rows = await LedgerEntry.aggregate<{ _id: "debit" | "credit"; total: number }>([
    { $match: { organization_id: a.organization_id, account: accountOf(a) } },
    { $group: { _id: "$side", total: { $sum: "$amount_cents" } } },
  ]).session(session ?? null);
  const side = (s: string) => rows.find((r) => r._id === s)?.total ?? 0;
  return side("debit") - side("credit");
}

const recorded = (ms: FundingMovementDoc[], kind: "release" | "repayment") =>
  ms.filter((m) => m.kind === kind && m.status === "recorded").reduce((n, m) => n + m.amount_cents, 0);

const pausedUntil = (a: FundingAgreementDoc): string | null =>
  a.pauses.filter((p) => p.status === "granted").at(-1)?.until ?? null;

/** Why a home should not be giving money away right now. */
export async function repaymentTrouble(home: PartnerDoc): Promise<"late" | "paused" | null> {
  const [agreements, movements] = await Promise.all([
    FundingAgreement.find({ partner_id: home._id, status: "active" }).lean<FundingAgreementDoc[]>(),
    FundingMovement.find({ partner_id: home._id, status: "recorded" }).lean<FundingMovementDoc[]>(),
  ]);
  for (const a of agreements) {
    const until = pausedUntil(a);
    if ((until && until > today()) || a.pauses.some((p) => p.status === "requested")) return "paused";
    const mine = movements.filter((m) => m.agreement_id.equals(a._id));
    const plan = installments(a.schedule, recorded(mine, "repayment"), await ledgerBalance(a), until);
    if (plan.some((p) => p.status === "late")) return "late";
  }
  return null;
}

/** Money given for the next home is never lent out. */
async function payForwardFunds(organization_id: Id): Promise<Id[]> {
  return PayForwardRulesModel.distinct("fund_id", { organization_id });
}

/* ───────────────────────── Views ───────────────────────── */

async function agreementView(
  a: FundingAgreementDoc,
  home: { _id: Id },
  movements: FundingMovementDoc[],
  staff: Actor | null
) {
  const mine = movements.filter((m) => m.agreement_id.equals(a._id));
  const balance = await ledgerBalance(a);
  const released = recorded(mine, "release");
  const repaid = recorded(mine, "repayment");
  const until = pausedUntil(a);
  const signed = (s: FundingAgreementDoc["partner_signature"]) => s && { full_name: s.full_name, at: s.at };
  const uid = staff?.user_id ?? "";
  return {
    id: a._id.toString(),
    reference: a.reference,
    status: a.status,
    title: a.title,
    terms: a.terms,
    currency: a.currency,
    amount_cents: a.amount_cents,
    hash: a.hash,
    intact: a.hash === null || a.hash === hashOf(a, home),
    stages: a.stages.map((s) => ({
      id: s._id.toString(),
      title: s.title,
      amount_cents: s.amount_cents,
      milestone_id: s.milestone_id?.toString() ?? null,
      state: mine.find((m) => m.live && m.stage_id?.equals(s._id))?.status ?? null,
    })),
    schedule: a.schedule.map((s) => ({ due_on: s.due_on, amount_cents: s.amount_cents })),
    plan: installments(a.schedule, repaid, balance, until),
    foundation_signature: signed(a.foundation_signature),
    partner_signature: signed(a.partner_signature),
    released_cents: released,
    repaid_cents: repaid,
    balance_cents: balance,
    reconciled: released - repaid === balance,
    paused_until: until && until > today() ? until : null,
    pauses: a.pauses.map((p) => ({
      id: p.id.toString(),
      reason: p.reason,
      requested_at: p.requested_at,
      status: p.status,
      until: p.until,
      note: p.note,
    })),
    closing_note: a.closing_note,
    ...(staff ? { fund_id: a.fund_id.toString(), version: a.version, mine: same(a.created_by, uid) } : {}),
    movements: mine.map((m) => ({
      id: m._id.toString(),
      kind: m.kind,
      status: m.status,
      stage_id: m.stage_id?.toString() ?? null,
      amount_cents: m.amount_cents,
      paid_on: m.paid_on,
      reference: m.reference,
      receipt: m.receipt,
      reason: m.reason,
      from_home: m.reported_by !== null,
      created_at: m.created_at,
      ...(staff
        ? {
            note: m.note,
            approvals: m.approvals.length,
            approvals_needed: requiresDualApproval(m.amount_cents) ? 2 : 1,
            i_requested: same(m.requested_by, uid),
            i_approved: m.approvals.some((x) => same(x.by, uid)),
            i_recorded: same(m.recorded_by, uid),
          }
        : {}),
    })),
  };
}

async function fundingOf(home: PartnerDoc, staff: Actor | null) {
  const [agreements, movements] = await Promise.all([
    FundingAgreement.find({ partner_id: home._id, ...(staff ? {} : { foundation_signature: { $ne: null } }) })
      .sort({ created_at: -1 })
      .lean<FundingAgreementDoc[]>(),
    FundingMovement.find({ partner_id: home._id }).sort({ created_at: -1 }).lean<FundingMovementDoc[]>(),
  ]);
  return {
    open: fundingOpen(),
    agreements: await Promise.all(agreements.map((a) => agreementView(a, home, movements, staff))),
  };
}

export const partnerFunding = async (actor: Actor) => fundingOf(await homeOf(actor), null);

const FUNDS = { active: true, kind: { $in: ["general", "restricted"] } };

export async function staffFunding(actor: Actor, home_id: string) {
  const home = await homeForStaff(actor, home_id, "funding.read");
  const [data, milestones, funds] = await Promise.all([
    fundingOf(home, actor),
    PartnerMilestone.find({ partner_id: home._id }).select("title status").sort({ due_on: 1 }).lean(),
    Fund.find({
      _id: { $nin: await payForwardFunds(home.organization_id) },
      organization_id: home.organization_id,
      base_currency: env.BASE_CURRENCY,
      ...FUNDS,
    })
      .select("code name balance_cents restriction")
      .lean<FundDoc[]>(),
  ]);
  return {
    ...data,
    home: { id: home._id.toString(), name: home.name, status: home.status },
    currency: env.BASE_CURRENCY,
    milestones: milestones.map((m) => ({ id: m._id.toString(), title: m.title, done: m.status === "done" })),
    funds: funds.map((f) => ({
      id: f._id.toString(),
      name: f.name,
      balance_cents: f.balance_cents,
      purpose: f.restriction?.purpose ?? null,
    })),
    can: { prepare: can(actor, "funding.prepare"), approve: can(actor, "funding.approve") },
  };
}

export async function fundingList(actor: Actor) {
  if (!can(actor, "funding.read")) throw new AppError("forbidden", "you do not have permission to do this");
  const org = { organization_id: oid(actor.organization_id) };
  const [agreements, movements, homes] = await Promise.all([
    FundingAgreement.find(org).sort({ created_at: -1 }).limit(500).lean<FundingAgreementDoc[]>(),
    FundingMovement.find(org).lean<FundingMovementDoc[]>(),
    Partner.find(org).select("name").lean(),
  ]);
  const items = await Promise.all(
    agreements.map(async (a) => {
      const v = await agreementView(a, { _id: a.partner_id }, movements, actor);
      const late = v.plan.filter((p) => p.status === "late");
      return {
        id: v.id,
        partner_id: a.partner_id.toString(),
        home: homes.find((h) => h._id.equals(a.partner_id))?.name ?? "",
        reference: v.reference,
        title: v.title,
        status: v.status,
        amount_cents: v.amount_cents,
        released_cents: v.released_cents,
        repaid_cents: v.repaid_cents,
        balance_cents: v.balance_cents,
        ok: v.intact && v.reconciled,
        late_cents: late.reduce((n, p) => n + p.left_cents, 0),
        next: v.plan.find((p) => p.status === "upcoming") ?? null,
        pause_waiting: v.pauses.some((p) => p.status === "requested"),
        paused_until: v.paused_until,
        reported: v.movements.filter((m) => m.status === "reported").length,
        to_approve: v.movements.filter((m) => m.status === "requested").length,
        to_record: v.movements.filter((m) => m.status === "approved").length,
      };
    })
  );
  return { open: fundingOpen(), currency: env.BASE_CURRENCY, items };
}

/* ───────────────────────── Loading ───────────────────────── */

async function staffAgreement(who: Person, home_id: string, id: string, action: Action) {
  const home = await homeForStaff(who.actor, home_id, action);
  return { home, a: await agreementIn(home, id) };
}
async function agreementIn(home: PartnerDoc, id: string): Promise<FundingAgreementDoc> {
  const a = await FundingAgreement.findOne({ _id: oid(id), partner_id: home._id }).lean<FundingAgreementDoc | null>();
  if (!a) throw new AppError("not_found", "agreement not found");
  return a;
}
async function movementIn(a: FundingAgreementDoc, id: string): Promise<FundingMovementDoc> {
  const m = await FundingMovement.findOne({ _id: oid(id), agreement_id: a._id }).lean<FundingMovementDoc | null>();
  if (!m) throw new AppError("not_found", "payment not found");
  return m;
}
const changed = () => new AppError("version_conflict", "this changed since you opened it, reload and try again");

function assertUsable(a: FundingAgreementDoc, home: PartnerDoc): void {
  if (a.status !== "active") throw new AppError("conflict", "this agreement is not active");
  if (a.hash !== hashOf(a, home)) {
    throw new AppError("conflict", "the signed agreement does not match its record, stop and investigate");
  }
}

/* ───────────────────────── Agreements ───────────────────────── */

async function checkReferences(home: PartnerDoc, body: AgreementBody): Promise<void> {
  const wanted = [...new Set(body.stages.flatMap((s) => s.milestone_id ?? []))];
  const [fund, found] = await Promise.all([
    Fund.exists({
      _id: body.fund_id,
      organization_id: home.organization_id,
      base_currency: env.BASE_CURRENCY,
      ...FUNDS,
    }),
    PartnerMilestone.countDocuments({ _id: { $in: wanted }, partner_id: home._id }),
  ]);
  const kept = await payForwardFunds(home.organization_id);
  if (!fund || kept.some((id) => same(id, body.fund_id))) {
    throw new AppError("bad_request", "choose a fund that can be used for this");
  }
  if (found !== wanted.length) throw new AppError("bad_request", "a milestone does not belong to this home");
}

export async function createAgreement(who: Person, home_id: string, body: AgreementBody): Promise<void> {
  const home = await homeForStaff(who.actor, home_id, "funding.prepare");
  await checkReferences(home, body);
  await inTransaction(async (session) => {
    const year = new Date().getUTCFullYear();
    const key = { organization_id: home.organization_id, kind: "funding_agreement", year };
    const seq = await IdSequence.findOneAndUpdate(
      key,
      { $inc: { next_value: 1 }, $setOnInsert: key },
      { upsert: true, new: true, session }
    );
    const [a] = await FundingAgreement.create(
      [
        {
          ...body,
          organization_id: home.organization_id,
          partner_id: home._id,
          reference: `FA-${year}-${String(seq.next_value).padStart(4, "0")}`,
          currency: env.BASE_CURRENCY,
          created_by: oid(who.actor.user_id),
        },
      ],
      { session }
    );
    await audit(who, home, "agreement_drafted", a!._id, { reference: a!.reference, amount_cents: body.amount_cents }, session);
  });
}

export async function editAgreement(
  who: Person,
  home_id: string,
  id: string,
  version: number,
  body: AgreementBody
): Promise<void> {
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  await checkReferences(home, body);
  // Whoever edits becomes the author, so they cannot also sign it.
  const done = await FundingAgreement.updateOne(
    { _id: a._id, status: "draft", version },
    { $set: { ...body, created_by: oid(who.actor.user_id) }, $inc: { version: 1 } }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, home, "agreement_edited", a._id, { amount_cents: body.amount_cents });
}

/** Otherwise the home could be late the day the money arrives. */
function assertDatesAhead(a: FundingAgreementDoc): void {
  if (a.schedule[0]!.due_on <= today()) {
    throw new AppError("conflict", "the first repayment date has passed, prepare a new draft with later dates");
  }
}

const signature = (who: Person, full_name: string, hash: string) => ({
  user_id: oid(who.actor.user_id),
  full_name,
  at: new Date(),
  ip: who.ctx.ip ?? "",
  hash,
});

/** The foundation signs, which fixes the text and sends it to the home. */
export async function offerAgreement(
  who: Person,
  home_id: string,
  id: string,
  input: { version: number; full_name: string }
): Promise<void> {
  assertFundingOpen();
  const { home, a } = await staffAgreement(who, home_id, id, "funding.approve");
  if (home.status !== "active") throw new AppError("conflict", "this home's dashboard is closed");
  if (same(a.created_by, who.actor.user_id)) {
    throw new AppError("forbidden", "you wrote this agreement, so another founder or director must sign it");
  }
  if (a.version !== input.version) throw changed();
  assertDatesAhead(a);
  const hash = hashOf(a, home);
  const done = await FundingAgreement.updateOne(
    { _id: a._id, status: "draft", version: a.version },
    {
      $set: { status: "offered", hash, foundation_signature: signature(who, input.full_name, hash) },
      $inc: { version: 1 },
    }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, home, "agreement_offered", a._id, { hash });
  await tellHome(home, `An agreement to read: ${a.title}`, "Read it carefully before you sign.", "/partner/funding");
}

export async function withdrawAgreement(who: Person, home_id: string, id: string, reason: string): Promise<void> {
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  const done = await FundingAgreement.findOneAndUpdate(
    { _id: a._id, status: { $in: ["draft", "offered"] } },
    { $set: { status: "withdrawn", closing_note: reason }, $inc: { version: 1 } }
  ).lean();
  if (!done) throw changed();
  await audit(who, home, "agreement_withdrawn", a._id, { reason });
  if (done.status === "offered") await tellHome(home, `Agreement withdrawn: ${a.title}`, reason, "/partner/funding");
}

/** Keeps the public lineup in step, forwards only. */
async function moveApplication(
  who: Person,
  home: PartnerDoc,
  from: ApplicationStatus[],
  to: ApplicationStatus,
  session: Session
): Promise<void> {
  const app = await OrphanageApplication.findOne({ _id: home.application_id }).select("status").session(session).lean();
  if (!app || !from.includes(app.status)) return;
  await OrphanageApplication.updateOne(
    { _id: home.application_id, status: app.status },
    {
      $set: { status: to },
      $inc: { version: 1 },
      $push: {
        events: applicationEvent({
          action: to,
          actor_user_id: oid(who.actor.user_id),
          from_status: app.status,
          to_status: to,
          note: null,
          visible_to_applicant: true,
        }),
      },
    },
    { session }
  );
}

export async function signAgreement(who: Person, id: string, input: { full_name: string; hash: string }): Promise<void> {
  const home = await homeOf(who.actor);
  assertFundingOpen();
  const a = await agreementIn(home, id);
  if (a.status !== "offered") throw changed();
  if (a.hash !== input.hash || a.hash !== hashOf(a, home)) {
    throw new AppError("conflict", "this is not the text that was offered, reload and read it again");
  }
  assertDatesAhead(a);
  await inTransaction(async (session) => {
    const done = await FundingAgreement.updateOne(
      { _id: a._id, status: "offered", hash: a.hash },
      {
        $set: { status: "active", partner_signature: signature(who, input.full_name, input.hash) },
        $inc: { version: 1 },
      },
      { session }
    );
    if (done.modifiedCount === 0) throw changed();
    await moveApplication(who, home, ["awaiting_funding"], "funding_allocated", session);
    await audit(who, home, "agreement_signed", a._id, { hash: a.hash }, session);
  });
  await tellStaff(home, `Agreement signed: ${a.reference}`);
}

export async function declineAgreement(who: Person, id: string, reason: string): Promise<void> {
  const home = await homeOf(who.actor);
  const a = await agreementIn(home, id);
  const done = await FundingAgreement.updateOne(
    { _id: a._id, status: "offered" },
    { $set: { status: "declined", closing_note: reason }, $inc: { version: 1 } }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, home, "agreement_declined", a._id, { reason });
  await tellStaff(home, `Agreement not signed: ${a.reference}`);
}

/* ───────────────────────── Releases and repayments ───────────────────────── */

async function assertStageReady(a: FundingAgreementDoc, stage_id: Id, session?: Session) {
  const stage = a.stages.find((s) => s._id.equals(stage_id));
  if (!stage) throw new AppError("not_found", "stage not found");
  if (stage.milestone_id) {
    const m = await PartnerMilestone.findOne({ _id: stage.milestone_id, partner_id: a.partner_id })
      .session(session ?? null)
      .lean();
    if (m?.status !== "done") throw new AppError("conflict", "the milestone for this stage is not confirmed yet");
  }
  return stage;
}

const base = (a: FundingAgreementDoc) => ({
  organization_id: a.organization_id,
  partner_id: a.partner_id,
  agreement_id: a._id,
});

export async function requestRelease(
  who: Person,
  home_id: string,
  id: string,
  input: { stage_id: string; note: string }
): Promise<void> {
  assertFundingOpen();
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  assertUsable(a, home);
  if (home.status !== "active") throw new AppError("conflict", "this home's dashboard is closed");
  const stage = await assertStageReady(a, oid(input.stage_id));
  try {
    await FundingMovement.create({
      ...base(a),
      kind: "release",
      stage_id: stage._id,
      status: "requested",
      amount_cents: stage.amount_cents,
      note: input.note,
      requested_by: oid(who.actor.user_id),
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new AppError("conflict", "this stage has already been requested");
    }
    throw err;
  }
  await audit(who, home, "release_requested", a._id, { stage: stage.title, amount_cents: stage.amount_cents });
}

type Repayment = { amount_cents: number; paid_on: string; reference: string; note: string };

async function assertOwed(a: FundingAgreementDoc, amount: number, session?: Session): Promise<number> {
  const balance = await ledgerBalance(a, session);
  if (amount > balance) throw new AppError("bad_request", "this is more than the home owes");
  return balance;
}

export async function reportPayment(who: Person, id: string, input: Repayment): Promise<void> {
  const home = await homeOf(who.actor);
  assertFundingOpen();
  const a = await agreementIn(home, id);
  assertUsable(a, home);
  await assertOwed(a, input.amount_cents);
  const twice = await FundingMovement.exists({
    agreement_id: a._id,
    kind: "repayment",
    live: true,
    reference: input.reference,
    paid_on: input.paid_on,
    amount_cents: input.amount_cents,
  });
  if (twice) throw new AppError("conflict", "you have already told us about this payment");
  await FundingMovement.create({
    ...base(a),
    ...input,
    kind: "repayment",
    status: "reported",
    reported_by: oid(who.actor.user_id),
  });
  await audit(who, home, "payment_reported", a._id, { amount_cents: input.amount_cents });
  await tellStaff(home, `Payment to check: ${a.reference}`);
}

export async function enterRepayment(who: Person, home_id: string, id: string, input: Repayment): Promise<void> {
  assertFundingOpen();
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  assertUsable(a, home);
  await assertOwed(a, input.amount_cents);
  await FundingMovement.create({
    ...base(a),
    ...input,
    kind: "repayment",
    status: "requested",
    requested_by: oid(who.actor.user_id),
  });
  await audit(who, home, "repayment_entered", a._id, { amount_cents: input.amount_cents });
}

/** Staff found a reported payment in the bank, and correct it to what arrived. */
export async function takeUpPayment(
  who: Person,
  home_id: string,
  id: string,
  movement_id: string,
  input: { amount_cents: number; paid_on: string; reference: string }
): Promise<void> {
  assertFundingOpen();
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  assertUsable(a, home);
  await assertOwed(a, input.amount_cents);
  const done = await FundingMovement.updateOne(
    { _id: oid(movement_id), agreement_id: a._id, status: "reported" },
    { $set: { ...input, status: "requested", requested_by: oid(who.actor.user_id) } }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, home, "repayment_entered", a._id, { movement: movement_id, amount_cents: input.amount_cents });
}

export async function approveMovement(who: Person, home_id: string, id: string, movement_id: string): Promise<void> {
  assertFundingOpen();
  const { home, a } = await staffAgreement(who, home_id, id, "funding.approve");
  assertUsable(a, home);
  const m = await movementIn(a, movement_id);
  if (same(m.requested_by, who.actor.user_id)) {
    throw new AppError("forbidden", "you asked for this, so another person must approve it");
  }
  if (m.approvals.some((x) => same(x.by, who.actor.user_id))) {
    throw new AppError("forbidden", "you already approved this, a second person must approve it too");
  }
  if (m.kind === "release") await assertStageReady(a, m.stage_id!);
  const enough = m.approvals.length + 1 >= (requiresDualApproval(m.amount_cents) ? 2 : 1);
  const done = await FundingMovement.updateOne(
    { _id: m._id, status: "requested", approvals: { $size: m.approvals.length } },
    {
      $push: { approvals: { by: oid(who.actor.user_id), at: new Date() } },
      ...(enough ? { $set: { status: "approved" } } : {}),
    }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, home, `${m.kind}_approved`, a._id, { movement: movement_id, amount_cents: m.amount_cents });
}

/** Works with the switch off: saying no is always safe. */
export async function rejectMovement(
  who: Person,
  home_id: string,
  id: string,
  movement_id: string,
  reason: string
): Promise<void> {
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  const m = await FundingMovement.findOneAndUpdate(
    { _id: oid(movement_id), agreement_id: a._id, status: { $in: ["reported", "requested", "approved"] } },
    { $set: { status: "rejected", live: false, reason } }
  ).lean();
  if (!m) throw changed();
  await audit(who, home, `${m.kind}_rejected`, a._id, { movement: movement_id, reason });
  if (m.reported_by) await tellHome(home, "About the payment you told us about", reason, "/partner/funding");
}

/** Locks the agreement for this posting and proves the books agree first. */
async function lockAndCheck(a: FundingAgreementDoc, session: Session): Promise<number> {
  await FundingAgreement.updateOne({ _id: a._id }, { $inc: { version: 1 } }, { session });
  const movements = await FundingMovement.find({ agreement_id: a._id, status: "recorded" })
    .session(session)
    .lean<FundingMovementDoc[]>();
  const balance = await ledgerBalance(a, session);
  if (recorded(movements, "release") - recorded(movements, "repayment") !== balance) {
    throw new AppError("conflict", "the payments and the ledger disagree, stop and investigate");
  }
  return balance;
}

export async function post(
  who: Person,
  a: Pick<FundingAgreementDoc, "organization_id" | "currency">,
  tx: Pick<FinancialTransactionDoc, "lines" | "memo" | "occurred_on"> & Partial<FinancialTransactionDoc>,
  session: Session
): Promise<FinancialTransactionDoc> {
  const now = new Date();
  const amount = tx.lines[0]!.amount_cents;
  await assertRestrictedFundRules(a.organization_id, tx.lines);
  const [doc] = await FinancialTransaction.create(
    [
      {
        created_by: oid(who.actor.user_id),
        ...tx,
        organization_id: a.organization_id,
        kind: "adjustment",
        state: "posted",
        source_currency: a.currency,
        source_amount_cents: amount,
        base_currency: a.currency,
        base_amount_cents: amount,
        period_code: await assertPeriodWritable(a.organization_id, tx.occurred_on, session),
        public_id: await allocatePublicId(a.organization_id, now.getUTCFullYear(), session),
        posted_by: oid(who.actor.user_id),
        posted_at: now,
      },
    ],
    { session }
  );
  const posted = doc!.toObject() as FinancialTransactionDoc;
  await postToLedger(posted, session);
  return posted;
}

/** The money has moved at the bank. Writes the ledger and the receipt together. */
export async function recordMovement(
  who: Person,
  home_id: string,
  id: string,
  movement_id: string,
  input: { paid_on?: string; reference?: string }
): Promise<void> {
  assertFundingOpen();
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  assertUsable(a, home);
  const m = await movementIn(a, movement_id);
  if (m.status !== "approved") throw changed();
  if (m.approvals.some((x) => same(x.by, who.actor.user_id))) {
    throw new AppError("forbidden", "you approved this, so another person must record it");
  }
  const release = m.kind === "release";
  const paid_on = m.paid_on ?? input.paid_on;
  const reference = m.reference || input.reference;
  if (!paid_on || !reference) throw new AppError("bad_request", "add the date and the bank reference");
  if (release && home.status !== "active") throw new AppError("conflict", "this home's dashboard is closed");

  const receipt = await inTransaction(async (session) => {
    const balance = await lockAndCheck(a, session);
    if (release) {
      await assertStageReady(a, m.stage_id!, session);
      const fund = await Fund.findById(a.fund_id).session(session).lean<FundDoc | null>();
      if (!fund || fund.balance_cents < m.amount_cents) {
        throw new AppError("conflict", "the fund does not hold enough money for this");
      }
    } else if (m.amount_cents > balance) {
      throw new AppError("conflict", "this is more than the home owes");
    }
    const line = (side: "debit" | "credit", account: string) => ({
      side,
      account,
      fund_id: a.fund_id,
      amount_cents: m.amount_cents,
      memo: null,
      project_id: null,
      expense_category_id: null,
    });
    const tx = await post(
      who,
      a,
      {
        lines: [
          line("debit", release ? accountOf(a) : "cash"),
          line("credit", release ? "cash" : accountOf(a)),
        ],
        memo: `${release ? "Funding released" : "Repayment received"}, ${a.reference}, ref ${reference}`,
        occurred_on: new Date(paid_on),
        created_by: m.requested_by!,
        submitted_by: m.requested_by,
        submitted_at: m.created_at,
        approved_by: m.approvals[0]?.by ?? null,
        approved_at: m.approvals[0]?.at ?? null,
        secondary_approved_by: m.approvals[1]?.by ?? null,
        secondary_approved_at: m.approvals[1]?.at ?? null,
      },
      session
    );
    const done = await FundingMovement.updateOne(
      { _id: m._id, status: "approved" },
      {
        $set: {
          status: "recorded",
          paid_on,
          reference,
          recorded_by: oid(who.actor.user_id),
          recorded_at: new Date(),
          transaction_id: tx._id,
          receipt: tx.public_id,
        },
      },
      { session }
    );
    if (done.modifiedCount === 0) throw changed();
    if (release) {
      await moveApplication(who, home, ["awaiting_funding", "funding_allocated"], "development_active", session);
    } else if (balance === m.amount_cents) {
      const sent = await FundingMovement.countDocuments({ agreement_id: a._id, kind: "release", status: "recorded" }).session(session);
      if (sent === a.stages.length) {
        await FundingAgreement.updateOne({ _id: a._id }, { $set: { status: "completed" } }, { session });
      }
    }
    await audit(who, home, `${m.kind}_recorded`, a._id, { movement: movement_id, amount_cents: m.amount_cents, receipt: tx.public_id }, session);
    return tx.public_id;
  });
  await tellHome(
    home,
    release ? "Funding has been sent to you" : "We received your payment",
    `Receipt ${receipt}`,
    "/partner/funding"
  );
}

/** Corrects a mistake in the books with an opposite entry. Nothing is erased. */
export async function reverseMovement(
  who: Person,
  home_id: string,
  id: string,
  movement_id: string,
  reason: string
): Promise<void> {
  assertFundingOpen();
  const { home, a } = await staffAgreement(who, home_id, id, "funding.approve");
  const m = await movementIn(a, movement_id);
  if (m.status !== "recorded" || !m.transaction_id) throw changed();
  if (same(m.recorded_by, who.actor.user_id)) {
    throw new AppError("forbidden", "you recorded this, so another person must reverse it");
  }
  await inTransaction(async (session) => {
    const balance = await lockAndCheck(a, session);
    if (m.kind === "release" && m.amount_cents > balance) {
      throw new AppError("conflict", "part of this money has been repaid, reverse those payments first");
    }
    const original = await FinancialTransaction.findById(m.transaction_id).session(session).lean<FinancialTransactionDoc | null>();
    if (!original) throw new AppError("conflict", "the original entry is missing, stop and investigate");
    const tx = await post(
      who,
      a,
      {
        lines: reversalLines(original.lines),
        memo: `Reversal of ${original.public_id}: ${reason}`,
        occurred_on: new Date(),
        reversal_of: original._id,
      },
      session
    );
    const now = new Date();
    await FinancialTransaction.updateOne(
      { _id: original._id },
      { $set: { state: "reversed", reversed_by: oid(who.actor.user_id), reversed_at: now }, $inc: { version: 1 } },
      { session }
    );
    const done = await FundingMovement.updateOne(
      { _id: m._id, status: "recorded" },
      { $set: { status: "reversed", live: false, reason, reversal_transaction_id: tx._id } },
      { session }
    );
    if (done.modifiedCount === 0) throw changed();
    // A payment taken back means something is owed again.
    await FundingAgreement.updateOne({ _id: a._id, status: "completed" }, { $set: { status: "active" } }, { session });
    await audit(who, home, `${m.kind}_reversed`, a._id, { movement: movement_id, reason, receipt: tx.public_id }, session);
  });
  await tellHome(home, "A payment record was corrected", reason, "/partner/funding");
}

/* ───────────────────────── Pausing repayments ───────────────────────── */

// Never behind the switch: a pause protects children.
export async function askForPause(who: Person, id: string, reason: string): Promise<void> {
  const home = await homeOf(who.actor);
  const a = await agreementIn(home, id);
  const done = await FundingAgreement.updateOne(
    { _id: a._id, status: "active", "pauses.status": { $ne: "requested" }, "pauses.99": { $exists: false } },
    {
      $push: {
        pauses: {
          id: new mongoose.Types.ObjectId(),
          reason,
          requested_by: oid(who.actor.user_id),
          requested_at: new Date(),
          status: "requested",
        },
      },
      $inc: { version: 1 },
    }
  );
  if (done.modifiedCount === 0) throw new AppError("conflict", "you have already asked, we will answer soon");
  await audit(who, home, "pause_requested", a._id, {});
  await tellStaff(home, `URGENT: pause requested, ${a.reference}`);
}

export async function decidePause(
  who: Person,
  home_id: string,
  id: string,
  pause_id: string,
  input: { grant: boolean; until: string | null; note: string }
): Promise<void> {
  const { home, a } = await staffAgreement(who, home_id, id, "funding.prepare");
  const done = await FundingAgreement.updateOne(
    { _id: a._id, pauses: { $elemMatch: { id: oid(pause_id), status: "requested" } } },
    {
      $set: {
        "pauses.$.status": input.grant ? "granted" : "declined",
        "pauses.$.until": input.grant ? input.until : null,
        "pauses.$.note": input.note,
        "pauses.$.decided_by": oid(who.actor.user_id),
        "pauses.$.decided_at": new Date(),
      },
      $inc: { version: 1 },
    }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, home, input.grant ? "pause_granted" : "pause_declined", a._id, { until: input.until });
  await tellHome(home, input.grant ? `Your payments are paused until ${input.until}` : "About your request to pause", input.note, "/partner/funding");
}
