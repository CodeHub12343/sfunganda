import mongoose from "mongoose";
import {
  Fund,
  IdSequence,
  LedgerEntry,
  OrphanageApplication,
  Partner,
  PartnerReport,
  PayForwardContribution,
  PayForwardRulesModel,
  SustainabilityAssessment,
  type PartnerDoc,
  type PartnerReportDoc,
  type PayForwardContributionDoc,
  type PayForwardRulesDoc,
  type SustainabilityAssessmentDoc,
} from "@/models/index.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import { nextPeriod } from "@shared/schemas/partners.js";
import { assess, type ContributionStatus, type PayForwardRules } from "@shared/schemas/payForward.js";
import { env } from "@/config/env.js";
import { can, type Action, type Actor } from "@/policy/index.js";
import { AppError } from "@/util/errors.js";
import { publicFilter } from "./applications.js";
import { writeAudit } from "./audit.js";
import { requiresDualApproval } from "./finance.js";
import { inTransaction, post, repaymentTrouble } from "./funding.js";
import { PAY_FORWARD_PREFIX, assertPayForwardOpen, payForwardOpen } from "./fundingGate.js";
import { homeForStaff, homeOf, overduePeriods, tellHome, tellStaff, type Person } from "./partners.js";

// =============================================================================
// Pay it forward.
//
// Rules enforced here and not in any screen:
//   1. Nothing runs until the founder's rules are entered by one person and
//      confirmed by another. There are no built-in numbers.
//   2. A gift needs an approved review of real reports, stays inside the
//      review's limit, and so can never take a home below its reserve.
//   3. A home that is paused or late on repayments, or late on reports, does
//      not give. The home itself must agree to every single gift.
//   4. The person who does one step of the money trail cannot do the next.
//   5. Money is held in its own ledger account until it reaches the next home.
// =============================================================================

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;
type Contribution = PayForwardContributionDoc;
const oid = (id: string): Id => {
  if (!mongoose.isValidObjectId(id)) throw new AppError("not_found", "not found");
  return new mongoose.Types.ObjectId(id);
};
const me = (who: Person) => oid(who.actor.user_id);
const same = (a: Id | null | undefined, who: Person | Actor) =>
  a?.toString() === ("actor" in who ? who.actor.user_id : who.user_id);
const changed = () => new AppError("version_conflict", "this changed since you opened it, reload and try again");
const another = (what: string) => new AppError("forbidden", `${what}, so another person must do this`);
const accountOf = (c: { _id: Id }) => `${PAY_FORWARD_PREFIX}${c._id.toString()}`;

function assertCan(actor: Actor, action: Action): void {
  if (!can(actor, action)) throw new AppError("forbidden", "you do not have permission to do this");
}

async function audit(who: Person, action: string, id: Id, after: object, session?: Session) {
  await writeAudit(
    {
      organization_id: oid(who.actor.organization_id),
      actor_id: me(who),
      actor_role: who.primary_role,
      action: `pay_forward.${action}`,
      entity_type: "pay_forward",
      entity_id: id,
      after,
      ...who.ctx,
    },
    session
  );
}

/* ───────────────────────── The founder's rules ───────────────────────── */

async function currentRules(organization_id: Id): Promise<PayForwardRulesDoc | null> {
  return PayForwardRulesModel.findOne({ organization_id, confirmed_at: { $ne: null } })
    .sort({ confirmed_at: -1 })
    .lean<PayForwardRulesDoc | null>();
}
async function rulesOrStop(organization_id: Id): Promise<PayForwardRulesDoc> {
  const rules = await currentRules(organization_id);
  if (!rules) throw new AppError("conflict", "the founder has not set the pay-it-forward rules yet");
  return rules;
}

export async function proposeRules(who: Person, body: PayForwardRules): Promise<void> {
  assertCan(who.actor, "funding.approve");
  const organization_id = oid(who.actor.organization_id);
  const fund = await Fund.exists({
    _id: body.fund_id,
    organization_id,
    active: true,
    kind: "restricted",
    base_currency: env.BASE_CURRENCY,
  });
  if (!fund) throw new AppError("bad_request", "choose a restricted fund that is kept only for pay-it-forward");
  const doc = await PayForwardRulesModel.create({ ...body, organization_id, proposed_by: me(who) });
  await audit(who, "rules_proposed", doc._id, body);
}

