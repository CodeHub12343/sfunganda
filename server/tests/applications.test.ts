import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { COOKIE_NAME, createSession } from "../src/auth/sessions.js";
import {
  AuditLog, Organization, OrphanageApplication, OutboxEvent, RoleAssignment, User,
} from "../src/models/index.js";
import { startApplication } from "../src/services/applications.js";
import { getObject } from "../src/services/storage.js";
import { clearTenantCache } from "../src/services/tenancy.js";
import { ORG_CHECKS } from "../../shared/schemas/applications.js";

const app = buildApp();
const HEADERS = {
  "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!,
  origin: "http://localhost:3000",
};
type Method = "get" | "post" | "put" | "patch" | "delete";
let ip = 0;
let orgId: mongoose.Types.ObjectId;
let reviewer: string;
let director: string;

const call = (method: Method, path: string) => {
  ip++; // a fresh address keeps the rate limiters out of the way
  return request(app)[method](`/v1${path}`).set(HEADERS).set("x-forwarded-for", `10.1.${ip >> 8}.${ip & 255}`);
};
const mine = (t: string, method: Method, path = "") =>
  call(method, `/applications/me${path}`).set("authorization", `Bearer ${t}`);
const admin = (cookie: string, method: Method, path: string) =>
  call(method, `/admin/applications${path}`).set("cookie", cookie);

async function staff(role: string, organization_id = orgId): Promise<string> {
  const user = await User.create({
    organization_id, email: `${new mongoose.Types.ObjectId()}@test.local`,
    display_name: `Test ${role}`, status: "active",
  });
  await RoleAssignment.create({
    organization_id, user_id: user._id, role, scope_type: "organization", granted_by: user._id,
  });
  const s = await createSession({ organization_id, user_id: user._id, mfa_verified: true, user_agent: "", ip: "" });
  return `${COOKIE_NAME}=${s.token}`;
}

const PDF = Buffer.from("%PDF-1.4 PRIVATE-REGISTRATION-TEXT %%EOF");
const upload = (t: string, kind = "registration", body = PDF, name = "Registration.pdf") =>
  mine(t, "post", `/documents/${kind}`)
    .set("content-type", "application/octet-stream")
    .set("x-file-name", encodeURIComponent(name))
    .send(body);

const SECTIONS = (consent: boolean) => ({
  organisation: { region: "Central", address: "SECRET ROAD 1", registration_number: "REG-9", email: "home@test.local", phone: "+256700" },
  representative: { role: "Director", phone: "+256701", id_document_type: "Passport" },
  children: { children_supported: 12, age_groups: "4-15", living_arrangements: "SECRET LIVING", education: "x", healthcare: "SECRET HEALTH", food_and_nutrition: "x", welfare_challenges: "x" },
  finance: { funding_sources: "SECRET FUNDS", monthly_expenses_cents: 100, monthly_income_cents: 50, challenges: "x" },
  facilities: { land: "x", buildings: "x" },
  plan: { title: "Poultry unit", category: "Poultry & livestock", timeline: "6 months", opportunity: "Eggs for the market", required_resources: "x", startup_cents: 1, operating_cents: 1, projected_revenue_cents: 1, child_impact: "x", long_term_strategy: "x" },
  agreement: { requested_cents: 500000, use_of_funds: "x", milestones: "x", commits_to_reports: true, commits_to_programme: true, commits_to_pay_it_forward: true, consents_to_public_listing: consent },
});

/** A complete, submitted application. Identity approval has its own tests. */
async function submitted(name = "Hope Home", consent = true) {
  const a = await startApplication({
    organization_id: orgId, organisation_name: name, country: "Uganda",
    representative_email: "grace@test.local", representative_name: "Grace Nakato",
  });
  await OrphanageApplication.updateOne({ _id: a.application_id }, { $set: { identity_verified: true } });
  await mine(a.access_token, "patch").send(SECTIONS(consent)).expect(200);
  await upload(a.access_token).expect(201);
  await mine(a.access_token, "post", "/submit").send({}).expect(200);
  return { id: a.application_id, token: a.access_token };
}
const detail = async (id: string, who = director) =>
  (await admin(who, "get", `/${id}`).expect(200)).body.data;
const act = async (who: string, id: string, method: Method, path: string, body: object = {}) =>
  admin(who, method, `/${id}${path}`).send({ version: (await detail(id)).version, ...body });
const decide = (who: string, id: string, decision: string) =>
  act(who, id, "post", "/decision", { decision, note: `note for ${decision}` });
async function passChecks(id: string) {
  for (const k of ORG_CHECKS) await act(reviewer, id, "put", `/org-checks/${k}`, { passed: true }).then((r) => expect(r.status).toBe(200));
}
async function published(name?: string) {
  const a = await submitted(name);
  expect((await decide(reviewer, a.id, "start_review")).status).toBe(200);
  await passChecks(a.id);
  expect((await act(director, a.id, "post", "/org-verified", { verified: true })).status).toBe(200);
  expect((await decide(director, a.id, "approve")).status).toBe(200);
  expect((await decide(director, a.id, "mark_awaiting_funding")).status).toBe(200);
  expect((await act(director, a.id, "post", "/publish")).status).toBe(200);
  return a;
}
const lineup = async () => (await call("get", "/applications/lineup").expect(200)).body.data.items;

