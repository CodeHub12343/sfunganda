import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "./setup.js";
import mongoose from "mongoose";
import request from "supertest";
import { deflateSync } from "node:zlib";
import { buildApp } from "../src/app.js";
import { COOKIE_NAME, createSession } from "../src/auth/sessions.js";
import { AuditLog, MarketProduct, Organization, RoleAssignment, User } from "../src/models/index.js";
import { getObject } from "../src/services/storage.js";
import { clearTenantCache } from "../src/services/tenancy.js";

const app = buildApp();
const HEADERS = { "x-internal-secret": process.env.INTERNAL_PROXY_SECRET!, origin: "http://localhost:3000" };
type Method = "get" | "post" | "put" | "delete";
let ip = 0;
let orgId: mongoose.Types.ObjectId;
let director: string;
let manager: string;
let finance: string;

const call = (method: Method, path: string, cookie = "") => {
  ip++;
  return request(app)[method](`/v1${path}`).set(HEADERS)
    .set("x-forwarded-for", `10.7.${ip >> 8}.${ip & 255}`).set("cookie", cookie);
};
async function staff(role: string, organization_id = orgId, mfa_verified = true) {
  const u = await User.create({ organization_id, email: `${new mongoose.Types.ObjectId()}@test.local`, display_name: role, status: "active" });
  await RoleAssignment.create({ organization_id, user_id: u._id, role, scope_type: "organization", granted_by: u._id });
  const s = await createSession({ organization_id, user_id: u._id, mfa_verified, user_agent: "", ip: "" });
  return `${COOKIE_NAME}=${s.token}`;
}