export async function confirmRules(who: Person, id: string): Promise<void> {
  assertCan(who.actor, "funding.approve");
  const mine = { _id: oid(id), organization_id: oid(who.actor.organization_id) };
  const rules = await PayForwardRulesModel.findOne(mine).lean<PayForwardRulesDoc | null>();
  if (!rules) throw new AppError("not_found", "rules not found");
  if (same(rules.proposed_by, who)) throw another("you entered these rules");
  const newer = await PayForwardRulesModel.exists({ organization_id: mine.organization_id, _id: { $gt: rules._id } });
  if (newer) throw changed();
  const done = await PayForwardRulesModel.updateOne(
    { ...mine, confirmed_at: null },
    { $set: { confirmed_by: me(who), confirmed_at: new Date() } }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, "rules_confirmed", rules._id, {});
}

const rulesView = (r: PayForwardRulesDoc, actor: Actor) => ({
  id: r._id.toString(),
  reserve_months: r.reserve_months,
  surplus_basis: r.surplus_basis,
  share_bps: r.share_bps,
  review_months: r.review_months,
  duration_months: r.duration_months,
  fund_id: r.fund_id.toString(),
  agreed_note: r.agreed_note,
  created_at: r.created_at,
  mine: same(r.proposed_by, actor),
});

/* ───────────────────────── Reviews ───────────────────────── */

/** The newest unbroken run of approved reports, oldest first. */
async function reviewReports(home: PartnerDoc, months: number): Promise<PartnerReportDoc[]> {
  const reports = await PartnerReport.find({ partner_id: home._id }).sort({ period: -1 }).lean<PartnerReportDoc[]>();
  if (overduePeriods(home, reports).length > 0) throw new AppError("conflict", "this home has late reports");
  const run = reports.filter((r) => r.status === "approved").slice(0, months).reverse();
  const unbroken = run.every((r, i) => i === 0 || r.period === nextPeriod(run[i - 1]!.period));
  if (run.length < months || !unbroken) {
    throw new AppError("conflict", `the review needs ${months} approved monthly reports in a row`);
  }
  return run;
}

async function assertNoTrouble(home: PartnerDoc): Promise<void> {
  if (home.status !== "active") throw new AppError("conflict", "this home's dashboard is closed");
  const trouble = await repaymentTrouble(home);
  if (trouble) {
    throw new AppError("conflict", trouble === "late" ? "this home is behind on its repayments" : "this home's repayments are paused");
  }
}

export async function createAssessment(
  who: Person,
  home_id: string,
  body: { reserve_cents: number; reserve_seen_on: string; note: string }
): Promise<void> {
  const home = await homeForStaff(who.actor, home_id, "funding.prepare");
  const rules = await rulesOrStop(home.organization_id);
  await assertNoTrouble(home);
  const reports = await reviewReports(home, rules.review_months);
  const last = reports.at(-1)!.period;
  if (body.reserve_seen_on.slice(0, 7) < last) {
    throw new AppError("bad_request", `check the reserve again, it must have been seen in ${last} or later`);
  }
  const doc = await SustainabilityAssessment.create({
    organization_id: home.organization_id,
    partner_id: home._id,
    rules_id: rules._id,
    periods: reports.map((r) => r.period),
    currency: home.currency,
    ...body,
    result: assess(reports.map((r) => r.data), body.reserve_cents, rules),
    made_by: me(who),
  });
  await audit(who, "review_made", doc._id, { partner_id: home_id, result: doc.result });
}

