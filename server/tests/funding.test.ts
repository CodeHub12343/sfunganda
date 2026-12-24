import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { COOKIE_NAME, createSession } from "../src/auth/sessions.js";
import { env } from "../src/config/env.js";
import {
  AccountingPeriod, FinancialTransaction, Fund, FundingAgreement, FundingMovement, IdSequence,
  LedgerEntry, Loan, Organization, OrphanageApplication, Partner, PartnerMilestone, RoleAssignment, User,
} from "../src/models/index.js";
import { startApplication } from "../src/services/applications.js";
import { verifyChain } from "../src/services/ledger.js";
import { clearTenantCache } from "../src/services/tenancy.js";
import { installments } from "../../shared/schemas/funding.js";

const app = buildApp();
const HEADERS = { "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!, origin: "http://localhost:3000" };
const TODAY = new Date().toISOString().slice(0, 10);
let ip = 0;
let orgId: mongoose.Types.ObjectId;
let fund: string;
let founder: string, director: string, finance: string, project: string;

const call = (method: "get" | "post" | "put", path: string, cookie: string, body?: object) => {
  ip++;
  const r = request(app)[method](`/v1${path}`).set(HEADERS).set("x-forwarded-for", `10.3.${ip >> 8}.${ip & 255}`).set("cookie", cookie);
  return body ? r.send(body) : r;
};
async function login(role: string, scope: object = { scope_type: "organization" }) {
  const u = await User.create({ organization_id: orgId, email: `${new mongoose.Types.ObjectId()}@test.local`, display_name: role, status: "active" });
  await RoleAssignment.create({ organization_id: orgId, user_id: u._id, role, granted_by: u._id, ...scope });
  const s = await createSession({ organization_id: orgId, user_id: u._id, mfa_verified: true, user_agent: "", ip: "" });
  return `${COOKIE_NAME}=${s.token}`;
}
async function home(name: string) {
  const a = await startApplication({
    organization_id: orgId, organisation_name: name, country: "Uganda",
    representative_email: "g@test.local", representative_name: "Grace",
  });
  await OrphanageApplication.updateOne({ _id: a.application_id }, { $set: { status: "awaiting_funding" } });
  const p = await Partner.create({ organization_id: orgId, application_id: a.application_id, name, country: "Uganda", currency: "UGX", first_period: "2026-01" });
  const cookie = await login("partner_manager", { scope_type: "partner", scope_id: p._id });
  return { id: p._id.toString(), cookie, application_id: a.application_id };
}
type Home = Awaited<ReturnType<typeof home>>;

const body = (over: object = {}) => ({
  title: "Poultry unit", terms: "The agreed text.", amount_cents: 100_000, fund_id: fund,
  stages: [{ title: "Build", amount_cents: 60_000 }, { title: "Birds", amount_cents: 40_000 }],
  schedule: [{ due_on: "2027-06-01", amount_cents: 50_000 }, { due_on: "2027-12-01", amount_cents: 50_000 }],
  ...over,
});
const staffView = async (h: Home) => (await call("get", `/admin/funding/${h.id}`, finance).expect(200)).body.data.agreements[0];
const url = (h: Home, a: string, rest = "") => `/admin/funding/${h.id}/agreements/${a}${rest}`;

async function draft(h: Home, over = {}) {
  await call("post", `/admin/funding/${h.id}/agreements`, finance, body(over)).expect(200);
  return (await staffView(h)).id as string;
}
async function active(h: Home, over = {}) {
  const id = await draft(h, over);
  await call("post", url(h, id, "/offer"), director, { version: 0, full_name: "D" }).expect(200);
  const { hash } = (await call("get", "/partner/funding", h.cookie)).body.data.agreements[0];
  await call("post", `/partner/funding/${id}/sign`, h.cookie, { full_name: "Grace", hash, agree: true }).expect(200);
  return id;
}
const newest = async (h: Home) => (await staffView(h)).movements[0].id as string;
const record = (h: Home, id: string, m: string, who = finance) =>
  call("post", url(h, id, `/movements/${m}/record`), who, { paid_on: TODAY, reference: "BANK-1" });
async function release(h: Home, id: string, stage = 0) {
  const stage_id = (await staffView(h)).stages[stage].id;
  await call("post", url(h, id, "/releases"), finance, { stage_id }).expect(200);
  const m = await newest(h);
  await call("post", url(h, id, `/movements/${m}/approve`), director).expect(200);
  await record(h, id, m).expect(200);
  return m;
}
async function repay(h: Home, id: string, amount_cents: number, reference = "R1") {
  await call("post", url(h, id, "/repayments"), finance, { amount_cents, paid_on: TODAY, reference }).expect(200);
  const m = await newest(h);
  await call("post", url(h, id, `/movements/${m}/approve`), director).expect(200);
  return m;
}

beforeAll(async () => {
  await startTestDB();
  await Promise.all([FundingAgreement, FundingMovement, Partner, IdSequence, LedgerEntry, FinancialTransaction, AccountingPeriod, RoleAssignment].map((m) => m.init()));
});
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  env.FUNDING_LEGAL_SIGNOFF = true;
  orgId = (await Organization.create({ slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD" }))._id;
  fund = (await Fund.create({ organization_id: orgId, code: "GEN", name: "General", kind: "general", base_currency: "USD", balance_cents: 5_000_000 }))._id.toString();
  founder = await login("founder");
  director = await login("director");
  finance = await login("finance_manager");
  project = await login("project_manager");
});

describe("the repayment plan", () => {
  const plan = [{ due_on: "2027-01-01", amount_cents: 100 }, { due_on: "2027-02-01", amount_cents: 100 }];
  const s = (...a: Parameters<typeof installments>) => installments(...a).map((i) => [i.status, i.left_cents, i.expected_on]);
  it("fills the oldest payment first and respects a pause", () => {
    expect(s(plan, 150, 50, null, "2027-03-01")).toEqual([["paid", 0, "2027-01-01"], ["late", 50, "2027-02-01"]]);
    expect(s(plan, 0, 200, "2027-06-01", "2027-03-01")).toEqual([["upcoming", 100, "2027-06-01"], ["upcoming", 100, "2027-06-01"]]);
  });
  it("never calls money late that the home has not received", () => {
    expect(s(plan, 0, 0, null, "2028-01-01").map((x) => x[0])).toEqual(["not_released", "not_released"]);
  });
});

describe("the off switch", () => {
  it("stops every action that binds or moves money, and nothing that protects a home", async () => {
    const h = await home("One");
    const id = await active(h);
    await release(h, id);
    const waiting = await repay(h, id, 1_000);
    const before = await LedgerEntry.countDocuments();
    env.FUNDING_LEGAL_SIGNOFF = false;
    const stage_id = (await staffView(h)).stages[1].id;
    const pay = { amount_cents: 500, paid_on: TODAY, reference: "X" };
    const tries = [
      call("post", url(h, id, "/offer"), director, { version: 0, full_name: "D" }),
      call("post", `/partner/funding/${id}/sign`, h.cookie, { full_name: "G", hash: "a".repeat(64), agree: true }),
      call("post", url(h, id, "/releases"), finance, { stage_id }),
      call("post", url(h, id, "/repayments"), finance, pay),
      call("post", `/partner/funding/${id}/payments`, h.cookie, pay),
      call("post", url(h, id, `/movements/${waiting}/approve`), founder),
      call("post", url(h, id, `/movements/${waiting}/take-up`), finance, pay),
      record(h, id, waiting),
      call("post", url(h, id, `/movements/${waiting}/reverse`), director, { reason: "x" }),
      call("post", "/finance/loans", founder, { direction: "receivable", counterparty_name: "X", principal_cents: 1, base_currency: "USD", originated_on: TODAY, fund_code: "GEN" }),
    ];
    for (const t of tries) expect((await t).status).toBe(403);
    expect(await LedgerEntry.countDocuments()).toBe(before);

    await call("get", "/partner/funding", h.cookie).expect(200);
    await call("post", `/partner/funding/${id}/pause`, h.cookie, { reason: "Food is short" }).expect(200);
    const pause = (await staffView(h)).pauses[0].id;
    await call("post", url(h, id, `/pauses/${pause}`), finance, { grant: true, until: "2099-01-01", note: "Take care" }).expect(200);
    expect((await staffView(h)).paused_until).toBe("2099-01-01");
    await call("post", url(h, id, `/movements/${waiting}/reject`), finance, { reason: "Stopped" }).expect(200);
    await draft(await home("Two"));
  });
});

describe("agreements", () => {
  it("must add up, be signed by two sides, and never change afterwards", async () => {
    const h = await home("One");
    await call("post", `/admin/funding/${h.id}/agreements`, finance, body({ amount_cents: 99_999 })).expect(400);
    await call("post", `/admin/funding/${h.id}/agreements`, project, body()).expect(403);
    const past = await draft(h, { schedule: [{ due_on: TODAY, amount_cents: 100_000 }] });
    await call("post", url(h, past, "/offer"), director, { version: 0, full_name: "D" }).expect(409);
    await call("post", url(h, past, "/withdraw"), finance, { reason: "Old dates" }).expect(200);
    const id = await draft(h);
    // Homes do not see drafts, and the author cannot sign their own.
    expect((await call("get", "/partner/funding", h.cookie)).body.data.agreements).toEqual([]);
    await call("post", url(h, id, "/offer"), finance, { version: 0, full_name: "F" }).expect(403);
    await call("put", url(h, id), director, { ...body(), version: 0 }).expect(200);
    await call("post", url(h, id, "/offer"), director, { version: 1, full_name: "D" }).expect(403);
    await call("post", url(h, id, "/offer"), founder, { version: 0, full_name: "F" }).expect(409);
    await call("post", url(h, id, "/offer"), founder, { version: 1, full_name: "F" }).expect(200);
    await call("put", url(h, id), finance, { ...body({ title: "Changed" }), version: 2 }).expect(409);
    await call("post", `/partner/funding/${id}/sign`, h.cookie, { full_name: "G", hash: "a".repeat(64), agree: true }).expect(409);

    const other = await home("Two");
    const { hash } = await staffView(h);
    await call("post", `/partner/funding/${id}/sign`, other.cookie, { full_name: "G", hash, agree: true }).expect(404);
    expect((await call("get", "/partner/funding", other.cookie)).body.data.agreements).toEqual([]);
    await call("post", `/partner/funding/${id}/sign`, h.cookie, { full_name: "Grace", hash, agree: true }).expect(200);
    expect((await OrphanageApplication.findById(h.application_id).lean())!.status).toBe("funding_allocated");

    // Someone edits the database directly: money stops.
    await FundingAgreement.updateOne({ _id: id }, { $set: { terms: "Other text" } });
    const v = await staffView(h);
    expect(v.intact).toBe(false);
    await call("post", url(h, id, "/releases"), finance, { stage_id: v.stages[0].id }).expect(409);
  });
});

describe("money", () => {
  it("keeps the balance equal to the ledger through releases, repayments and corrections", async () => {
    const h = await home("One");
    const id = await active(h);
    const check = async (released: number, repaid: number) => {
      const v = await staffView(h);
      expect([v.released_cents, v.repaid_cents, v.balance_cents, v.reconciled]).toEqual([released, repaid, released - repaid, true]);
      expect((await Fund.findById(fund).lean())!.balance_cents).toBe(5_000_000 - released + repaid);
      return v;
    };
    await check(0, 0);
    const first = await release(h, id);
    await check(60_000, 0);
    expect((await OrphanageApplication.findById(h.application_id).lean())!.status).toBe("development_active");
    await release(h, id, 1);

    // The home reports, staff correct the amount to what arrived.
    await call("post", `/partner/funding/${id}/payments`, h.cookie, { amount_cents: 50_000, paid_on: TODAY, reference: "MOMO" }).expect(200);
    await call("post", `/partner/funding/${id}/payments`, h.cookie, { amount_cents: 50_000, paid_on: TODAY, reference: "MOMO" }).expect(409);
    await check(100_000, 0);
    const m = await newest(h);
    await call("post", url(h, id, `/movements/${m}/take-up`), finance, { amount_cents: 49_000, paid_on: TODAY, reference: "MOMO" }).expect(200);
    await call("post", url(h, id, `/movements/${m}/approve`), director).expect(200);
    await record(h, id, m).expect(200);
    await check(100_000, 49_000);
    await record(h, id, m).expect(409);

    // A repaid release cannot be undone first; a payment can, by another person.
    await call("post", url(h, id, `/movements/${first}/reverse`), director, { reason: "x" }).expect(409);
    await call("post", url(h, id, `/movements/${m}/reverse`), finance, { reason: "x" }).expect(403);
    await call("post", url(h, id, `/movements/${m}/reverse`), director, { reason: "Wrong home" }).expect(200);
    await check(100_000, 0);

    await record(h, id, await repay(h, id, 100_000)).expect(200);
    expect((await check(100_000, 100_000)).status).toBe("completed");
    expect((await verifyChain(orgId)).ok).toBe(true);
  });

  it("needs separate people, and two approvers for a large amount", async () => {
    const h = await home("One");
    const id = await active(h, {
      amount_cents: 600_000, stages: [{ title: "All", amount_cents: 600_000 }], schedule: [{ due_on: "2027-06-01", amount_cents: 600_000 }],
    });
    const stage_id = (await staffView(h)).stages[0].id;
    await call("post", url(h, id, "/releases"), founder, { stage_id }).expect(200);
    await call("post", url(h, id, "/releases"), finance, { stage_id }).expect(409);
    const m = await newest(h);
    const approve = (who: string) => call("post", url(h, id, `/movements/${m}/approve`), who);
    await approve(founder).expect(403);
    await approve(finance).expect(403);
    await approve(director).expect(200);
    await approve(director).expect(403);
    await record(h, id, m).expect(409);
    const second = await login("director");
    await approve(second).expect(200);
    await record(h, id, m, director).expect(403);
    await Fund.updateOne({ _id: fund }, { $set: { balance_cents: 599_999 } });
    await record(h, id, m).expect(409);
    expect(await LedgerEntry.countDocuments()).toBe(0);
    await Fund.updateOne({ _id: fund }, { $set: { balance_cents: 600_000 } });
    await record(h, id, m).expect(200);
  });

  it("never lets two repayments made at once take more than is owed", async () => {
    const h = await home("One");
    const id = await active(h);
    await release(h, id);
    const a = await repay(h, id, 40_000, "A");
    const b = await repay(h, id, 40_000, "B");
    const codes = (await Promise.all([record(h, id, a), record(h, id, b)])).map((r) => r.status).sort();
    expect(codes).toEqual([200, 409]);
    const v = await staffView(h);
    expect([v.balance_cents, v.reconciled]).toEqual([20_000, true]);
  });

  it("waits for the milestone of a stage", async () => {
    const h = await home("One");
    const ms = await PartnerMilestone.create({ organization_id: orgId, partner_id: h.id, title: "Roof on" });
    const id = await active(h, { stages: [{ title: "All", amount_cents: 100_000, milestone_id: ms._id.toString() }] });
    const stage_id = (await staffView(h)).stages[0].id;
    await call("post", url(h, id, "/releases"), finance, { stage_id }).expect(409);
    await PartnerMilestone.updateOne({ _id: ms._id }, { $set: { status: "done" } });
    await call("post", url(h, id, "/releases"), finance, { stage_id }).expect(200);
  });

  it("cannot be moved through the general finance pages", async () => {
    const h = await home("One");
    const id = await active(h);
    await release(h, id);
    const line = (side: string, account: string) => ({ side, account, fund_id: fund, amount_cents: 60_000 });
    const made = await call("post", "/finance/transactions", founder, {
      kind: "adjustment", source_currency: "USD", source_amount_cents: 60_000, occurred_on: TODAY, memo: "x",
      lines: [line("debit", "cash"), line("credit", `partner_loan_${id}`)],
    });
    expect(made.status).toBe(403);
    const tx = (await FinancialTransaction.findOne().lean())!;
    const undo = await call("post", `/finance/transactions/${tx._id}/action`, founder, { action: "reverse", version: tx.version, stepup_token: "x", reason: "x" });
    expect([undo.status, undo.body.error?.message]).toEqual([403, expect.stringContaining("partner funding")]);
    expect((await staffView(h)).balance_cents).toBe(60_000);
  });
});

describe("the older loan records", () => {
  it("accepts a repayment only against a posted entry, once", async () => {
    const f = new mongoose.Types.ObjectId(fund);
    const by = new mongoose.Types.ObjectId();
    const loan = await Loan.create({
      organization_id: orgId, direction: "payable", counterparty_name: "Bank", principal_cents: 200, outstanding_cents: 200, base_currency: "USD",
      originated_on: new Date(), fund_id: f, created_by: by, schedule: [{ due_on: new Date(), amount_cents: 100 }, { due_on: new Date(), amount_cents: 100 }],
    });
    const entry = (state: string) => FinancialTransaction.create({
      organization_id: orgId, kind: "adjustment", state, source_currency: "USD", source_amount_cents: 100, base_currency: "USD", base_amount_cents: 100,
      occurred_on: new Date(), created_by: by,
      lines: [{ side: "debit", fund_id: f, account: "loan_payable", amount_cents: 100 }, { side: "credit", fund_id: f, account: "cash", amount_cents: 100 }],
    });
    const pay = (schedule_index: number, transaction_id: string) =>
      call("post", `/finance/loans/${loan._id}/repayments`, finance, { schedule_index, paid_on: TODAY, paid_amount_cents: 100, transaction_id });
    await pay(0, (await entry("draft"))._id.toString()).expect(422);
    const [x, y] = [(await entry("posted"))._id.toString(), (await entry("posted"))._id.toString()];
    const codes = (await Promise.all([pay(0, x), pay(1, y)])).map((r) => r.status);
    expect(codes).toContain(200);
    await pay(1, x).expect(409);
    const now = (await Loan.findById(loan._id).lean())!;
    expect(now.outstanding_cents).toBe(200 - now.schedule.reduce((n, s) => n + s.paid_amount_cents, 0));
  });
});
