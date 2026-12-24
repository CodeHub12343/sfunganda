import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";

const mails: { to: string; subject: string; text: string }[] = [];
let mailDown = false;
vi.mock("../src/mail/index.js", async (original) => ({
  ...(await original<object>()),
  sendMail: async (m: { to: string; subject: string; text: string }) => {
    if (mailDown) throw new Error("mail server down");
    mails.push(m);
  },
}));

import { buildApp } from "../src/app.js";
import { hashPassword } from "../src/auth/passwords.js";
import { COOKIE_NAME, createSession } from "../src/auth/sessions.js";
import { AuditLog, Organization, OrphanageApplication, OutboxEvent, User } from "../src/models/index.js";
import { deliverAccessMail } from "../src/services/accessMail.js";
import { startApplication } from "../src/services/applications.js";
import { clearTenantCache } from "../src/services/tenancy.js";

const app = buildApp();
const HEADERS = { "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!, origin: "http://localhost:3000" };
const OLD = "old-password-123";
const NEW = "new-password-456";
let ip = 0;
let orgId: mongoose.Types.ObjectId;

const call = (method: "get" | "post" | "patch", path: string) => {
  ip++;
  return request(app)[method](`/v1${path}`).set(HEADERS).set("x-forwarded-for", `10.2.${ip >> 8}.${ip & 255}`);
};
const forgot = async (email: string) => {
  const r = await call("post", "/auth/password/forgot").send({ email }).expect(202);
  await deliverAccessMail();
  return r.body;
};
const askLink = async (email: string) => {
  const r = await call("post", "/applications/link").send({ email }).expect(202);
  await deliverAccessMail();
  return r.body;
};
const tokens = (path: string, text = mails.at(-1)!.text) => [...text.matchAll(new RegExp(`${path}#(\\S+)`, "g"))].map((m) => m[1]!);
const reset = (token: string, password = NEW) => call("post", "/auth/password/reset").send({ token, password });
const open = (token: string, sign_out_others = false) => call("post", "/applications/link/open").send({ token, sign_out_others });
const signIn = (password: string) => call("post", "/auth/sign-in").send({ email: "home@test.local", password });
const me = (t: string) => call("get", "/applications/me").set("authorization", `Bearer ${t}`);

const account = async (o: object = {}) =>
  User.create({ organization_id: orgId, email: "home@test.local", display_name: "Home", status: "active", password_hash: await hashPassword(OLD), ...o });
const apply = (name = "Home A", representative_email = "rep@test.local") =>
  startApplication({ organization_id: orgId, organisation_name: name, country: "Uganda", representative_email, representative_name: "Rep" });

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  mails.length = 0;
  mailDown = false;
  orgId = (await Organization.create({ slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD" }))._id;
});

describe("forgotten password", () => {
  it("sets a new password once, signs every device out and tells the owner", async () => {
    const user = await account();
    const s = await createSession({ organization_id: orgId, user_id: user._id, mfa_verified: true, user_agent: "", ip: "" });
    await forgot("Home@Test.local");
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toBe("home@test.local");
    const [token] = tokens("/reset-password");

    await reset(token!, "short").expect(400);
    await reset(token!).expect(200);
    await deliverAccessMail();
    expect(mails.at(-1)!.subject).toBe("Your password was changed");
    const who = await call("get", "/me").set("cookie", `${COOKIE_NAME}=${s.token}`);
    expect(who.body.data?.user ?? null).toBeNull();
    await signIn(OLD).expect(401);
    await signIn(NEW).expect(200);
    await reset(token!, "another-password-9").expect(404);
    expect(await AuditLog.countDocuments({ action: "auth.password_reset" })).toBe(1);
  });

  it("answers the same for an unknown, suspended or invited account, and mails nobody", async () => {
    await account({ status: "suspended" });
    await account({ email: "invited@test.local", status: "pending", password_hash: null });
    const answers = [];
    for (const e of ["nobody@test.local", "home@test.local", "invited@test.local"]) answers.push(await forgot(e));
    expect(new Set(answers.map((a) => JSON.stringify(a.data))).size).toBe(1);
    expect(mails).toHaveLength(0);
  });

  it("refuses an old link, a suspended account, and a second email straight away", async () => {
    const user = await account();
    await forgot("home@test.local");
    await forgot("home@test.local");
    expect(mails).toHaveLength(1);
    const [token] = tokens("/reset-password");
    await User.updateOne({ _id: user._id }, { status: "suspended" });
    await reset(token!).expect(404);
    await User.updateOne({ _id: user._id }, { status: "active", reset_expires_at: new Date(Date.now() - 1000) });
    await reset(token!).expect(404);
    await signIn(OLD).expect(200);
  });

  it("still asks for the second step after a reset", async () => {
    await account({ mfa_secret: "JBSWY3DPEHPK3PXP", mfa_enrolled_at: new Date() });
    await forgot("home@test.local");
    await reset(tokens("/reset-password")[0]!).expect(200);
    expect((await signIn(NEW).expect(200)).body.data.mfa_required).toBe(true);
  });

  it("keeps no usable link in the database, and tries again when mail is down", async () => {
    await account();
    mailDown = true;
    await forgot("home@test.local");
    expect(await OutboxEvent.findOne({ topic: "mail.password_reset" }).lean()).toMatchObject({ status: "pending", attempts: 1 });
    mailDown = false;
    await OutboxEvent.updateMany({}, { available_at: new Date() });
    await deliverAccessMail();
    const [token] = tokens("/reset-password");
    const stored = JSON.stringify([await User.find().lean(), await OutboxEvent.find().lean()]);
    expect(stored).not.toContain(token);
    await reset(token!).expect(200);
  });
});

describe("opening an application on another device", () => {
  it("works beside the first device, and only once per link", async () => {
    const a = await apply();
    await askLink("REP@test.local");
    const [token] = tokens("/apply/open");
    const r = await open(token!).expect(200);
    expect(r.body.data.reference).toBe(a.reference);
    expect((await me(r.body.data.access_token).expect(200)).body.data.reference).toBe(a.reference);
    await me(a.access_token).expect(200);
    await open(token!).expect(404);
    expect(JSON.stringify((await me(a.access_token)).body)).not.toMatch(/token|hash/);
  });

  it("can sign out a lost device", async () => {
    const a = await apply();
    await askLink("rep@test.local");
    const second = (await open(tokens("/apply/open")[0]!)).body.data.access_token;
    await OrphanageApplication.updateOne({}, { link_sent_at: null });
    await askLink("rep@test.local");
    const third = (await open(tokens("/apply/open")[0]!, true).expect(200)).body.data.access_token;
    await me(a.access_token).expect(404);
    await me(second).expect(404);
    await me(third).expect(200);
  });

  it("lists every application of that address, and no one else's", async () => {
    await apply("Home A");
    await apply("Home B");
    await apply("Other Home", "other@test.local");
    await askLink("rep@test.local");
    expect(mails).toHaveLength(1);
    expect(tokens("/apply/open")).toHaveLength(2);
    expect(mails[0]!.text).not.toContain("Other Home");
    const count = mails.length;
    expect(await askLink("nobody@test.local")).toEqual(await askLink("rep@test.local"));
    expect(mails).toHaveLength(count);
  });

  it("follows a corrected email address and cancels links sent to the old one", async () => {
    const a = await apply();
    await askLink("rep@test.local");
    const [old] = tokens("/apply/open");
    await call("patch", "/applications/me").set("authorization", `Bearer ${a.access_token}`)
      .send({ representative: { email: "new@test.local" } }).expect(200);
    await open(old!).expect(404);
    await OrphanageApplication.updateOne({}, { link_sent_at: null });
    await askLink("rep@test.local");
    expect(mails).toHaveLength(1);
    await askLink("new@test.local");
    expect(mails.at(-1)!.to).toBe("new@test.local");
  });

  it("refuses an expired link, and remembers at most five extra devices", async () => {
    const a = await apply();
    await askLink("rep@test.local");
    await OrphanageApplication.updateOne({}, { link_expires_at: new Date(Date.now() - 1000) });
    await open(tokens("/apply/open")[0]!).expect(404);
    const keys: string[] = [];
    for (let i = 0; i < 6; i++) {
      await OrphanageApplication.updateOne({}, { link_sent_at: null });
      await askLink("rep@test.local");
      keys.push((await open(tokens("/apply/open")[0]!)).body.data.access_token);
    }
    await me(keys[0]!).expect(404);
    await me(keys[5]!).expect(200);
    await me(a.access_token).expect(200);
  });
});

it("leaves every other waiting email alone", async () => {
  await OutboxEvent.create({ organization_id: orgId, topic: "mail.invite", payload: { to: "old@test.local" }, available_at: new Date(0) });
  await account();
  await forgot("home@test.local");
  expect(mails.map((m) => m.to)).toEqual(["home@test.local"]);
  expect(await OutboxEvent.findOne({ topic: "mail.invite" }).lean()).toMatchObject({ status: "pending", attempts: 0 });
});