export async function decideAssessment(
  who: Person,
  home_id: string,
  id: string,
  input: { approve: boolean; note: string }
): Promise<void> {
  const home = await homeForStaff(who.actor, home_id, "funding.approve");
  const a = await assessmentIn(home, id);
  if (same(a.made_by, who)) throw another("you made this review");
  if (input.approve) {
    if (a.result.limit_cents === 0) throw new AppError("conflict", "the numbers show this home is not ready to give");
    await assertCurrent(home, a);
  }
  const done = await SustainabilityAssessment.updateOne(
    { _id: a._id, status: "submitted" },
    {
      $set: {
        status: input.approve ? "approved" : "declined",
        decision_note: input.note,
        decided_by: me(who),
        decided_at: new Date(),
      },
    }
  );
  if (done.modifiedCount === 0) throw changed();
  await audit(who, input.approve ? "review_approved" : "review_declined", a._id, { partner_id: home_id });
}

async function assessmentIn(home: PartnerDoc, id: string): Promise<SustainabilityAssessmentDoc> {
  const a = await SustainabilityAssessment.findOne({ _id: oid(id), partner_id: home._id }).lean<SustainabilityAssessmentDoc | null>();
  if (!a) throw new AppError("not_found", "review not found");
  return a;
}

/** A review counts only while its rules, reports and repayments still hold. */
async function assertCurrent(home: PartnerDoc, a: SustainabilityAssessmentDoc): Promise<PayForwardRulesDoc> {
  const rules = await rulesOrStop(home.organization_id);
  if (!rules._id.equals(a.rules_id)) throw new AppError("conflict", "the rules changed after this review, make a new one");
  await assertNoTrouble(home);
  const reports = await reviewReports(home, rules.review_months);
  const now = assess(reports.map((r) => r.data), a.reserve_cents, rules);
  if (reports.at(-1)!.period !== a.periods.at(-1) || now.limit_cents !== a.result.limit_cents) {
    throw new AppError("conflict", "there are newer reports, make a new review");
  }
  return rules;
}

/* ───────────────────────── Gifts ───────────────────────── */

const canReceive = (home: PartnerDoc) => ({ ...publicFilter(home.organization_id), _id: { $ne: home.application_id } });

async function recipientOrStop(home: PartnerDoc, id: Id): Promise<OrphanageApplicationDoc> {
  const app = await OrphanageApplication.findOne({ $and: [canReceive(home), { _id: id }] }).lean<OrphanageApplicationDoc | null>();
  if (!app) throw new AppError("conflict", "the home to be helped must be on the public lineup");
  return app;
}

async function giftIn(home: PartnerDoc, id: string): Promise<Contribution> {
  const c = await PayForwardContribution.findOne({ _id: oid(id), partner_id: home._id }).lean<Contribution | null>();
  if (!c) throw new AppError("not_found", "gift not found");
  return c;
}

/** Moves a gift one step, only from the step it was read at. */
async function step(
  c: Contribution,
  from: ContributionStatus[],
  update: mongoose.UpdateQuery<Contribution>,
  session?: Session
): Promise<void> {
  if (!from.includes(c.status)) throw changed();
  const done = await PayForwardContribution.updateOne(
    { _id: c._id, status: c.status, clearances: { $size: c.clearances.length } },
    update,
    { session }
  );
  if (done.modifiedCount === 0) throw changed();
}

