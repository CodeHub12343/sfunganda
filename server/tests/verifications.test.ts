import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { COOKIE_NAME, createSession } from "../src/auth/sessions.js";
import {
  AuditLog,
  Organization,
  OrphanageApplication,
  OutboxEvent,
  RoleAssignment,
  User,
  VerificationRecord,
} from "../src/models/index.js";
import { startApplication } from "../src/services/applications.js";
import { purgeVerifications } from "../src/services/verifications.js";
import { getObject } from "../src/services/storage.js";
import { clearTenantCache } from "../src/services/tenancy.js";

const app = buildApp();
const HEADERS = {
  "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!,
  origin: "http://localhost:3000",
};
let ip = 0;
let orgId: mongoose.Types.ObjectId;
let token: string;

/** Smallest byte sequence our header parser accepts as a JPEG of this size. */
function jpeg(w = 1200, h = 800, seed = 1): Buffer {
  const sof = Buffer.from([0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]);
  const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 12]), Buffer.from("GPS-SECRET")]);
  const sos = Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), exif, sof, sos, Buffer.alloc(64, seed), Buffer.from([0xff, 0xd9])]);
}

async function staff(role: string, mfa_verified = true, organization_id = orgId): Promise<string> {
  const user = await User.create({
    organization_id,
    email: `${new mongoose.Types.ObjectId()}@test.local`,
    display_name: `Test ${role}`,
    status: "active",
  });
  await RoleAssignment.create({
    organization_id, user_id: user._id, role, scope_type: "organization", granted_by: user._id,
  });
  const s = await createSession({ organization_id, user_id: user._id, mfa_verified, user_agent: "", ip: "" });
  return `${COOKIE_NAME}=${s.token}`;
}

const call = (method: "get" | "post" | "put" | "patch", path: string) => {
  // A fresh address each time keeps the rate limiters out of the way.
  ip++;
  return request(app)[method](`/v1${path}`).set(HEADERS).set("x-forwarded-for", `10.0.${ip >> 8}.${ip & 255}`);
};
const mine = (method: "get" | "post" | "put" | "patch", path = "", t = token) =>
  call(method, `/applications/me${path}`).set("authorization", `Bearer ${t}`);
const admin = (method: "get" | "post", path: string, cookie: string) =>
  call(method, `/admin/verifications${path}`).set("cookie", cookie);

const START = {
  consent: true, document_type: "National ID", document_country: "Uganda", date_of_birth: "1985-04-12",
};
const KINDS = ["id_front", "id_back", "selfie_front", "selfie_left", "selfie_right"];
const CHECKS = {
  document_genuine: true, document_in_date: true, name_matches: true,
  birth_date_matches: true, face_matches: true, selfies_live: true,
};
const upload = (kind: string, body = jpeg(), t = token, source = "camera") =>
  mine("put", `/verification/images/${kind}?source=${source}`, t).set("content-type", "image/jpeg").send(body);

async function submitCheck(t = token) {
  await mine("post", "/verification", t).send(START).expect(201);
  for (const [i, k] of KINDS.entries()) await upload(k, jpeg(1200, 800, i + 1), t).expect(200);
  await mine("post", "/verification/submit", t).send({}).expect(200);
  return (await VerificationRecord.findOne({ open: true, result: "processing" }).sort({ started_at: -1 }).lean())!;
}
const newApplicant = async (n = "Grace Nakato") =>
  (await startApplication({
    organization_id: orgId, organisation_name: "Hope Home", country: "Uganda",
    representative_email: "grace@test.local", representative_name: n,
  })).access_token;

beforeAll(async () => {
  await startTestDB();
  await Promise.all([VerificationRecord.init(), OrphanageApplication.init()]);
});
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  const org = await Organization.create({
    slug: "sfu", name: "SFU", public_id_prefix: "SFU", base_currency: "USD",
  });
  orgId = org._id;
  token = await newApplicant();
});

