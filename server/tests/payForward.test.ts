import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { COOKIE_NAME, createSession } from "../src/auth/sessions.js";
import { env } from "../src/config/env.js";
import {
  AccountingPeriod, FinancialTransaction, Fund, FundingAgreement, FundingMovement, IdSequence, LedgerEntry,
  Organization, OrphanageApplication, Partner, PartnerReport, PayForwardContribution, PayForwardRulesModel,
  RoleAssignment, SustainabilityAssessment, User,
} from "../src/models/index.js";
import { startApplication } from "../src/services/applications.js";
import { verifyChain } from "../src/services/ledger.js";
import { heldFor } from "../src/services/payForward.js";
import { clearTenantCache } from "../src/services/tenancy.js";
import { assess } from "../../shared/schemas/payForward.js";

// Every number here is made up for the test. The real rules are the founder's.
const app = buildApp();
const HEADERS = { "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!, origin: "http://localhost:3000" };
const TODAY = new Date().toISOString().slice(0, 10);
const month = (back: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)).toISOString().slice(0, 7);
};
let ip = 0;
let orgId: mongoose.Types.ObjectId;
let kept: string, general: string;
let founder: string, director: string, finance: string, finance2: string;

const call = (method: "get" | "post", path: string, cookie: string, body?: object) => {
  ip++;
  const r = request(app)[method](`/v1${path}`).set(HEADERS).set("x-forwarded-for", `10.4.${ip >> 8}.${ip & 255}`).set("cookie", cookie);
  return body ? r.send(body) : r;
};
async function login(role: string, scope: object = { scope_type: "organization" }) {
  const u = await User.create({ organization_id: orgId, email: `${new mongoose.Types.ObjectId()}@test.local`, display_name: role, status: "active" });
  await RoleAssignment.create({ organization_id: orgId, user_id: u._id, role, granted_by: u._id, ...scope });
  const s = await createSession({ organization_id: orgId, user_id: u._id, mfa_verified: true, user_agent: "", ip: "" });
  return `${COOKIE_NAME}=${s.token}`;
}
const apply = async (name: string) =>
  (await startApplication({ organization_id: orgId, organisation_name: name, country: "Uganda", representative_email: "g@test.local", representative_name: "Grace" })).application_id;

const data = (over = {}) => ({
  income_project_cents: 200_000, income_donations_cents: 0, income_other_cents: 0,
  cost_food_cents: 60_000, cost_education_cents: 20_000, cost_health_cents: 10_000, cost_housing_cents: 10_000,
  cost_project_cents: 50_000, cost_other_cents: 0, children_supported: 20, progress: "Good", problems: "", ...over,
});
const report = (partner_id: unknown, period: string, over = {}) =>
  PartnerReport.create({ organization_id: orgId, partner_id, period, status: "approved", data: data(over) });

async function home(name: string) {
  const application_id = await apply(name);
  const p = await Partner.create({ organization_id: orgId, application_id, name, country: "Uganda", currency: "UGX", first_period: month(3) });
  for (const back of [3, 2]) await report(p._id, month(back));
  // Last month's report may already be due, depending on today's date.
  await report(p._id, month(1));
  return { id: p._id.toString(), application_id, cookie: await login("partner_manager", { scope_type: "partner", scope_id: p._id }) };
}
type Home = Awaited<ReturnType<typeof home>>;
async function onLineup(name: string) {
  const id = await apply(name);
  await OrphanageApplication.updateOne({ _id: id }, {
    $set: { status: "awaiting_funding", public_listing: true, public_slug: name.toLowerCase(), identity_verified: true, org_verified: true, "agreement.consents_to_public_listing": true },
  });
  return id.toString();
}

const RULES = { reserve_months: 3, surplus_basis: "after_all_costs", share_bps: 1_000, review_months: 3, duration_months: 24, agreed_note: "Test" };
async function setRules(over = {}) {
  const r = await call("post", "/admin/pay-forward/rules", founder, { ...RULES, fund_id: kept, ...over }).expect(200);
  await call("post", `/admin/pay-forward/rules/${r.body.data.waiting_rules.id}/confirm`, director).expect(200);
}
const url = (h: Home, rest = "") => `/admin/pay-forward/homes/${h.id}${rest}`;
const view = async (h: Home) => (await call("get", url(h), finance).expect(200)).body.data;
// Essentials are 100,000 a month, so the reserve is 300,000. The surplus is 150,000 and the share 15,000.
const review = (h: Home, reserve_cents = 400_000) =>
  call("post", url(h, "/reviews"), finance, { reserve_cents, reserve_seen_on: TODAY, note: "Saw the bank statement" });