beforeAll(async () => {
  await startTestDB();
  await OrphanageApplication.init();
});
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  const org = await Organization.create({ slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD" });
  orgId = org._id;
  reviewer = await staff("project_manager");
  director = await staff("director");
});

describe("application review", () => {
  it("lets staff list and open an application that is mostly empty", async () => {
    const a = await startApplication({
      organization_id: orgId, organisation_name: "Empty Home", country: "Uganda",
      representative_email: "e@test.local", representative_name: "E",
    });
    await OrphanageApplication.updateOne({ reference: a.reference }, { $set: { status: "submitted", submitted_at: new Date() } });
    await admin(director, "get", "").expect(200);
    expect(await detail(a.application_id)).toMatchObject({ finance: {}, plan: {}, agreement: {} });
  });

  it("goes from submission to the public lineup, leaking nothing private", async () => {
    const a = await published();
    const items = await lineup();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ slug: "hope-home", queue_position: 1, org_verified: true, status: "awaiting_funding" });
    const profile = await call("get", "/applications/lineup/hope-home").expect(200);
    expect(JSON.stringify([items, profile.body])).not.toMatch(/SECRET|REG-9|Grace|test\.local|Registration|\+256/);

    const mails = await OutboxEvent.find({ topic: "mail.application_update" }).lean();
    expect(mails.map((m) => (m.payload as { update: string }).update)).toEqual([
      "submitted", "approved", "awaiting_funding", "published",
    ]);
    expect(await OutboxEvent.countDocuments({ topic: "notify.application_submitted" })).toBe(1);
    expect(await AuditLog.countDocuments({ entity_id: new mongoose.Types.ObjectId(a.id), action: "application.published" })).toBe(1);
    expect((await mine(a.token, "get")).body.data.public_slug).toBe("hope-home");
  });

  it("does not approve before both verifications, or by the person who reviewed it", async () => {
    const a = await submitted();
    await decide(director, a.id, "start_review");
    expect((await decide(director, a.id, "approve")).status).toBe(403);
    const second = await staff("founder");
    expect((await decide(second, a.id, "approve")).status).toBe(409);
    // Not every check has passed yet.
    expect((await act(second, a.id, "post", "/org-verified", { verified: true })).status).toBe(409);
    await passChecks(a.id);
    expect((await act(reviewer, a.id, "post", "/org-verified", { verified: true })).status).toBe(403);
    expect((await act(second, a.id, "post", "/org-verified", { verified: true })).status).toBe(200);
    await OrphanageApplication.updateOne({ _id: a.id }, { $set: { identity_verified: false } });
    expect((await decide(second, a.id, "approve")).status).toBe(409);
    await OrphanageApplication.updateOne({ _id: a.id }, { $set: { identity_verified: true } });
    expect((await decide(second, a.id, "approve")).status).toBe(200);
  });

  it("refuses to publish without consent, and before funding status", async () => {
    const a = await submitted("Quiet Home", false);
    await OrphanageApplication.updateOne({ _id: a.id }, { $set: { org_verified: true, status: "awaiting_funding" } });
    expect((await act(director, a.id, "post", "/publish")).status).toBe(409);
    await mine(a.token, "put", "/public-listing").send({ consent: true }).expect(200);
    expect((await act(reviewer, a.id, "post", "/publish")).status).toBe(403);
    await OrphanageApplication.updateOne({ _id: a.id }, { $set: { status: "approved" } });
    expect((await act(director, a.id, "post", "/publish")).status).toBe(409);
    expect(await lineup()).toHaveLength(0);
  });

  it("hides a home when consent is withdrawn or a check is undone", async () => {
    const a = await published("First Home");
    const b = await published("Second Home");
    expect((await lineup()).map((i: { queue_position: number }) => i.queue_position)).toEqual([1, 2]);
    await mine(a.token, "put", "/public-listing").send({ consent: false }).expect(200);
    expect(await lineup()).toMatchObject([{ slug: "second-home", queue_position: 1 }]);
    await call("get", "/applications/lineup/first-home").expect(404);

    // A project manager may not undo a confirmed verification.
    expect((await act(reviewer, b.id, "put", "/org-checks/address", { passed: false })).status).toBe(403);
    expect((await act(director, b.id, "put", "/org-checks/address", { passed: false })).status).toBe(200);
    expect(await detail(b.id)).toMatchObject({ org_verified: false, public_listing: false });
    expect(await lineup()).toHaveLength(0);
  });

  it("reorders the lineup and keeps positions unique", async () => {
    await published("A Home");
    await published("B Home");
    const c = await published("C Home");
    expect((await act(director, c.id, "post", "/publish", { position: 1 })).status).toBe(200);
    const order = (await lineup()).map((i: { slug: string; queue_position: number }) => [i.slug, i.queue_position]);
    expect(order).toEqual([["c-home", 1], ["a-home", 2], ["b-home", 3]]);
    expect(await OutboxEvent.countDocuments({ "payload.update": "published" })).toBe(3);
    // The same name gets its own address.
    await published("A Home");
    expect(new Set((await lineup()).map((i: { slug: string }) => i.slug)).size).toBe(4);
  });

  it("lets the applicant answer a question, and rechecks changed details", async () => {
    const a = await submitted();
    await passChecks(a.id);
    expect((await act(director, a.id, "post", "/org-verified", { verified: true })).status).toBe(200);
    expect((await admin(reviewer, "post", `/${a.id}/notes`).send({ note: "INTERNAL ONLY" })).status).toBe(200);
    await decide(reviewer, a.id, "request_information");

    const view = (await mine(a.token, "get")).body.data;
    expect(JSON.stringify(view)).toContain("note for request_information");
    expect(JSON.stringify(view)).not.toMatch(/INTERNAL ONLY|org_check/);

    await mine(a.token, "patch").send({ organisation: { address: "SECRET ROAD 1" } }).expect(200);
    expect((await detail(a.id)).org_verified).toBe(true);
    await mine(a.token, "patch").send({ organisation: { address: "New Road" } }).expect(200);
    expect(await detail(a.id)).toMatchObject({ org_verified: false, org_checks: {} });
    await mine(a.token, "post", "/submit").send({ message: "We moved house" }).expect(200);
    const d = await detail(a.id);
    expect(d.status).toBe("submitted");
    expect(d.events.at(-1)).toMatchObject({ action: "resubmitted", note: "We moved house", by: null });
  });

  it("rejects a stale decision", async () => {
    const a = await submitted();
    const { version } = await detail(a.id);
    await decide(reviewer, a.id, "start_review");
    await admin(director, "post", `/${a.id}/decision`).send({ decision: "reject", note: "x", version }).expect(409);
  });
});

