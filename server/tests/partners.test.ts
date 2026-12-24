import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { COOKIE_NAME, createSession } from "../src/auth/sessions.js";
import {
  AssistanceRequest, AuditLog, Organization, OrphanageApplication, OutboxEvent, Partner,
  PartnerAchievement, PartnerMilestone, PartnerReport, RoleAssignment, User,
} from "../src/models/index.js";
import { startApplication } from "../src/services/applications.js";
import { getObject } from "../src/services/storage.js";
import { clearTenantCache } from "../src/services/tenancy.js";
import { currentPeriod, isPastDue, nextPeriod, periodsSince, reportDue } from "../../shared/schemas/partners.js";

const app = buildApp();
const HEADERS = { "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!, origin: "http://localhost:3000" };
type Method = "get" | "post" | "put" | "patch" | "delete";
let ip = 0;
let orgId: mongoose.Types.ObjectId;
let director: string;
let reviewer: string;

const call = (method: Method, path: string, cookie = "") => {
  ip++; // a fresh address keeps the rate limiters out of the way
  return request(app)[method](`/v1${path}`).set(HEADERS)
    .set("x-forwarded-for", `10.2.${ip >> 8}.${ip & 255}`).set("cookie", cookie);
};
async function login(user_id: mongoose.Types.ObjectId, organization_id = orgId) {
  const s = await createSession({ organization_id, user_id, mfa_verified: true, user_agent: "", ip: "" });
  return `${COOKIE_NAME}=${s.token}`;
}
async function staff(role: string, organization_id = orgId) {
  const u = await User.create({ organization_id, email: `${new mongoose.Types.ObjectId()}@test.local`, display_name: `Test ${role}`, status: "active" });
  await RoleAssignment.create({ organization_id, user_id: u._id, role, scope_type: "organization", granted_by: u._id });
  return login(u._id, organization_id);
}

const FIRST = "2026-01";
const NOW = currentPeriod();
const invite = (id: string, email: string, who = director) =>
  call("post", `/admin/partners/${id}/logins`, who).send({ email, display_name: "Grace" });
const accept = (link: string) =>
  call("post", "/auth/invite/accept").send({ token: link.split("/").pop(), password: "a-long-test-password" });

async function approvedApplication(name: string) {
  const a = await startApplication({
    organization_id: orgId, organisation_name: name, country: "Uganda",
    representative_email: "grace@test.local", representative_name: "Grace Nakato",
  });
  const slug = name.toLowerCase().replace(/ /g, "-");
  await OrphanageApplication.updateOne({ _id: a.application_id }, { $set: {
    status: "awaiting_funding", identity_verified: true, org_verified: true, public_listing: true,
    public_slug: slug, queue_position: 1, "agreement.consents_to_public_listing": true,
    "children.children_supported": 12, "plan.title": "Poultry unit",
  } });
  return { application_id: a.application_id, slug };
}
/** A home with one signed-in manager, made only through the API. */
async function home(name: string) {
  const { application_id, slug } = await approvedApplication(name);
  const made = await call("post", "/admin/partners", director).send({ application_id, currency: "ugx", first_period: FIRST });
  expect(made.status).toBe(201);
  const id = made.body.data.id as string;
  const email = `${slug}@home.test`;
  const link = (await invite(id, email).expect(201)).body.data.link as string;
  await accept(link).expect(200);
  const user = await User.findOne({ email }).lean();
  return { id, slug, email, cookie: await login(user!._id), application_id };
}
const DATA = {
  income_project_cents: 500_000_00, income_donations_cents: 0, income_other_cents: 0,
  cost_food_cents: 200_000_00, cost_education_cents: 1, cost_health_cents: 1, cost_housing_cents: 1,
  cost_project_cents: 1, cost_other_cents: 0, children_supported: 14, progress: "Sold eggs", problems: "",
};
const send = (cookie: string, period = NOW, data: object = DATA, submit = true) =>
  call("put", `/partner/reports/${period}`, cookie).send({ data, submit });
const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from("JFIF\0"), Buffer.from([1, 1, 0, 0, 1, 0, 1, 0, 0]),
  Buffer.from([0xff, 0xda, 0, 2]), Buffer.from("PRIVATE-PICTURE"), Buffer.from([0xff, 0xd9]),
]);
const photo = (cookie: string, id: string, period = NOW, body = JPEG) =>
  call("put", `/partner/reports/${period}/photos/${id}`, cookie).set("content-type", "application/octet-stream").send(body);
