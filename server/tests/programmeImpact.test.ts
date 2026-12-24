import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { buildApp } from "../src/app.js";
import {
  FinancialTransaction, Fund, FundingMovement, IdSequence, LedgerEntry, Organization, OrphanageApplication, Partner,
  PartnerAchievement, PartnerReport, PayForwardContribution, SustainabilityAssessment, type FinancialTransactionDoc,
} from "../src/models/index.js";
import { postToLedger } from "../src/services/ledger.js";
import { startApplication } from "../src/services/applications.js";
import { clearTenantCache } from "../src/services/tenancy.js";
import { findCountry } from "../src/util/countries.js";

const app = buildApp();
const HEADERS = { "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!, origin: "http://localhost:3000" };
let orgId: mongoose.Types.ObjectId;

const ZERO = { homes: 0, cents: 0 };
const impact = async () => (await request(app).get("/v1/applications/impact").set(HEADERS).expect(200)).body.data;

type Opts = { country?: string; listed?: boolean; status?: string; partner?: "active" | "closed" | null; org?: mongoose.Types.ObjectId };
async function home(name: string, { country = "Uganda", listed = true, status = "awaiting_funding", partner = "active", org = orgId }: Opts = {}) {
  const a = await startApplication({
    organization_id: org, organisation_name: name, country,
    representative_email: "private@test.local", representative_name: "Private Person",
  });
  await OrphanageApplication.updateOne({ _id: a.application_id }, { $set: {
    status, identity_verified: true, org_verified: true, public_listing: listed,
    public_slug: name.toLowerCase().replace(/ /g, "-"), "organisation.address": "SECRET ROAD 1", "organisation.region": "SECRET REGION",
    "agreement.consents_to_public_listing": listed, "children.children_supported": 999, "plan.title": "Poultry unit",
  } });
  if (!partner) return { app: a.application_id, id: null };
  const p = await Partner.create({
    organization_id: org, application_id: a.application_id, name, country, currency: "UGX", first_period: "2026-01",
    children_supported: 999, status: partner, profile: { phone: "SECRET PHONE" },
  });
  return { app: a.application_id, id: p._id };
}
const report = (partner_id: unknown, period: string, children_supported: number, status = "approved", org = orgId) =>
  PartnerReport.create({ organization_id: org, partner_id, period, status, data: { children_supported, progress: "SECRET PROGRESS", income_project_cents: 777777 } });
const story = (partner_id: unknown, title: string, status = "published") =>
  PartnerAchievement.create({ organization_id: orgId, partner_id, title, story: "Sold eggs", happened_on: "2026-05-01", status, staff_note: "SECRET NOTE" });

/** A real ledger entry between cash and one account. */
async function book(into: "cash" | "account", account: string, amount_cents: number) {
  const fund_id = (await Fund.findOneAndUpdate(
    { organization_id: orgId, code: "GEN" },
    { $setOnInsert: { name: "General", kind: "general", base_currency: "USD", balance_cents: 100_000_000 } },
    { upsert: true, new: true }
  ))._id;
  const line = (side: "debit" | "credit", to: string) => ({ side, account: to, fund_id, amount_cents, memo: null, project_id: null, expense_category_id: null });
  const session = await mongoose.startSession();
  try {
    let id!: mongoose.Types.ObjectId;
    await session.withTransaction(async () => {
      const [tx] = await FinancialTransaction.create([{
        organization_id: orgId, kind: "adjustment", state: "posted", source_currency: "USD", source_amount_cents: amount_cents,
        base_currency: "USD", base_amount_cents: amount_cents, occurred_on: new Date(), memo: "t", created_by: new mongoose.Types.ObjectId(),
        posted_at: new Date(), public_id: `T-${new mongoose.Types.ObjectId()}`.slice(0, 30), period_code: "2026-01",
        lines: [line("debit", into === "cash" ? "cash" : account), line("credit", into === "cash" ? account : "cash")],
      }], { session });
      await postToLedger(tx!.toObject() as FinancialTransactionDoc, session);
      id = tx!._id;
    });
    return id;
  } finally {
    await session.endSession();
  }
}
async function move(partner_id: unknown, kind: "release" | "repayment", amount_cents: number, status = "recorded") {
  const agreement_id = new mongoose.Types.ObjectId();
  const transaction_id = status === "requested" ? null : await book(kind === "release" ? "account" : "cash", `partner_loan_${agreement_id}`, amount_cents);
  if (status === "reversed") await book(kind === "release" ? "cash" : "account", `partner_loan_${agreement_id}`, amount_cents);
  await FundingMovement.create({ organization_id: orgId, partner_id, agreement_id, kind, status, live: status !== "reversed", amount_cents, transaction_id, reference: "SECRET BANK REF" });
}
let seq = 0;
async function gift(partner_id: unknown, recipient_id: unknown, received_cents: number, status = "passed_on") {
  const _id = new mongoose.Types.ObjectId();
  const booked = status === "passed_on" || status === "received";
  const transaction_in = booked ? await book("cash", `pay_forward_${_id}`, received_cents) : null;
  const transaction_out = status === "passed_on" ? await book("account", `pay_forward_${_id}`, received_cents) : null;
  await PayForwardContribution.create({
    _id, organization_id: orgId, reference: `PF-${++seq}`, partner_id, recipient_id, recipient_name: "SECRET NAME AT THE TIME", status,
    assessment_id: new mongoose.Types.ObjectId(), periods: [`2026-${seq}`], amount_cents: 777777, currency: "UGX", fund_id: new mongoose.Types.ObjectId(),
    proposed_by: new mongoose.Types.ObjectId(), received_cents: booked ? received_cents : null, passed_on: status === "passed_on" ? "2026-06-01" : null, transaction_in, transaction_out,
  });
}
const review = (partner_id: unknown, status: string) =>
  SustainabilityAssessment.create({
    organization_id: orgId, partner_id, rules_id: new mongoose.Types.ObjectId(), periods: ["2026-01"], currency: "UGX", reserve_cents: 1,
    reserve_seen_on: "2026-02-01", result: { limit_cents: 1 }, note: "SECRET NOTE", status, made_by: new mongoose.Types.ObjectId(),
  });

beforeAll(async () => {
  await startTestDB();
  await Promise.all([FinancialTransaction, Fund, IdSequence, LedgerEntry].map((m) => m.init()));
});
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  orgId = (await Organization.create({ slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD" }))._id;
});

describe("programme impact", () => {
  it("is all zeros and empty lists before there are any homes", async () => {
    expect(await impact()).toEqual({
      totals: { homes: 0, children: 0, homes_reporting: 0, countries: 0, awaiting_funding: 0, supported: 0, earning: 0, self_sustaining: 0 },
      money: { currency: "USD", minimum_homes: 3, released: ZERO, repaid: ZERO, passed_on: ZERO }, links: [], places: [], stories: [],
    });
  });

  it("matches a manual count of the records", async () => {
    const a = await home("Home A", { status: "development_active" });
    const b = await home("Home B", { country: " republic of KENYA " });
    const c = await home("Home C", { country: "KE" });
    const closed = await home("Closed Home", { country: "Ghana", partner: "closed", listed: false });
    await home("Only Applied", { country: "Rwanda", partner: null });
    await report(a.id, "2026-01", 50);
    await report(a.id, "2026-03", 14); // the newest approved one counts
    await report(a.id, "2026-04", 500, "submitted");
    await report(b.id, "2026-02", 20);
    await report(c.id, "2026-02", 300, "changes_requested");
    await report(closed.id, "2026-02", 70);

    const d = await impact();
    const active = await Partner.find({ status: "active" }).lean();
    expect(d.totals.homes).toBe(active.length);
    expect(d.totals).toEqual({ homes: 3, children: 34, homes_reporting: 2, countries: 2, awaiting_funding: 3, supported: 0, earning: 2, self_sustaining: 0 });
    expect(d.places.map((p: { code: string; homes: unknown[] }) => [p.code, p.homes.length])).toEqual([["KE", 2], ["RW", 1], ["UG", 1]]);
  });

  it("never names a home that is not public, and drops one that withdraws", async () => {
    const hidden = await home("Hidden Home", { country: "Malawi", listed: false });
    const shown = await home("Shown Home", { country: "uganda" });
    await story(hidden.id, "Hidden story");
    await story(shown.id, "Shown story");
    await story(shown.id, "Unapproved story", "submitted");

    const text = JSON.stringify(await impact());
    for (const s of ["Hidden", "Malawi", "MW", "Unapproved", "SECRET", "Private", "private@", "777777", "999"]) expect(text).not.toContain(s);
    const d = await impact();
    expect(d.totals.homes).toBe(2);
    expect(d.stories).toEqual([
      { title: "Shown story", story: "Sold eggs", happened_on: "2026-05-01", home: "Shown Home", slug: "shown-home", country: "Uganda" },
    ]);
    expect(d.places[0]).toEqual({
      code: "UG", name: "Uganda", lat: 1.3, lng: 32.4,
      homes: [{ slug: "shown-home", name: "Shown Home", project_title: "Poultry unit", status: "awaiting_funding", partner: true }],
    });

    await OrphanageApplication.updateOne({ _id: shown.app }, { $set: { "agreement.consents_to_public_listing": false } });
    expect(await impact()).toMatchObject({ places: [], stories: [], totals: { homes: 2, awaiting_funding: 0 } });
  });

  it("keeps organisations apart, and lists a country it does not know without a pin", async () => {
    await home("Odd Home", { country: "Atlantis" });
    const other = new mongoose.Types.ObjectId();
    const x = await home("Other Org Home", { country: "Peru", org: other });
    await report(x.id, "2026-02", 80, "approved", other);
    const d = await impact();
    expect(d.totals).toMatchObject({ homes: 1, children: 0, countries: 1 });
    expect(d.places).toMatchObject([{ code: null, name: "Atlantis", lat: null }]);
  });
});

describe("money and links", () => {
  it("match the ledger, and leave out what was reversed or not finished", async () => {
    const h = [];
    for (const n of ["A", "B", "C"]) h.push(await home(`Home ${n}`, { status: "development_active" }));
    for (const x of h) await move(x.id, "release", 10_000);
    await move(h[0]!.id, "release", 5_000);
    await move(h[0]!.id, "release", 90_000, "reversed");
    await move(h[1]!.id, "release", 90_000, "requested");
    for (const x of h) await move(x.id, "repayment", 1_000);
    const next = await home("Next Home", { country: "Kenya", partner: null });
    for (const x of h) await gift(x.id, next.app, 200);
    await gift(h[0]!.id, next.app, 9_000, "received");
    await gift(h[0]!.id, next.app, 9_000, "accepted");
    await review(h[0]!.id, "approved");
    await review(h[1]!.id, "approved");
    await review(h[1]!.id, "declined");
    await review(h[2]!.id, "submitted");

    const d = await impact();
    expect(d.totals).toMatchObject({ supported: 3, self_sustaining: 1 });
    expect(d.money).toMatchObject({
      released: { homes: 3, cents: 35_000 }, repaid: { homes: 3, cents: 3_000 }, passed_on: { homes: 3, cents: 600 },
    });
    // Two gifts to the same home are still one line.
    await gift(h[0]!.id, next.app, 100);
    const links = (await impact()).links;
    expect(links).toHaveLength(3);
    expect(links).toContainEqual({
      from: { slug: "home-a", name: "Home A", place: "UG" }, to: { slug: "next-home", name: "Next Home", place: "KE" }, passed_on: "2026-06-01",
    });
    expect(JSON.stringify(await impact())).not.toMatch(/SECRET|777777/);
  });

  it("never give away the figures of one or two homes", async () => {
    const [a, b, c] = [await home("Home A"), await home("Home B"), await home("Home C")];
    await move(a.id, "release", 41_234);
    await move(a.id, "repayment", 1_234);
    await move(b.id, "release", 10_000);
    const d = await impact();
    expect(d.totals.supported).toBe(2);
    expect(d.money).toMatchObject({ released: { homes: 2, cents: null }, repaid: { homes: 1, cents: null }, passed_on: ZERO });
    await move(c.id, "release", 10_000);
    expect((await impact()).money).toMatchObject({ released: { homes: 3, cents: 61_234 }, repaid: { homes: 1, cents: null } });
  });

  it("are withheld when the ledger and the records disagree", async () => {
    const h = await home("Home A");
    await move(h.id, "release", 10_000);
    await FundingMovement.updateOne({}, { status: "rejected" });
    const d = await impact();
    expect(d.money).toBeNull();
    expect(d.totals.homes).toBe(1);
  });

  it("show a line only while both homes are public", async () => {
    const giver = await home("Giver Home");
    const taker = await home("Taker Home", { country: "Kenya", partner: null });
    const hidden = await home("Hidden Home", { listed: false });
    await gift(giver.id, taker.app, 100);
    await gift(hidden.id, taker.app, 100);
    await gift(giver.id, hidden.app, 100);
    expect((await impact()).links.map((l: { from: { name: string }; to: { name: string } }) => [l.from.name, l.to.name])).toEqual([["Giver Home", "Taker Home"]]);
    await OrphanageApplication.updateOne({ _id: taker.app }, { $set: { public_listing: false } });
    const text = JSON.stringify(await impact());
    expect(JSON.parse(text).links).toEqual([]);
    expect(text).not.toMatch(/Hidden|Taker/);
  });
});

describe("country names", () => {
  it("recognises the usual ways of writing them", () => {
    const same: Record<string, string[]> = {
      UG: ["Uganda", " uganda ", "UG", "Republic of Uganda"], CI: ["Côte d'Ivoire", "Ivory Coast"], GB: ["UK", "England", "The United Kingdom"],
      CD: ["DRC", "DR Congo", "Democratic Republic of the Congo"], CG: ["Congo"], US: ["USA", "U.S.A.", "United States"],
      MM: ["Myanmar"], PS: ["Palestine"], TR: ["Türkiye"], GM: ["The Gambia"], TT: ["Trinidad and Tobago"], LC: ["Saint Lucia", "St. Lucia"],
      GW: ["Guinea-Bissau"], TZ: ["Tanzania"], SS: ["South Sudan"], SZ: ["Swaziland"], BA: ["Bosnia and Herzegovina"],
    };
    for (const [code, names] of Object.entries(same)) for (const n of names) expect([n, findCountry(n)?.code]).toEqual([n, code]);
    for (const n of ["", "Atlantis", "Kampala"]) expect(findCountry(n)).toBeNull();
  });
});
