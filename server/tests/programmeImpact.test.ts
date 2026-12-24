import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { Organization, OrphanageApplication, Partner, PartnerAchievement, PartnerReport } from "../src/models/index.js";
import { startApplication } from "../src/services/applications.js";
import { clearTenantCache } from "../src/services/tenancy.js";
import { findCountry } from "../src/util/countries.js";

const app = buildApp();
const HEADERS = { "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!, origin: "http://localhost:3000" };
let orgId: mongoose.Types.ObjectId;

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

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  orgId = (await Organization.create({ slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD" }))._id;
});

describe("programme impact", () => {
  it("is all zeros and empty lists before there are any homes", async () => {
    expect(await impact()).toEqual({
      totals: { homes: 0, children: 0, homes_reporting: 0, countries: 0, awaiting_funding: 0 }, places: [], stories: [],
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
    expect(d.totals).toEqual({ homes: 3, children: 34, homes_reporting: 2, countries: 2, awaiting_funding: 3 });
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