describe("application documents", () => {
  it("stores files encrypted and audits every staff view", async () => {
    const a = await submitted();
    const stored = (await OrphanageApplication.findById(a.id).lean())!.documents[0]!;
    expect((await getObject(stored.bucket, stored.key))!.includes("PRIVATE-REGISTRATION")).toBe(false);
    const d = await detail(a.id);
    expect(JSON.stringify(d.documents)).not.toMatch(/bucket|"key"|"iv"|"tag"/);

    const file = await admin(reviewer, "get", `/${a.id}/documents/${stored.id}`).buffer(true).expect(200);
    expect(file.headers["content-type"]).toContain("application/pdf");
    expect(file.headers["content-disposition"]).toContain("attachment");
    expect(Buffer.from(file.body).equals(PDF)).toBe(true);
    expect(await AuditLog.countDocuments({ action: "application.document_viewed" })).toBe(1);

    await admin(await staff("field_member"), "get", `/${a.id}/documents/${stored.id}`).expect(403);
    // Locked once submitted.
    await upload(a.token).expect(409);
    await mine(a.token, "delete", `/documents/${stored.id}`).expect(409);
  });

  it("accepts only real, small documents and strips photo locations", async () => {
    const { access_token: t, application_id } = await startApplication({
      organization_id: orgId, organisation_name: "H", country: "Uganda",
      representative_email: "g@test.local", representative_name: "G",
    });
    expect((await mine(t, "get")).body.data.blockers.fields["documents.registration"]).toBe("required");
    await upload(t, "registration", Buffer.from("<html><script>alert(1)</script></html>")).expect(400);
    await upload(t, "registration", Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(50)])).expect(400);
    await upload(t, "registration", Buffer.concat([PDF, Buffer.alloc(4_000_001)])).expect(400);
    await upload(t, "passport").expect(400);
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 12]), Buffer.from("GPS-SECRET"),
      Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0]), Buffer.alloc(40, 3), Buffer.from([0xff, 0xd9]),
    ]);
    const up = await upload(t, "facilities", jpeg, "../év\"il.jpg").expect(201);
    const [doc] = up.body.data.documents;
    expect(doc.byte_size).toBe(jpeg.length - 14);
    expect(doc.filename).not.toMatch(/["/\\]/);
    const kept = (await OrphanageApplication.findById(application_id).lean())!.documents[0]!;
    await mine(t, "delete", `/documents/${doc.id}`).expect(200);
    expect(await getObject(kept.bucket, kept.key)).toBeNull();
  });

  it("keeps organisations apart", async () => {
    const a = await submitted();
    const other = await Organization.create({ slug: "o2", name: "O2", public_id_prefix: "O2", base_currency: "USD" });
    const outsider = await staff("founder", other._id);
    await admin(outsider, "get", `/${a.id}`).expect(404);
    await admin(outsider, "post", `/${a.id}/publish`).send({ version: 0 }).expect(404);
  });
});