/** A real one-pixel-high PNG. */
function png(): Buffer {
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(2, 0); head.writeUInt32BE(1, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head),
    chunk("tEXt", Buffer.from("Comment\0secret-place")), chunk("IDAT", deflateSync(Buffer.alloc(7, 200))), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const SUPPLIER = { name: "Lira Growers", ownership: "local", country: "Uganda", fulfilment: "manual", email: "growers@test.local", phone: "+256-secret" };
const PRODUCT = {
  name: "Robusta Coffee 500g", sku: "cof-500", ownership: "local", description: "Grown in Lira.",
  price_cents: 2500, cost_cents: 1000, supplier_shipping_cents: 300, stock_mode: "counted", stock: 10,
};
const addPhoto = (id: string, who: string, body: Buffer = png()) =>
  call("post", `/admin/marketplace/products/${id}/images`, who).set("content-type", "application/octet-stream").send(body);

async function setup() {
  const category = (await call("post", "/admin/marketplace/categories", manager).send({ name: "Coffee" }).expect(201)).body.data;
  const supplier = (await call("post", "/admin/marketplace/suppliers", manager).send(SUPPLIER).expect(201)).body.data;
  await call("post", `/admin/marketplace/suppliers/${supplier.id}/status`, director).send({ status: "approved" }).expect(200);
  return { category, supplier };
}
async function product(over: Record<string, unknown> = {}, ids?: Awaited<ReturnType<typeof setup>>) {
  const { category, supplier } = ids ?? (await setup());
  const body = { ...PRODUCT, category_id: category.id, supplier_id: supplier.id, ...over };
  const made = await call("post", "/admin/marketplace/products", manager).send(body);
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const p = (await addPhoto(made.body.data.id, manager).expect(201)).body.data;
  return { p, body, category, supplier };
}
const move = (p: { id: string; version: number }, action: string, who: string, note = "") =>
  call("post", `/admin/marketplace/products/${p.id}/status`, who).send({ version: p.version, action, note });
const shop = async (query = "") => (await call("get", `/public/marketplace/products${query}`).expect(200)).body.data;

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(async () => {
  await clearTestDB();
  clearTenantCache();
  orgId = (await Organization.create({ slug: "sarahs", name: "Sarahs", base_currency: "USD", public_id_prefix: "SFU" }))._id as mongoose.Types.ObjectId;
  [director, manager, finance] = [await staff("director"), await staff("project_manager"), await staff("finance_manager")];
  await Promise.all([MarketProduct.init()]);
});

describe("marketplace catalogue", () => {
  it("keeps the wrong people out", async () => {
    const get = (who: string) => call("get", "/admin/marketplace", who);
    expect((await get("")).status).toBe(401);
    expect((await get(await staff("supporter"))).status).not.toBe(200);
    expect((await get(await staff("media_manager"))).status).toBe(403);
    expect((await get(await staff("director", orgId, false))).status).toBe(401);
    await get(finance).expect(200);
    await call("post", "/admin/marketplace/categories", finance).send({ name: "Coffee" }).expect(403);
    const { p, supplier } = await product();
    await move(p, "approve", manager).expect(403);
    await call("post", `/admin/marketplace/suppliers/${supplier.id}/status`, manager).send({ status: "suspended", reason: "x" }).expect(403);
  });

  it("shows a product only after approval, and hides it with its category or supplier", async () => {
    const { p, category, supplier } = await product();
    expect((await shop()).total).toBe(0);
    const sent = (await move(p, "submit", manager).expect(200)).body.data;
    expect((await shop()).total).toBe(0);
    await call("get", `/public/marketplace/products/${p.slug}`).expect(404);
    const live = (await move(sent, "approve", director).expect(200)).body.data;
    expect(live.in_shop).toBe(true);
    expect((await shop()).products[0]).toMatchObject({ name: PRODUCT.name, price_cents: 2500, stock_status: "in_stock" });

    const cat = (active: boolean) => call("put", `/admin/marketplace/categories/${category.id}`, manager).send({ name: "Coffee", active }).expect(200);
    await cat(false);
    expect((await shop()).total).toBe(0);
    await cat(true);
    expect((await shop()).total).toBe(1);
    await call("post", `/admin/marketplace/suppliers/${supplier.id}/status`, director).send({ status: "suspended", reason: "late" }).expect(200);
    expect((await shop()).total).toBe(0);
    const photo = live.images[0].id;
    await call("get", `/public/marketplace/products/${p.slug}/images/${photo}`).expect(404);
    await call("get", `/admin/marketplace/products/${p.id}/images/${photo}`, finance).expect(200);
  });

  it("never tells the public the cost, the margin or who the supplier is", async () => {
    const { p } = await product();
    const live = (await move(p, "approve", director).expect(200)).body.data;
    expect(live.estimated_margin_cents).toBe(1200);
    const all = JSON.stringify([
      await shop(),
      (await call("get", `/public/marketplace/products/${p.slug}`).expect(200)).body,
      (await call("get", "/public/marketplace/categories").expect(200)).body,
      (await call("post", "/public/marketplace/cart").send({ items: [{ product_id: p.id, quantity: 1 }] }).expect(200)).body,
    ]);
    expect(all).not.toMatch(/cost|margin|supplier|Lira Growers|256-secret|growers@/i);
  });

  it("refuses to offer an unfinished product", async () => {
    const made = (await call("post", "/admin/marketplace/products", manager)
      .send({ name: "Half done", ownership: "dropship", stock_mode: "supplier" }).expect(201)).body.data;
    expect(made.sku).toMatch(/^SFU-/);
    expect(made.missing).toHaveLength(6);
    const res = await move(made, "approve", director);
    expect(res.status).toBe(422);
    expect(res.body.error.message).toContain("a photo");
  });

  it("sends a manager's edit of a live product back to be checked, but not a stock change", async () => {
    const { p, body } = await product();
    let live = (await move(p, "approve", director).expect(200)).body.data;
    live = (await call("put", `/admin/marketplace/products/${p.id}/stock`, manager).send({ version: live.version, stock: 3 }).expect(200)).body.data;
    expect(live).toMatchObject({ status: "approved", stock_status: "low_stock" });
    const edited = (await call("put", `/admin/marketplace/products/${p.id}`, manager).send({ ...body, price_cents: 1, version: live.version }).expect(200)).body.data;
    expect(edited.status).toBe("submitted");
    expect((await shop()).total).toBe(0);
    const again = (await move(edited, "approve", director).expect(200)).body.data;
    const byDirector = (await call("put", `/admin/marketplace/products/${p.id}`, director).send({ ...body, price_cents: 2600, version: again.version }).expect(200)).body.data;
    expect(byDirector.status).toBe("approved");
    // A live product cannot lose what it needs.
    await call("put", `/admin/marketplace/products/${p.id}`, director).send({ ...body, category_id: null, version: byDirector.version }).expect(422);
    await call("put", `/admin/marketplace/products/${p.id}/images`, director).send({ ids: [], version: byDirector.version }).expect(422);
    const row = await AuditLog.findOne({ action: "marketplace.product.update" }).sort({ at: -1 }).lean();
    expect(row).toMatchObject({ before: { price_cents: 1 }, after: { price_cents: 2600 } });
  });

  it("stops two people overwriting each other", async () => {
    const { p, body } = await product();
    const save = (price_cents: number) => call("put", `/admin/marketplace/products/${p.id}`, director).send({ ...body, price_cents, version: p.version });
    const codes = (await Promise.all([save(3000), save(4000)])).map((r) => r.status).sort();
    expect(codes).toEqual([200, 409]);
  });

  it("checks names, codes, prices and links", async () => {
    const { p, body, category, supplier } = await product();
    const add = (over: object) => call("post", "/admin/marketplace/products", manager).send({ ...body, sku: "", ...over });
    expect((await add({ sku: "COF-500" })).body.error.fields).toHaveProperty("sku");
    const twin = (await add({}).expect(201)).body.data;
    expect(twin.slug).not.toBe(p.slug);
    await add({ sale_price_cents: 2500 }).expect(400);
    await add({ price_cents: 10.5 }).expect(400);
    await add({ ownership: "dropship" }).expect(400); // the supplier is a local one
    await add({ delivery_min_days: 9, delivery_max_days: 2 }).expect(400);
    await call("post", "/admin/marketplace/suppliers", manager).send({ ...SUPPLIER, name: "lira  growers" }).expect(409);
    await call("post", "/admin/marketplace/suppliers", manager).send({ ...SUPPLIER, name: "X", website: "javascript:alert(1)" }).expect(400);
    await call("delete", `/admin/marketplace/categories/${category.id}`, manager).expect(409);
    await call("post", `/admin/marketplace/suppliers/${supplier.id}/status`, director).send({ status: "suspended" }).expect(400);
  });

  it("accepts only real photos and removes hidden details from them", async () => {
    const { p } = await product();
    await addPhoto(p.id, manager, Buffer.from("<svg onload=alert(1)>")).expect(400);
    await addPhoto(p.id, finance).expect(403);
    const row = await MarketProduct.findById(p.id).lean();
    const kept = await getObject(row!.images[0]!.bucket, row!.images[0]!.key);
    expect(kept!.includes(Buffer.from("secret-place"))).toBe(false);
    const res = await call("get", `/admin/marketplace/products/${p.id}/images/${p.images[0].id}`, manager).expect(200);
    expect(res.headers["content-type"]).toBe("image/png");
    const second = (await addPhoto(p.id, manager).expect(201)).body.data;
    const [a, b] = second.images.map((i: { id: string }) => i.id);
    const swapped = (await call("put", `/admin/marketplace/products/${p.id}/images`, manager).send({ version: second.version, ids: [b] }).expect(200)).body.data;
    expect(swapped.images).toEqual([{ id: b }]);
    expect(await getObject(row!.images[0]!.bucket, row!.images.find((i) => i.id === a)!.key)).toBeNull();
  });

  it("searches, filters, sorts and applies sales by date", async () => {
    const ids = await setup();
    const day = 86_400_000;
    const make = async (name: string, over: object) => {
      const { p } = await product({ name, sku: "", ...over }, ids);
      await move(p, "approve", director).expect(200);
    };
    await make("Alpha beans", { price_cents: 3000, sale_price_cents: 900, sale_ends_at: new Date(Date.now() + day) });
    await make("Beta beans", { price_cents: 1000, sale_price_cents: 100, sale_ends_at: new Date(Date.now() - day) });
    await make("Gamma (tea)", { price_cents: 2000, stock: 0, featured: true });
    const names = async (q: string) => (await shop(q)).products.map((x: { name: string }) => x.name[0]).join("");
    expect(await names("?sort=price-asc")).toBe("ABG");
    expect(await names("?sort=price-desc")).toBe("GBA");
    expect(await names("?sort=featured")).toMatch(/^G/);
    expect(await names("?sort=name&q=beans")).toBe("AB");
    expect(await names("?q=(tea")).toBe("G");
    expect(await names("?sort=name&available=1")).toBe("AB");
    expect(await names("?min=950&max=1500")).toBe("B");
    expect((await shop("?category=coffee&sort=price-asc")).products[0]).toMatchObject({ price_cents: 900, was_cents: 3000 });
    await call("get", "/public/marketplace/products?category=nope").expect(404);
  });

  it("checks a cart against today's price and stock", async () => {
    const { p } = await product({ variant_name: "Size", variants: [{ label: "S", stock: 2 }, { label: "L", stock: 0 }], stock: 99 });
    const live = (await move(p, "approve", director).expect(200)).body.data;
    const [s, l] = live.variants;
    const item = (variant_id: string | null, quantity: number, product_id = p.id) => ({ product_id, variant_id, quantity });
    const res = (await call("post", "/public/marketplace/cart").send({
      items: [item(s.id, 5), item(l.id, 1), item(null, 1), item(null, 1, new mongoose.Types.ObjectId().toString())],
    }).expect(200)).body.data;
    expect(res.lines.map((x: { available: boolean; quantity: number }) => [x.available, x.quantity])).toEqual([[true, 2], [false, 0], [false, 0], [false, 0]]);
    expect(res.subtotal_cents).toBe(5000);
  });

  it("deletes only products that were never in the shop", async () => {
    const { p } = await product();
    const live = (await move(p, "approve", director).expect(200)).body.data;
    await call("delete", `/admin/marketplace/products/${p.id}`, director).expect(409);
    const archived = (await move(live, "archive", manager).expect(200)).body.data;
    expect((await shop()).total).toBe(0);
    expect((await move(archived, "restore", manager).expect(200)).body.data.status).toBe("draft");
    const draft = (await call("post", "/admin/marketplace/products", manager).send({ name: "Mistake", ownership: "foundation", stock_mode: "counted" }).expect(201)).body.data;
    await call("delete", `/admin/marketplace/products/${draft.id}`, manager).expect(200);
  });

  it("keeps organisations apart and adds suggested categories once", async () => {
    const { p } = await product();
    const other = await Organization.create({ slug: "other", name: "Other", base_currency: "USD", public_id_prefix: "OTH" });
    const stranger = await staff("founder", other._id as mongoose.Types.ObjectId);
    await call("get", `/admin/marketplace/products/${p.id}`, stranger).expect(404);
    expect((await call("get", "/admin/marketplace/suppliers", stranger).expect(200)).body.data).toEqual([]);
    const add = async () => (await call("post", "/admin/marketplace/categories/suggested", manager).expect(200)).body.data.length;
    expect(await add()).toBe(9);
    expect(await add()).toBe(9);
  });
});