describe("identity verification", () => {
  it("runs from capture to approval, and only approval verifies the applicant", async () => {
    expect((await mine("get", "/verification")).body.data.state).toBe("not_started");
    const rec = await submitCheck();
    expect((await mine("get")).body.data.identity_verified).toBe(false);

    const director = await staff("director");
    const list = await admin("get", "?result=processing", director).expect(200);
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.counts.processing).toBe(1);

    const detail = (await admin("get", `/${rec._id}`, director).expect(200)).body.data;
    expect(detail).toMatchObject({ person_name: "Grace Nakato", date_of_birth: "1985-04-12", can_decide: true });
    expect(JSON.stringify(detail)).not.toMatch(/fingerprint|"key"|bucket/);

    // Every check must be ticked.
    await admin("post", `/${rec._id}/decision`, director)
      .send({ decision: "approve", version: detail.version, checklist: { ...CHECKS, face_matches: false } })
      .expect(400);
    const done = await admin("post", `/${rec._id}/decision`, director)
      .send({ decision: "approve", version: detail.version, checklist: CHECKS })
      .expect(200);
    expect(done.body.data.result).toBe("verified");

    const view = (await mine("get")).body.data;
    expect(view.identity_verified).toBe(true);
    expect(view.blockers.identity_outstanding).toBe(false);
    expect(await AuditLog.countDocuments({ action: "verification.approve" })).toBe(1);
    expect(await OutboxEvent.countDocuments({ topic: "mail.verification_outcome" })).toBe(1);

    // A second decision, and changing the verified name, are both refused.
    await admin("post", `/${rec._id}/decision`, director)
      .send({ decision: "decline", version: done.body.data.version, reason: "other", message: "x" })
      .expect(409);
    await mine("patch").send({ representative: { full_name: "Someone Else" } }).expect(409);
    await mine("patch").send({ representative: { full_name: "Grace Nakato", role: "Director" } }).expect(200);
  });

  it("stores photos encrypted, strips metadata, and audits each staff view", async () => {
    const rec = await submitCheck();
    const image = rec.images.id_front!;
    const stored = (await getObject(image.bucket, image.key))!;
    expect(stored.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(false);
    expect(JSON.stringify(rec)).not.toContain("1985-04-12");

    const res = await admin("get", `/${rec._id}/images/id_front`, await staff("founder")).expect(200);
    expect(res.headers["content-type"]).toContain("image/jpeg");
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(res.body.subarray(0, 2).equals(Buffer.from([0xff, 0xd8]))).toBe(true);
    expect(res.body.includes(Buffer.from("GPS-SECRET"))).toBe(false);
    expect(await AuditLog.countDocuments({ action: "verification.image_viewed" })).toBe(1);
  });

  it("refuses everyone who should not see or decide a check", async () => {
    const rec = await submitCheck();
    const other = await Organization.create({
      slug: "other", name: "Other", public_id_prefix: "OTH", base_currency: "USD",
    });
    const cases: [string, number][] = [
      [await staff("project_manager"), 403],
      [await staff("finance_manager"), 403],
      [await staff("director", false), 401],
      [await staff("director", true, other._id), 404],
      ["", 401],
    ];
    for (const [cookie, status] of cases) {
      const got = await admin("get", `/${rec._id}/images/id_front`, cookie);
      expect(got.status).toBe(status);
      const decided = await admin("post", `/${rec._id}/decision`, cookie)
        .send({ decision: "approve", version: rec.version, checklist: CHECKS });
      expect(decided.status).toBe(status);
    }
    // Same request, right person: proves the refusals above are about access.
    await admin("get", `/${rec._id}/images/id_front`, await staff("director")).expect(200);
    expect(await OrphanageApplication.countDocuments({ identity_verified: true })).toBe(0);
    expect((await VerificationRecord.findById(rec._id).lean())!.result).toBe("processing");
  });

  it("rejects bad photos, missing photos and missing consent", async () => {
    await mine("post", "/verification").send({ ...START, consent: false }).expect(400);
    await mine("post", "/verification").send({ ...START, date_of_birth: "2020-02-31" }).expect(400);
    await upload("id_front").expect(409);
    await mine("post", "/verification").send(START).expect(201);
    await upload("id_front", Buffer.from("<html>not an image, really</html>")).expect(400);
    await upload("id_front", jpeg(300, 200)).expect(400);
    await upload("id_front", Buffer.concat([jpeg(), Buffer.alloc(7 * 1024 * 1024)])).expect(400);
    await upload("other").expect(400);
    await upload("id_front").expect(200);
    const res = await mine("post", "/verification/submit").send({}).expect(400);
    expect(Object.keys(res.body.error.fields)).toEqual(KINDS.slice(1));
  });

  it("does not need a second side for a passport, and drops ID photos when the type changes", async () => {
    await mine("post", "/verification").send(START).expect(201);
    await upload("id_front").expect(200);
    await upload("selfie_front").expect(200);
    const changed = await mine("post", "/verification").send({ ...START, document_type: "Passport" }).expect(201);
    expect(changed.body.data.captured).toEqual(["selfie_front"]);
    expect(changed.body.data.required).not.toContain("id_back");
    await upload("id_back").expect(400);
  });

  it("supports retake, decline and reopening a declined check", async () => {
    const director = await staff("director");
    const first = await submitCheck();
    await upload("id_front").expect(409); // locked once submitted
    await mine("post", "/verification").send(START).expect(409);
    await admin("post", `/${first._id}/decision`, director)
      .send({ decision: "retake", version: first.version, reason: "photo_unclear" }).expect(400); // needs a message
    await admin("post", `/${first._id}/decision`, director)
      .send({ decision: "retake", version: first.version, reason: "photo_unclear", message: "Too dark", note: "private" })
      .expect(200);
    const seen = (await mine("get", "/verification")).body.data;
    expect(seen).toMatchObject({ state: "retake", message: "Too dark" });
    expect(JSON.stringify(seen)).not.toContain("private");

    const second = await submitCheck();
    expect(second.attempt).toBe(2);
    const declined = await admin("post", `/${second._id}/decision`, director)
      .send({ decision: "decline", version: second.version, reason: "face_mismatch", message: "No match" }).expect(200);
    await mine("post", "/verification").send(START).expect(409);
    await admin("post", `/${second._id}/decision`, director)
      .send({ decision: "retake", version: declined.body.data.version, reason: "other", message: "Try again" }).expect(200);
    await mine("post", "/verification").send(START).expect(201);
  });

  it("saves a cleared email, and approves a name typed with stray spaces", async () => {
    await mine("patch")
      .send({ organisation: { email: "" }, representative: { email: "", full_name: "  Grace A. Nakato " } })
      .expect(200);
    const rec = await submitCheck();
    await admin("post", `/${rec._id}/decision`, await staff("director"))
      .send({ decision: "approve", version: rec.version, checklist: CHECKS }).expect(200);
    expect((await mine("get")).body.data.identity_verified).toBe(true);
  });

  it("only lets one of two simultaneous decisions through", async () => {
    const rec = await submitCheck();
    const [a, b] = [await staff("director"), await staff("founder")];
    const res = await Promise.all([
      admin("post", `/${rec._id}/decision`, a).send({ decision: "approve", version: rec.version, checklist: CHECKS }),
      admin("post", `/${rec._id}/decision`, b).send({ decision: "decline", version: rec.version, reason: "other", message: "x" }),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("flags a photo reused on another application and a selfie from a file", async () => {
    await submitCheck();
    const t2 = await newApplicant("Another Person");
    await mine("post", "/verification", t2).send(START).expect(201);
    for (const [i, k] of KINDS.entries()) await upload(k, jpeg(1200, 800, i + 1), t2, "upload").expect(200);
    await mine("post", "/verification/submit", t2).send({}).expect(200);
    const rec = (await VerificationRecord.findOne({ person_name: "Another Person" }).lean())!;
    const d = await admin("get", `/${rec._id}`, await staff("director")).expect(200);
    const text = d.body.data.signals.map((s: { text: string }) => s.text).join(" ");
    expect(text).toMatch(/same photo/);
    expect(text).toMatch(/uploaded from a file/);
  });

  it("deletes photos and birth date after retention, but never while awaiting review", async () => {
    const rec = await submitCheck();
    const later = new Date(Date.now() + 31 * 24 * 3600_000);
    expect(await purgeVerifications(later)).toBe(0);
    const director = await staff("director");
    await admin("post", `/${rec._id}/decision`, director)
      .send({ decision: "approve", version: rec.version, checklist: CHECKS }).expect(200);
    expect(await purgeVerifications()).toBe(0);
    expect(await purgeVerifications(later)).toBe(1);
    expect(await getObject(rec.images.id_front!.bucket, rec.images.id_front!.key)).toBeNull();
    const after = (await VerificationRecord.findById(rec._id).lean())!;
    expect(after).toMatchObject({ result: "verified", date_of_birth: null, images: {} });
    expect((await mine("get")).body.data.identity_verified).toBe(true);

    // An abandoned check expires and can be started again.
    const t2 = await newApplicant("B");
    await mine("post", "/verification", t2).send(START).expect(201);
    await purgeVerifications(later);
    expect((await mine("get", "/verification", t2)).body.data.state).toBe("expired");
    await mine("post", "/verification", t2).send(START).expect(201);
  });
});