const decide = (h: Home, id: string, who = director) => call("post", url(h, `/reviews/${id}/decision`), who, { approve: true, note: "Checked" });
async function reviewed(h: Home, reserve?: number) {
  const id = (await review(h, reserve).expect(200)).body.data.reviews[0].id as string;
  await decide(h, id).expect(200);
  return id;
}
const propose = (h: Home, assessment_id: string, recipient_id: string, amount_cents = 15_000) =>
  call("post", url(h, "/gifts"), finance, { assessment_id, recipient_id, amount_cents });
async function accepted(h: Home, next: string) {
  const id = (await propose(h, await reviewed(h), next).expect(200)).body.data.gifts[0].id as string;
  await call("post", url(h, `/gifts/${id}/approve`), director).expect(200);
  await call("post", `/partner/give-back/${id}/accept`, h.cookie, { agree: true }).expect(200);
  return id;
}
const arrived = (h: Home, id: string, who = finance, received_cents = 4_000) =>
  call("post", url(h, `/gifts/${id}/received`), who, { received_cents, paid_on: TODAY, reference: "IN-1" });
const sent = (h: Home, id: string, who = finance) => call("post", url(h, `/gifts/${id}/passed-on`), who, { paid_on: TODAY, reference: "OUT-1" });

beforeAll(async () => {
  await startTestDB();
  await Promise.all([FundingAgreement, FundingMovement, Partner, PartnerReport, IdSequence, LedgerEntry, FinancialTransaction, AccountingPeriod, RoleAssignment, PayForwardContribution, PayForwardRulesModel, SustainabilityAssessment].map((m) => m.init()));
});
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  env.PAY_FORWARD_LEGAL_SIGNOFF = true;
  env.FUNDING_LEGAL_SIGNOFF = true;
  orgId = (await Organization.create({ slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD" }))._id;
  const f = (code: string, kind: string) => Fund.create({ organization_id: orgId, code, name: code, kind, base_currency: "USD", balance_cents: 1_000_000 });
  kept = (await f("PF", "restricted"))._id.toString();
  general = (await f("GEN", "general"))._id.toString();
  founder = await login("founder");
  director = await login("director");
  finance = await login("finance_manager");
  finance2 = await login("finance_manager");
});

describe("the calculation", () => {
  const rules = { reserve_months: 3, surplus_basis: "after_all_costs" as const, share_bps: 1_000 };
  const run = (reserve: number, over = {}, r = {}) => assess([data(over), data(over)], reserve, { ...rules, ...r });
  it("never lets a gift touch the reserve", () => {
    expect(run(299_999)).toMatchObject({ limit_cents: 0, problems: ["below_reserve"] });
    expect(run(300_000)).toMatchObject({ limit_cents: 0, problems: ["below_reserve"] });
    expect(run(300_001)).toMatchObject({ limit_cents: 1, problems: [] });
    expect(run(999_999)).toMatchObject({ surplus_cents: 100_000, limit_cents: 10_000 });
  });
  it("follows the chosen meaning of surplus and rounds in the children's favour", () => {
    expect(run(999_999, {}, { surplus_basis: "after_essentials" }).surplus_cents).toBe(200_000);
    expect(run(999_999, { income_project_cents: 150_000 })).toMatchObject({ limit_cents: 0, problems: ["no_surplus"] });
    expect(assess([data({ cost_food_cents: 60_001 }), data()], 0, rules).monthly_essential_cents).toBe(100_001);
    expect(assess([data(), data({ income_project_cents: 210_000 })], 0, rules).trend).toBe("growing");
  });
});

describe("the rules", () => {
  it("have no defaults, and need two people", async () => {
    const h = await home("One");
    expect((await view(h)).rules).toBeNull();
    await review(h).expect(409);
    await call("post", "/admin/pay-forward/rules", founder, { fund_id: kept, agreed_note: "x" }).expect(400);
    await call("post", "/admin/pay-forward/rules", founder, { ...RULES, fund_id: general }).expect(400);
    await call("post", "/admin/pay-forward/rules", finance, { ...RULES, fund_id: kept }).expect(403);
    const id = (await call("post", "/admin/pay-forward/rules", founder, { ...RULES, fund_id: kept }).expect(200)).body.data.waiting_rules.id;
    await review(h).expect(409);
    await call("post", `/admin/pay-forward/rules/${id}/confirm`, founder).expect(403);
    await call("post", `/admin/pay-forward/rules/${id}/confirm`, director).expect(200);
    await review(h).expect(200);
    // Money kept for the next home is not offered for lending.
    const funding = (await call("get", `/admin/funding/${h.id}`, finance).expect(200)).body.data;
    expect(JSON.stringify(funding.funds)).toContain(general);
    expect(JSON.stringify(funding.funds)).not.toContain(kept);
  });
});

describe("reviews", () => {
  it("need approved reports in a row, a fresh look at the reserve and a second person", async () => {
    await setRules();
    const h = await home("One");
    await call("post", url(h, "/reviews"), finance, { reserve_cents: 1, reserve_seen_on: "2020-01-01", note: "Old" }).expect(400);
    const low = (await review(h, 300_000).expect(200)).body.data.reviews[0];
    expect(low.result.limit_cents).toBe(0);
    await decide(h, low.id).expect(409);
    const own = (await call("post", url(h, "/reviews"), director, { reserve_cents: 400_000, reserve_seen_on: TODAY, note: "x" }).expect(200)).body.data.reviews[0].id;
    await decide(h, own).expect(403);
    await decide(h, own, finance).expect(403);
    await decide(h, own, founder).expect(200);

    await PartnerReport.updateOne({ partner_id: h.id, period: month(2) }, { status: "submitted" });
    expect((await view(h)).blocked).toMatch(/3 approved monthly reports/);
    await review(h).expect(409);
    await propose(h, own, await onLineup("Next")).expect(409);
  });

  it("stop while the home is late or paused on its own repayments", async () => {
    await setRules();
    const h = await home("One");
    const id = await reviewed(h);
    const next = await onLineup("Next");
    const f = `/admin/funding/${h.id}/agreements`;
    const last = async () => (await call("get", `/admin/funding/${h.id}`, finance).expect(200)).body.data.agreements[0];
    await call("post", f, finance, {
      title: "T", terms: "T", amount_cents: 1_000, fund_id: general,
      stages: [{ title: "S", amount_cents: 1_000 }], schedule: [{ due_on: "2099-01-01", amount_cents: 1_000 }],
    }).expect(200);
    const loan = (await last()).id;
    await call("post", `${f}/${loan}/offer`, director, { version: 0, full_name: "D" }).expect(200);
    const { hash, stages } = await last();
    await call("post", `/partner/funding/${loan}/sign`, h.cookie, { full_name: "G", hash, agree: true }).expect(200);
    await call("post", `${f}/${loan}/releases`, finance, { stage_id: stages[0].id }).expect(200);
    const move = `${f}/${loan}/movements/${(await last()).movements[0].id}`;
    await call("post", `${move}/approve`, director).expect(200);
    await call("post", `${move}/record`, finance, { paid_on: TODAY, reference: "B" }).expect(200);
    await call("post", `/partner/funding/${loan}/pause`, h.cookie, { reason: "Food is short" }).expect(200);
    expect((await propose(h, id, next).expect(409)).body.error.message).toMatch(/paused/);
    // The pause is over and the first repayment date has gone by.
    await FundingAgreement.updateOne({ _id: loan }, { $set: { pauses: [], "schedule.0.due_on": "2020-01-01" } });
    expect((await propose(h, id, next).expect(409)).body.error.message).toMatch(/behind/);
    await FundingAgreement.updateOne({ _id: loan }, { $set: { "schedule.0.due_on": "2099-01-01" } });
    await propose(h, id, next).expect(200);
  });
});

describe("a gift", () => {
  it("can be followed from the giver to the receiver, in the books too", async () => {
    await setRules();
    const h = await home("One");
    const next = await onLineup("Next");
    const id = await accepted(h, next);
    // No one does two steps in a row.
    await arrived(h, id, director).expect(403);
    await arrived(h, id).expect(200);
    const gift = (await PayForwardContribution.findById(id).lean())!;
    expect(await heldFor(gift)).toBe(4_000);
    await sent(h, id).expect(409);
    await call("post", url(h, `/gifts/${id}/clear`), finance).expect(403);
    await call("post", url(h, `/gifts/${id}/clear`), director).expect(200);
    await sent(h, id, director).expect(403);
    await sent(h, id).expect(200);
    await sent(h, id).expect(409);
    expect(await heldFor(gift)).toBe(0);

    const done = (await PayForwardContribution.findById(id).lean())!;
    expect(done).toMatchObject({ status: "passed_on", recipient_name: "Next", received_cents: 4_000 });
    expect(done.partner_id.toString()).toBe(h.id);
    expect(done.recipient_id.toString()).toBe(next);
    expect(await FinancialTransaction.countDocuments({ _id: { $in: [done.transaction_in, done.transaction_out] }, state: "posted" })).toBe(2);
    const [one] = (await call("get", "/admin/pay-forward", finance).expect(200)).body.data.gifts;
    expect(one).toMatchObject({ home: "One", recipient: "Next", status: "passed_on" });

    // A mistake is corrected with an opposite entry, never deleted.
    await call("post", url(h, `/gifts/${id}/undo`), finance, { reason: "x" }).expect(403);
    await call("post", url(h, `/gifts/${id}/undo`), director, { reason: "Wrong bank" }).expect(200);
    expect(await heldFor(gift)).toBe(4_000);
    await call("post", url(h, `/gifts/${id}/undo`), director, { reason: "Never arrived" }).expect(200);
    expect(await heldFor(gift)).toBe(0);
    expect((await PayForwardContribution.findById(id).lean())!.status).toBe("accepted");
    expect(await LedgerEntry.countDocuments()).toBe(8);
    expect(JSON.stringify(await verifyChain(orgId))).not.toMatch(/"ok":false/);
  });

  it("stays inside the limit, goes to the public lineup, and shares each month once", async () => {
    await setRules();
    const h = await home("One");
    const next = await onLineup("Next");
    const [a, b] = [await reviewed(h), await reviewed(h)];
    await propose(h, a, next, 15_001).expect(400);
    await propose(h, a, (await apply("Hidden")).toString()).expect(409);
    const both = await Promise.all([propose(h, a, next), propose(h, b, next)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const id = (await view(h)).gifts[0].id;
    await call("post", url(h, `/gifts/${id}/refuse`), finance, { reason: "Not now" }).expect(200);
    await propose(h, a, next).expect(200);
    // New rules end every review made under the old ones.
    const again = (await view(h)).gifts[0].id;
    await setRules({ share_bps: 500 });
    await call("post", url(h, `/gifts/${again}/approve`), director).expect(409);
  });

  it("is the home's own choice, and hidden from other homes", async () => {
    await setRules();
    const [h, other] = [await home("One"), await home("Two")];
    const id = (await propose(h, await reviewed(h), await onLineup("Next")).expect(200)).body.data.gifts[0].id;
    expect((await call("get", "/partner/give-back", h.cookie).expect(200)).body.data.gifts).toEqual([]);
    await call("post", `/partner/give-back/${id}/accept`, h.cookie, { agree: true }).expect(409);
    await call("post", url(h, `/gifts/${id}/approve`), finance2).expect(403);
    await call("post", url(h, `/gifts/${id}/approve`), director).expect(200);
    await arrived(h, id).expect(409);
    await call("post", `/partner/give-back/${id}/accept`, other.cookie, { agree: true }).expect(404);
    expect((await call("get", "/partner/give-back", other.cookie)).body.data.gifts).toEqual([]);
    await call("get", url(h), h.cookie).expect(403);
    await call("post", `/partner/give-back/${id}/decline`, h.cookie, { reason: "We need it" }).expect(200);
    await arrived(h, id).expect(409);
    expect(await LedgerEntry.countDocuments()).toBe(0);
  });

  it("needs two approvals when it is large", async () => {
    await setRules();
    const h = await home("One");
    const id = await accepted(h, await onLineup("Next"));
    await arrived(h, id, finance, env.DUAL_APPROVAL_THRESHOLD_CENTS).expect(200);
    await call("post", url(h, `/gifts/${id}/clear`), director).expect(200);
    await sent(h, id).expect(409);
    await call("post", url(h, `/gifts/${id}/clear`), director).expect(403);
    await call("post", url(h, `/gifts/${id}/clear`), founder).expect(200);
    await sent(h, id).expect(200);
  });
});

describe("the off switch", () => {
  it("stops agreeing and money, but not saying no", async () => {
    await setRules();
    const h = await home("One");
    const id = await accepted(h, await onLineup("Next"));
    env.PAY_FORWARD_LEGAL_SIGNOFF = false;
    const tries = [
      call("post", url(h, `/gifts/${id}/approve`), director),
      call("post", `/partner/give-back/${id}/accept`, h.cookie, { agree: true }),
      arrived(h, id),
      call("post", url(h, `/gifts/${id}/clear`), director),
      sent(h, id),
      call("post", url(h, `/gifts/${id}/undo`), director, { reason: "x" }),
      call("post", "/finance/transactions", finance, {
        kind: "adjustment", source_currency: "USD", source_amount_cents: 5, occurred_on: TODAY, memo: "around the back",
        lines: [
          { side: "debit", account: "cash", fund_id: kept, amount_cents: 5 },
          { side: "credit", account: `pay_forward_${id}`, fund_id: kept, amount_cents: 5 },
        ],
      }),
    ];
    for (const t of tries) {
      const r = await t;
      expect([r.status, r.request.url]).toEqual([403, r.request.url]);
    }
    expect(await LedgerEntry.countDocuments()).toBe(0);
    await call("post", `/partner/give-back/${id}/decline`, h.cookie, { reason: "Changed our mind" }).expect(200);
  });
});