const uuid = () => crypto.randomUUID();
const mine = async (cookie: string) => (await call("get", "/partner", cookie).expect(200)).body.data;
const seen = async (id: string, who = director) => (await call("get", `/admin/partners/${id}`, who).expect(200)).body.data;

beforeAll(async () => {
  await startTestDB();
  await Promise.all([Partner.init(), PartnerReport.init(), RoleAssignment.init(), OrphanageApplication.init()]);
});
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  orgId = (await Organization.create({ slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD" }))._id;
  director = await staff("director");
  reviewer = await staff("project_manager");
});

describe("months", () => {
  it("knows which reports are expected and late", () => {
    const at = new Date("2027-02-10T12:00:00Z");
    expect(periodsSince("2026-11", at)).toEqual(["2027-02", "2027-01", "2026-12", "2026-11"]);
    expect(nextPeriod("2026-12")).toBe("2027-01");
    expect(reportDue("2026-12")).toBe("2027-01-10");
    expect(isPastDue("2027-01", at)).toBe(false);
    expect(isPastDue("2027-01", new Date("2027-02-11T00:00:00Z"))).toBe(true);
  });
});

describe("keeping homes apart", () => {
  it("home A cannot read or change anything of home B", async () => {
    const [a, b] = [await home("Alpha Home"), await home("Beta Home")];
    const pic = uuid();
    await photo(b.cookie, pic).expect(200);
    await send(b.cookie, NOW, { ...DATA, progress: "BETA-SECRET" }).expect(200);
    await call("post", "/partner/requests", b.cookie).send({ kind: "urgent", subject: "BETA-SECRET", message: "BETA-SECRET" }).expect(200);
    await call("post", "/partner/achievements", b.cookie).send({ title: "BETA-SECRET", story: "x", happened_on: "2026-05-01" }).expect(200);
    await call("post", `/admin/partners/${b.id}/milestones`, reviewer).send({ title: "BETA-SECRET" }).expect(200);
    const [report, req, ach, mile] = await Promise.all([
      PartnerReport.findOne({ partner_id: b.id }).lean(), AssistanceRequest.findOne({ partner_id: b.id }).lean(),
      PartnerAchievement.findOne({ partner_id: b.id }).lean(), PartnerMilestone.findOne({ partner_id: b.id }).lean(),
    ]);

    expect(JSON.stringify(await mine(a.cookie))).not.toContain("BETA");
    const tries: [Method, string, object?][] = [
      ["get", `/partner/reports/${NOW}/photos/${pic}`],
      ["delete", `/partner/reports/${NOW}/photos/${pic}`],
      ["put", `/partner/milestones/${mile!._id}`, { status: "ready" }],
      ["post", `/partner/requests/${req!._id}/replies`, { message: "hello" }],
      ["post", `/partner/achievements/${ach!._id}/withdraw`],
    ];
    for (const [m, path, body] of tries) {
      const r = await call(m, path, a.cookie).send(body ?? {});
      expect([path, r.status]).toEqual([path, 404]);
    }
    // Every staff route, and the staff areas of the wider platform.
    const staffTries: [Method, string, object?][] = [
      ["get", "/admin/partners"], ["get", `/admin/partners/${b.id}`],
      ["put", `/admin/partners/${b.id}/status`, { active: false }],
      ["post", `/admin/partners/${b.id}/logins`, { email: "x@x.test", display_name: "x" }],
      ["post", `/admin/partners/${b.id}/reports/${NOW}/review`, { version: 0, approve: true }],
      ["post", `/admin/partners/${a.id}/reports/${NOW}/review`, { version: 0, approve: true }],
      ["get", `/admin/partners/${b.id}/reports/${NOW}/photos/${pic}`],
      ["post", `/admin/partners/${a.id}/achievements/${ach!._id}/decision`, { publish: true }],
      ["get", "/admin/applications"], ["get", `/admin/applications/${b.application_id}`],
      ["get", "/admin/verifications"], ["get", "/admin/users"], ["get", "/audit"],
    ];
    for (const [m, path, body] of staffTries) {
      const r = await call(m, path, a.cookie).send(body ?? {});
      expect([path, r.status]).toEqual([path, 403]);
    }
    // Sending its own report for the same month leaves B's untouched.
    await send(a.cookie).expect(200);
    const after = await PartnerReport.findOne({ partner_id: b.id }).lean();
    expect(after).toEqual(report);
    expect(await PartnerReport.countDocuments()).toBe(2);
  });

  it("staff of another organisation, or with one home's id and another's record, get nothing", async () => {
    const [a, b] = [await home("Alpha Home"), await home("Beta Home")];
    const other = await Organization.create({ slug: "other", name: "Other", public_id_prefix: "OTH", base_currency: "USD" });
    const stranger = await staff("founder", other._id);
    await call("get", `/admin/partners/${a.id}`, stranger).expect(404);
    expect((await call("get", "/admin/partners", stranger).expect(200)).body.data.items).toEqual([]);
    await call("post", `/admin/partners/${b.id}/milestones`, reviewer).send({ title: "x" }).expect(200);
    const m = await PartnerMilestone.findOne({ partner_id: b.id }).lean();
    await call("post", `/admin/partners/${a.id}/milestones/${m!._id}/check`, reviewer).send({ done: true }).expect(404);
    const login_b = (await seen(b.id)).managers[0].id;
    await call("delete", `/admin/partners/${a.id}/logins/${login_b}`, director).expect(404);
  });

  it("needs a login, and stops at once when it is removed or the home is closed", async () => {
    await call("get", "/partner").expect(401);
    await call("get", "/partner", director).expect(403);
    const a = await home("Alpha Home");
    await call("put", `/admin/partners/${a.id}/status`, director).send({ active: false }).expect(200);
    await call("get", "/partner", a.cookie).expect(403);
    await send(a.cookie).expect(403);
    await call("put", `/admin/partners/${a.id}/status`, director).send({ active: true }).expect(200);
    await mine(a.cookie);
    const [m] = (await seen(a.id)).managers;
    await call("delete", `/admin/partners/${a.id}/logins/${m.id}`, director).expect(200);
    await call("get", "/partner", a.cookie).expect(403);
    // The same person can be given access back, without a new password.
    expect((await invite(a.id, a.email).expect(201)).body.data.link).toBeNull();
    await mine(a.cookie);
  });
});

describe("logins", () => {
  it("is set up only from an approved, verified application, once", async () => {
    const { application_id } = await approvedApplication("Alpha Home");
    const make = (who = director) => call("post", "/admin/partners", who).send({ application_id, currency: "UGX", first_period: FIRST });
    expect((await make(reviewer)).status).toBe(403);
    await OrphanageApplication.updateOne({ _id: application_id }, { $set: { org_verified: false } });
    expect((await make()).status).toBe(409);
    await OrphanageApplication.updateOne({ _id: application_id }, { $set: { org_verified: true, status: "under_review" } });
    expect((await make()).status).toBe(409);
    await OrphanageApplication.updateOne({ _id: application_id }, { $set: { status: "approved" } });
    expect((await make()).status).toBe(201);
    expect((await make()).status).toBe(409);
  });

  it("never opens an account that was invited for something else", async () => {
    const [a, b] = [await home("Alpha Home"), await home("Beta Home")];
    const founder = await staff("founder");
    await call("post", "/admin/users/invite", founder).send({ email: "boss@test.local", display_name: "Boss", role: "founder", scope_type: "organization" }).expect(201);
    const before = await User.findOne({ email: "boss@test.local" }).lean();
    expect((await invite(a.id, "boss@test.local")).status).toBe(409);
    expect((await User.findOne({ email: "boss@test.local" }).lean())!.invite_token_hash).toBe(before!.invite_token_hash);
    // An active account elsewhere is not taken over either.
    expect((await invite(a.id, b.email)).status).toBe(409);
    // The ordinary staff invite cannot make a partner login.
    await call("post", "/admin/users/invite", founder).send({ email: "p@test.local", display_name: "P", role: "partner_manager", scope_type: "partner", scope_id: a.id }).expect(400);
  });

  it("can send a fresh link to someone who has not signed up yet", async () => {
    const a = await home("Alpha Home");
    const first = (await invite(a.id, "new@home.test").expect(201)).body.data.link;
    const second = (await invite(a.id, "new@home.test").expect(201)).body.data.link;
    await accept(first).expect(404);
    await accept(second).expect(200);
    expect((await seen(a.id)).managers).toHaveLength(2);
    expect((await invite(a.id, "other@home.test", reviewer)).status).toBe(403);
  });
});

describe("monthly reports", () => {
  it("saves drafts privately, sends once, and goes through review", async () => {
    const a = await home("Alpha Home");
    await send(a.cookie, NOW, { progress: "half done" }, false).expect(200);
    expect((await seen(a.id)).reports).toEqual([]);
    const missing = await send(a.cookie, NOW, { progress: "half done" });
    expect(missing.status).toBe(400);
    expect(missing.body.error.fields).toHaveProperty("cost_food_cents");

    // A lost reply means the phone sends the same thing again.
    const [one, two] = await Promise.all([send(a.cookie), send(a.cookie)]);
    expect([one.status, two.status]).toEqual([200, 200]);
    await send(a.cookie).expect(200);
    expect(await AuditLog.countDocuments({ action: "partner.report_submitted" })).toBe(1);
    expect((await send(a.cookie, NOW, { ...DATA, children_supported: 99 })).status).toBe(409);

    const review = (body: object, who = reviewer) => call("post", `/admin/partners/${a.id}/reports/${NOW}/review`, who).send(body);
    const v1 = (await seen(a.id)).reports[0].version;
    expect((await review({ version: v1, approve: false })).status).toBe(400);
    await review({ version: v1, approve: false, note: "Add the food costs" }).expect(200);
    expect((await mine(a.cookie)).reports[0]).toMatchObject({ status: "changes_requested", review_note: "Add the food costs" });
    await send(a.cookie, NOW, { ...DATA, children_supported: 15 }).expect(200);
    expect((await review({ version: v1, approve: true })).status).toBe(409);
    await review({ version: (await seen(a.id)).reports[0].version, approve: true }).expect(200);
    expect((await mine(a.cookie)).home.children_supported).toBe(15);
    expect((await send(a.cookie, NOW, { ...DATA, children_supported: 1 })).status).toBe(409);
  });

  it("flags late months and refuses months outside the programme", async () => {
    const a = await home("Alpha Home");
    const late = periodsSince(FIRST).filter((p) => isPastDue(p));
    expect((await mine(a.cookie)).overdue).toEqual(late);
    if (late[0]) {
      await send(a.cookie, late[0]).expect(200);
      expect((await call("get", "/admin/partners", reviewer)).body.data.items[0].overdue).toEqual(late.slice(1));
    }
    expect((await send(a.cookie, "2025-12")).status).toBe(400);
    expect((await send(a.cookie, nextPeriod(NOW))).status).toBe(400);
  });

  it("stores photos encrypted, once per retry, and records staff views", async () => {
    const a = await home("Alpha Home");
    const id = uuid();
    const [x, y] = await Promise.all([photo(a.cookie, id), photo(a.cookie, id)]);
    expect([x.status, y.status]).toEqual([200, 200]);
    const [r] = await PartnerReport.find().lean();
    expect(r!.photos).toHaveLength(1);
    const stored = await getObject(r!.photos[0]!.bucket, r!.photos[0]!.key);
    expect(stored!.toString("latin1")).not.toContain("PRIVATE-PICTURE");
    const own = await call("get", `/partner/reports/${NOW}/photos/${id}`, a.cookie).expect(200);
    expect(own.body.toString("latin1")).toContain("PRIVATE-PICTURE");

    const path = `/admin/partners/${a.id}/reports/${NOW}/photos/${id}`;
    await call("get", path, reviewer).expect(404); // not sent yet
    await send(a.cookie).expect(200);
    await call("get", path, reviewer).expect(200);
    expect(await AuditLog.countDocuments({ action: "partner.photo_viewed" })).toBe(1);
    expect((await photo(a.cookie, uuid())).status).toBe(409);
    expect((await photo(a.cookie, uuid(), FIRST, Buffer.from("%PDF-1.4 no"))).status).toBe(400);
    for (let i = 0; i < 8; i++) await photo(a.cookie, uuid(), FIRST).expect(200);
    expect((await photo(a.cookie, uuid(), FIRST)).status).toBe(409);
    // Storage details never leave the server.
    expect(JSON.stringify(await mine(a.cookie))).not.toMatch(/"(kid|iv|tag|bucket|key)"/);
  });
});

describe("milestones, messages and achievements", () => {
  it("lets a home report progress, but only staff mark a milestone done", async () => {
    const a = await home("Alpha Home");
    await call("post", `/admin/partners/${a.id}/milestones`, reviewer).send({ title: "Build coop", due_on: "2026-12-31" }).expect(200);
    const { id } = (await mine(a.cookie)).milestones[0];
    await call("put", `/partner/milestones/${id}`, a.cookie).send({ status: "done" }).expect(400);
    await call("put", `/partner/milestones/${id}`, a.cookie).send({ status: "ready", note: "Finished" }).expect(200);
    await call("delete", `/admin/partners/${a.id}/milestones/${id}`, reviewer).expect(409);
    await call("post", `/admin/partners/${a.id}/milestones/${id}/check`, reviewer).send({ done: true }).expect(200);
    expect((await mine(a.cookie)).milestones[0].status).toBe("done");
    await call("put", `/partner/milestones/${id}`, a.cookie).send({ status: "ready" }).expect(404);
  });

  it("carries a conversation both ways, without naming staff to the home", async () => {
    const a = await home("Alpha Home");
    await call("post", "/partner/requests", a.cookie).send({ kind: "urgent", subject: "Water pump", message: "It broke" }).expect(200);
    const { id } = (await seen(a.id)).requests[0];
    expect((await call("get", "/admin/partners", reviewer)).body.data.items[0]).toMatchObject({ open_requests: 1, urgent: true });
    await call("post", `/admin/partners/${a.id}/requests/${id}/replies`, reviewer).send({ message: "We will call you" }).expect(200);
    await call("put", `/admin/partners/${a.id}/requests/${id}`, reviewer).send({ closed: true }).expect(200);
    const view = await mine(a.cookie);
    expect(view.requests[0]).toMatchObject({ closed: true });
    expect(JSON.stringify(view)).not.toContain("Test project_manager");
    await call("post", `/partner/requests/${id}/replies`, a.cookie).send({ message: "Still broken" }).expect(200);
    expect((await mine(a.cookie)).requests[0].closed).toBe(false);
    const mails = await OutboxEvent.find({ topic: "mail.partner_update" }).lean();
    expect(mails.map((m) => (m.payload as { to: string }).to)).toEqual([a.email]);
  });

  it("shows an achievement publicly only after a director approves it", async () => {
    const a = await home("Alpha Home");
    const page = async () => (await call("get", `/applications/lineup/${a.slug}`)).body;
    await call("post", "/partner/achievements", a.cookie).send({ title: "First harvest", story: "200 eggs", happened_on: "2026-06-01" }).expect(200);
    expect((await page()).data.achievements).toEqual([]);
    const { id } = (await seen(a.id)).achievements[0];
    const decide = (who: string, body: object) => call("post", `/admin/partners/${a.id}/achievements/${id}/decision`, who).send(body);
    expect((await decide(reviewer, { publish: true })).status).toBe(403);
    await decide(director, { publish: true }).expect(200);
    expect((await page()).data.achievements).toEqual([{ title: "First harvest", story: "200 eggs", happened_on: "2026-06-01" }]);
    await call("post", `/partner/achievements/${id}/withdraw`, a.cookie).expect(200);
    expect((await page()).data.achievements).toEqual([]);
    // The home can also leave the lineup from its dashboard.
    await call("put", "/partner/public-listing", a.cookie).send({ consent: false }).expect(200);
    expect((await page()).error.code).toBe("not_found");
  });
});