export async function proposeGift(
  who: Person,
  home_id: string,
  body: { assessment_id: string; recipient_id: string; amount_cents: number }
): Promise<void> {
  const home = await homeForStaff(who.actor, home_id, "funding.prepare");
  const a = await assessmentIn(home, body.assessment_id);
  if (a.status !== "approved") throw new AppError("conflict", "the review must be approved first");
  const rules = await assertCurrent(home, a);
  if (body.amount_cents > a.result.limit_cents) {
    throw new AppError("bad_request", "this is more than the review allows, it would touch the children's reserve or go over the agreed share");
  }
  const first = await PayForwardContribution.findOne({ partner_id: home._id, received_on: { $ne: null } })
    .sort({ received_on: 1 })
    .lean<Contribution | null>();
  if (first) {
    const end = new Date(`${first.received_on}T00:00:00Z`);
    end.setUTCMonth(end.getUTCMonth() + rules.duration_months);
    if (new Date() >= end) throw new AppError("conflict", "this home has completed its agreed time of giving");
  }
  const app = await recipientOrStop(home, oid(body.recipient_id));
  try {
    await inTransaction(async (session) => {
      const year = new Date().getUTCFullYear();
      const key = { organization_id: home.organization_id, kind: "pay_forward", year };
      const seq = await IdSequence.findOneAndUpdate(
        key,
        { $inc: { next_value: 1 }, $setOnInsert: key },
        { upsert: true, new: true, session }
      );
      const [c] = await PayForwardContribution.create(
        [
          {
            organization_id: home.organization_id,
            reference: `PF-${year}-${String(seq.next_value).padStart(4, "0")}`,
            partner_id: home._id,
            assessment_id: a._id,
            periods: a.periods,
            recipient_id: app._id,
            recipient_name: String(app.organisation.name ?? ""),
            amount_cents: body.amount_cents,
            currency: home.currency,
            fund_id: rules.fund_id,
            proposed_by: me(who),
          },
        ],
        { session }
      );
      await audit(who, "gift_proposed", c!._id, { partner_id: home_id, ...body }, session);
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new AppError("conflict", "the surplus of these months has already been shared, wait for newer reports");
    }
    throw err;
  }
}

export async function approveGift(who: Person, home_id: string, id: string): Promise<void> {
  assertPayForwardOpen();
  const home = await homeForStaff(who.actor, home_id, "funding.approve");
  const c = await giftIn(home, id);
  if (same(c.proposed_by, who)) throw another("you proposed this gift");
  await assertCurrent(home, await assessmentIn(home, c.assessment_id.toString()));
  await recipientOrStop(home, c.recipient_id);
  await step(c, ["proposed"], { $set: { status: "approved", approved_by: me(who) } });
  await audit(who, "gift_approved", c._id, { partner_id: home_id });
  await tellHome(home, "You could help another home", `The foundation suggests helping ${c.recipient_name}. It is your decision.`, "/partner/give-back");
}

/** Always possible until the money has arrived. */
export async function refuseGift(who: Person, home_id: string, id: string, reason: string): Promise<void> {
  const home = await homeForStaff(who.actor, home_id, "funding.prepare");
  const c = await giftIn(home, id);
  await step(c, ["proposed", "approved", "accepted"], { $set: { status: "refused", live: false, reason } });
  await audit(who, "gift_refused", c._id, { partner_id: home_id, reason });
  if (c.status !== "proposed") await tellHome(home, "The gift will not go ahead", reason, "/partner/give-back");
}

export async function acceptGift(who: Person, id: string): Promise<void> {
  const home = await homeOf(who.actor);
  assertPayForwardOpen();
  const c = await giftIn(home, id);
  if (c.status !== "approved") throw changed();
  await assertCurrent(home, await assessmentIn(home, c.assessment_id.toString()));
  await step(c, ["approved"], { $set: { status: "accepted", accepted_by: me(who), accepted_at: new Date() } });
  await audit(who, "gift_accepted", c._id, {});
  await tellStaff(home, `Gift agreed: ${c.reference}`);
}

export async function declineGift(who: Person, id: string, reason: string): Promise<void> {
  const home = await homeOf(who.actor);
  const c = await giftIn(home, id);
  await step(c, ["approved", "accepted"], { $set: { status: "declined", live: false, reason } });
  await audit(who, "gift_declined", c._id, { reason });
  await tellStaff(home, `Gift not agreed: ${c.reference}`);
}

/** What the foundation still holds of a gift, from the ledger. */
export async function heldFor(c: { _id: Id; organization_id: Id }, session?: Session): Promise<number> {
  const rows = await LedgerEntry.aggregate<{ _id: string; total: number }>([
    { $match: { organization_id: c.organization_id, account: accountOf(c) } },
    { $group: { _id: "$side", total: { $sum: "$amount_cents" } } },
  ]).session(session ?? null);
  const side = (s: string) => rows.find((r) => r._id === s)?.total ?? 0;
  return side("credit") - side("debit");
}

async function book(
  who: Person,
  c: Contribution,
  o: {
    into: boolean;
    amount: number;
    on: string;
    reference: string;
    made_by: Id;
    approvals: { by: Id; at: Date | null }[];
    undo?: Id;
  },
  session: Session
) {
  const line = (side: "debit" | "credit", account: string) => ({
    side,
    account,
    fund_id: c.fund_id,
    amount_cents: o.amount,
    memo: null,
    project_id: null,
    expense_category_id: null,
  });
  return post(
    who,
    { organization_id: c.organization_id, currency: env.BASE_CURRENCY },
    {
      lines: [line("debit", o.into ? "cash" : accountOf(c)), line("credit", o.into ? accountOf(c) : "cash")],
      memo: `Pay it forward ${o.undo ? "correction" : o.into ? "received" : `passed on to ${c.recipient_name}`}, ${c.reference}, ${o.reference}`,
      occurred_on: new Date(o.on),
      created_by: o.made_by,
      approved_by: o.approvals[0]?.by ?? null,
      approved_at: o.approvals[0]?.at ?? null,
      secondary_approved_by: o.approvals[1]?.by ?? null,
      secondary_approved_at: o.approvals[1]?.at ?? null,
      reversal_of: o.undo ?? null,
    },
    session
  );
}

export async function recordReceived(
  who: Person,
  home_id: string,
  id: string,
  input: { received_cents: number; paid_on: string; reference: string }
): Promise<void> {
  assertPayForwardOpen();
  const home = await homeForStaff(who.actor, home_id, "funding.prepare");
  const c = await giftIn(home, id);
  if (same(c.approved_by, who)) throw another("you approved this gift");
  await inTransaction(async (session) => {
    const tx = await book(
      who,
      c,
      {
        into: true,
        amount: input.received_cents,
        on: input.paid_on,
        reference: input.reference,
        made_by: c.proposed_by,
        approvals: [{ by: c.approved_by!, at: null }],
      },
      session
    );
    await step(
      c,
      ["accepted"],
      {
        $set: {
          status: "received",
          received_cents: input.received_cents,
          received_on: input.paid_on,
          received_reference: input.reference,
          received_by: me(who),
          transaction_in: tx._id,
          receipt_in: tx.public_id,
        },
      },
      session
    );
    await audit(who, "gift_received", c._id, { partner_id: home_id, amount_cents: input.received_cents }, session);
  });
  await tellHome(home, "Your gift has arrived", "Thank you. We will tell you when it reaches the next home.", "/partner/give-back");
}

/** Agreeing to send the money on. Large amounts need two people. */
export async function clearGift(who: Person, home_id: string, id: string): Promise<void> {
  assertPayForwardOpen();
  const home = await homeForStaff(who.actor, home_id, "funding.approve");
  const c = await giftIn(home, id);
  if (c.status !== "received") throw changed();
  if (same(c.received_by, who)) throw another("you recorded this money");
  if (c.clearances.some((x) => same(x.by, who))) throw another("you already approved this");
  await recipientOrStop(home, c.recipient_id);
  const enough = c.clearances.length + 1 >= (requiresDualApproval(c.received_cents!) ? 2 : 1);
  await step(c, ["received"], {
    $push: { clearances: { by: me(who), at: new Date() } },
    ...(enough ? { $set: { status: "cleared" } } : {}),
  });
  await audit(who, "gift_cleared", c._id, { partner_id: home_id });
}

export async function recordPassedOn(
  who: Person,
  home_id: string,
  id: string,
  input: { paid_on: string; reference: string }
): Promise<void> {
  assertPayForwardOpen();
  const home = await homeForStaff(who.actor, home_id, "funding.prepare");
  const c = await giftIn(home, id);
  if (c.status !== "cleared") throw changed();
  if (c.clearances.some((x) => same(x.by, who))) throw another("you approved this payment");
  if (input.paid_on < c.received_on!) throw new AppError("bad_request", "it cannot be passed on before it arrived");
  await recipientOrStop(home, c.recipient_id);
  await inTransaction(async (session) => {
    if ((await heldFor(c, session)) !== c.received_cents) {
      throw new AppError("conflict", "the gift and the ledger disagree, stop and investigate");
    }
    const tx = await book(
      who,
      c,
      {
        into: false,
        amount: c.received_cents!,
        on: input.paid_on,
        reference: input.reference,
        made_by: c.received_by!,
        approvals: c.clearances,
      },
      session
    );
    await step(
      c,
      ["cleared"],
      {
        $set: {
          status: "passed_on",
          passed_on: input.paid_on,
          passed_reference: input.reference,
          passed_by: me(who),
          transaction_out: tx._id,
          receipt_out: tx.public_id,
        },
      },
      session
    );
    await audit(who, "gift_passed_on", c._id, { partner_id: home_id, amount_cents: c.received_cents }, session);
  });
  await tellHome(home, "Your gift reached the next home", `Your gift reached ${c.recipient_name}. Thank you.`, "/partner/give-back");
}

/** Corrects the last entry with an opposite one and goes back one step. */
export async function undoGift(who: Person, home_id: string, id: string, reason: string): Promise<void> {
  assertPayForwardOpen();
  const home = await homeForStaff(who.actor, home_id, "funding.approve");
  const c = await giftIn(home, id);
  const out = c.status === "passed_on";
  if (!out && c.status !== "received" && c.status !== "cleared") throw changed();
  if (same(out ? c.passed_by : c.received_by, who)) throw another("you recorded this");
  await inTransaction(async (session) => {
    await book(
      who,
      c,
      {
        into: out,
        amount: c.received_cents!,
        on: new Date().toISOString().slice(0, 10),
        reference: reason.slice(0, 120),
        made_by: me(who),
        approvals: [],
        undo: (out ? c.transaction_out : c.transaction_in)!,
      },
      session
    );
    await step(
      c,
      ["received", "cleared", "passed_on"],
      {
        $set: out
          ? { status: "received", clearances: [], passed_on: null, passed_reference: "", passed_by: null, transaction_out: null, receipt_out: null, reason }
          : { status: "accepted", clearances: [], received_cents: null, received_on: null, received_reference: "", received_by: null, transaction_in: null, receipt_in: null, reason },
      },
      session
    );
    await audit(who, "gift_corrected", c._id, { partner_id: home_id, reason, was: c.status }, session);
  });
}

/* ───────────────────────── Views ───────────────────────── */

const giftView = (c: Contribution) => ({
  id: c._id.toString(),
  reference: c.reference,
  status: c.status,
  recipient: c.recipient_name,
  amount_cents: c.amount_cents,
  currency: c.currency,
  received_cents: c.received_cents,
  received_on: c.received_on,
  passed_on: c.passed_on,
  receipt_in: c.receipt_in,
  receipt_out: c.receipt_out,
  reason: c.reason,
  created_at: c.created_at,
});
const giftForStaff = (c: Contribution, actor: Actor) => ({
  ...giftView(c),
  received_reference: c.received_reference,
  passed_reference: c.passed_reference,
  approvals: c.clearances.length,
  approvals_needed: requiresDualApproval(c.received_cents ?? 0) ? 2 : 1,
  mine: {
    proposed: same(c.proposed_by, actor),
    approved: same(c.approved_by, actor),
    received: same(c.received_by, actor),
    cleared: c.clearances.some((x) => same(x.by, actor)),
    passed: same(c.passed_by, actor),
  },
});
const reviewView = (a: SustainabilityAssessmentDoc) => ({
  id: a._id.toString(),
  periods: a.periods,
  currency: a.currency,
  reserve_cents: a.reserve_cents,
  reserve_seen_on: a.reserve_seen_on,
  result: a.result,
  status: a.status,
});

/** The whole chain, and the rules it runs on. */
export async function payForwardList(actor: Actor) {
  assertCan(actor, "funding.read");
  const organization_id = oid(actor.organization_id);
  const [rules, pending, gifts, homes, funds] = await Promise.all([
    currentRules(organization_id),
    PayForwardRulesModel.findOne({ organization_id }).sort({ _id: -1 }).lean<PayForwardRulesDoc | null>(),
    PayForwardContribution.find({ organization_id }).sort({ created_at: -1 }).limit(500).lean<Contribution[]>(),
    Partner.find({ organization_id }).select("name status").sort({ name: 1 }).lean(),
    Fund.find({ organization_id, active: true, kind: "restricted", base_currency: env.BASE_CURRENCY }).select("name").lean(),
  ]);
  return {
    open: payForwardOpen(),
    base_currency: env.BASE_CURRENCY,
    rules: rules && rulesView(rules, actor),
    waiting_rules: pending && !pending.confirmed_at ? rulesView(pending, actor) : null,
    funds: funds.map((f) => ({ id: f._id.toString(), name: f.name })),
    homes: homes.filter((h) => h.status === "active").map((h) => ({ id: h._id.toString(), name: h.name })),
    gifts: gifts.map((c) => ({
      ...giftView(c),
      home_id: c.partner_id.toString(),
      home: homes.find((h) => h._id.equals(c.partner_id))?.name ?? "",
    })),
    can: { approve: can(actor, "funding.approve") },
  };
}

export async function staffPayForward(actor: Actor, home_id: string) {
  const home = await homeForStaff(actor, home_id, "funding.read");
  const [rules, reviews, gifts, lineup] = await Promise.all([
    currentRules(home.organization_id),
    SustainabilityAssessment.find({ partner_id: home._id }).sort({ created_at: -1 }).limit(24).lean<SustainabilityAssessmentDoc[]>(),
    PayForwardContribution.find({ partner_id: home._id }).sort({ created_at: -1 }).lean<Contribution[]>(),
    OrphanageApplication.find(canReceive(home)).sort({ queue_position: 1 }).select("organisation.name organisation.country").limit(200).lean<OrphanageApplicationDoc[]>(),
  ]);
  // Say plainly why a review is not possible yet, instead of failing on submit.
  let blocked: string | null = null;
  try {
    const r = await rulesOrStop(home.organization_id);
    await assertNoTrouble(home);
    await reviewReports(home, r.review_months);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    blocked = err.message;
  }
  return {
    open: payForwardOpen(),
    base_currency: env.BASE_CURRENCY,
    home: { id: home._id.toString(), name: home.name, currency: home.currency },
    rules: rules && rulesView(rules, actor),
    blocked,
    reviews: reviews.map((a) => ({
      ...reviewView(a),
      note: a.note,
      decision_note: a.decision_note,
      created_at: a.created_at,
      mine: same(a.made_by, actor),
      used: gifts.some((c) => c.live && c.periods.some((p) => a.periods.includes(p))),
      current: rules !== null && rules._id.equals(a.rules_id),
    })),
    gifts: gifts.map((c) => giftForStaff(c, actor)),
    lineup: lineup.map((a) => ({
      id: a._id.toString(),
      name: String(a.organisation.name ?? ""),
      country: String(a.organisation.country ?? ""),
    })),
    can: { prepare: can(actor, "funding.prepare"), approve: can(actor, "funding.approve") },
  };
}

/** A home sees gifts once the foundation has approved them. */
export async function partnerPayForward(actor: Actor) {
  const home = await homeOf(actor);
  const gifts = await PayForwardContribution.find({ partner_id: home._id, approved_by: { $ne: null } })
    .sort({ created_at: -1 })
    .lean<Contribution[]>();
  const reviews = await SustainabilityAssessment.find({ _id: { $in: gifts.map((c) => c.assessment_id) } }).lean<SustainabilityAssessmentDoc[]>();
  return {
    open: payForwardOpen(),
    base_currency: env.BASE_CURRENCY,
    gifts: gifts.map((c) => {
      const a = reviews.find((r) => r._id.equals(c.assessment_id));
      return { ...giftView(c), review: a ? reviewView(a) : null };
    }),
  };
}
