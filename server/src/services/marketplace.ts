import mongoose from "mongoose";
import {
  MarketCategory,
  MarketProduct,
  MarketSupplier,
  type MarketCategoryDoc,
  type MarketImage,
  type MarketProductDoc,
  type MarketSupplierDoc,
} from "@/models/index.js";
import {
  LOW_STOCK,
  MAX_PRODUCT_IMAGES,
  PAGE_SIZE,
  SHOP_CURRENCY,
  SUGGESTED_CATEGORIES,
  type CartCheckBody,
  type CategoryBody,
  type ProductBody,
  type ShopQuery,
  type SupplierBody,
} from "@shared/schemas/marketplace.js";
import { can, type Action } from "@/policy/index.js";
import { AppError } from "@/util/errors.js";
import { log } from "@/util/log.js";
import type { Staff } from "./applicationReview.js";
import { writeAudit } from "./audit.js";
import { readImageDimensions, scanBuffer, sniffBuffer, stripMetadata } from "./mediaProcessing.js";
import { bucketName, deleteObject, getObject, isLocalMode, isStorageConfigured, putObject } from "./storage.js";

// =============================================================================
// The shop.
//
// `openFilter()` is the one rule for what the public may see: an approved
// product, in an active category, from an approved supplier (or our own).
// `shopView()` is the one shape the public gets; costs and supplier details
// are never part of it.
// =============================================================================

type Id = mongoose.Types.ObjectId;
const oid = (id: string): Id => {
  if (!mongoose.isValidObjectId(id)) throw new AppError("not_found", "not found");
  return new mongoose.Types.ObjectId(id);
};
const isDuplicate = (err: unknown, field?: string) => {
  const e = err as { code?: number; keyPattern?: Record<string, unknown> };
  return e?.code === 11000 && (!field || Boolean(e.keyPattern?.[field]));
};
const slugOf = (name: string) =>
  name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-+|-+$/g, "") || "item";
const newId = () => new mongoose.Types.ObjectId().toString();
const likeThis = (q: string) => new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

function allow(who: Staff, action: Action): Id {
  if (!can(who.actor, action)) throw new AppError("forbidden", "you do not have permission to do this");
  return oid(who.actor.organization_id);
}

async function audit(who: Staff, action: string, type: string, id: Id, before: unknown, after: unknown) {
  await writeAudit({
    organization_id: oid(who.actor.organization_id),
    actor_id: oid(who.actor.user_id),
    actor_role: who.primary_role,
    action: `marketplace.${action}`,
    entity_type: type,
    entity_id: id,
    before,
    after,
    ...who.ctx,
  });
}

// ---- Categories -------------------------------------------------------------

const categoryView = (c: MarketCategoryDoc, products = 0) => ({
  id: c._id.toString(),
  name: c.name,
  slug: c.slug,
  description: c.description,
  icon: c.icon,
  active: c.active,
  products,
});

async function countBy(field: "category_id" | "supplier_id", match: Record<string, unknown>): Promise<Map<string, number>> {
  const rows = await MarketProduct.aggregate<{ _id: Id | null; n: number }>([
    { $match: match },
    { $group: { _id: `$${field}`, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

export async function listCategories(who: Staff) {
  const organization_id = allow(who, "marketplace.read");
  const [rows, counts] = await Promise.all([
    MarketCategory.find({ organization_id }).sort({ position: 1, name: 1 }).lean<MarketCategoryDoc[]>(),
    countBy("category_id", { organization_id }),
  ]);
  return rows.map((c) => categoryView(c, counts.get(c._id.toString())));
}

const nextPosition = async (organization_id: Id) =>
  ((await MarketCategory.findOne({ organization_id }).sort({ position: -1 }).lean<MarketCategoryDoc | null>())?.position ?? 0) + 1;

export async function createCategory(who: Staff, { slug, ...body }: CategoryBody) {
  const organization_id = allow(who, "marketplace.manage");
  try {
    const made = await MarketCategory.create({
      organization_id,
      ...body,
      slug: slug ?? slugOf(body.name),
      position: await nextPosition(organization_id),
    });
    await audit(who, "category.create", "market_category", made._id, null, body);
    return categoryView(made.toObject() as MarketCategoryDoc);
  } catch (err) {
    if (isDuplicate(err)) throw new AppError("conflict", "there is already a category with this name");
    throw err;
  }
}

/** Adds the suggested categories that are missing. Safe to repeat. */
export async function addSuggestedCategories(who: Staff) {
  const organization_id = allow(who, "marketplace.manage");
  const have = new Set((await MarketCategory.find({ organization_id }).lean<MarketCategoryDoc[]>()).map((c) => c.slug));
  for (const c of SUGGESTED_CATEGORIES) {
    if (!have.has(c.slug)) await createCategory(who, { ...c, active: true });
  }
  return listCategories(who);
}

export async function updateCategory(who: Staff, id: string, { slug: _fixed, ...body }: CategoryBody) {
  const organization_id = allow(who, "marketplace.manage");
  const before = await MarketCategory.findOneAndUpdate({ _id: oid(id), organization_id }, { $set: body }).lean<MarketCategoryDoc | null>();
  if (!before) throw new AppError("not_found", "category not found");
  await audit(who, "category.update", "market_category", before._id, categoryView(before), body);
  return listCategories(who);
}

export async function orderCategories(who: Staff, ids: string[]) {
  const organization_id = allow(who, "marketplace.manage");
  await MarketCategory.bulkWrite(
    ids.map((id, i) => ({ updateOne: { filter: { _id: oid(id), organization_id }, update: { $set: { position: i + 1 } } } }))
  );
  await audit(who, "category.reorder", "market_category", oid(ids[0]!), null, { ids });
  return listCategories(who);
}

export async function deleteCategory(who: Staff, id: string) {
  const organization_id = allow(who, "marketplace.manage");
  const _id = oid(id);
  if (await MarketProduct.exists({ organization_id, category_id: _id })) {
    throw new AppError("conflict", "this category still has products. Move them first, or hide the category");
  }
  const gone = await MarketCategory.findOneAndDelete({ _id, organization_id }).lean<MarketCategoryDoc | null>();
  if (!gone) throw new AppError("not_found", "category not found");
  await audit(who, "category.delete", "market_category", _id, categoryView(gone), null);
  return listCategories(who);
}

// ---- Suppliers --------------------------------------------------------------

const supplierView = (s: MarketSupplierDoc, products = 0) => ({
  id: s._id.toString(),
  name: s.name,
  ownership: s.ownership,
  contact_person: s.contact_person,
  email: s.email,
  phone: s.phone,
  country: s.country,
  address: s.address,
  website: s.website,
  product_types: s.product_types,
  fulfilment: s.fulfilment,
  return_policy: s.return_policy,
  shipping_terms: s.shipping_terms,
  payment_terms: s.payment_terms,
  notes: s.notes,
  status: s.status,
  status_reason: s.status_reason,
  status_at: s.status_at,
  /** No supplier system is connected yet. This is a fact, not a setting. */
  integration: "not_connected" as const,
  products,
  created_at: s.created_at,
});

async function findSupplier(organization_id: Id, id: string) {
  const s = await MarketSupplier.findOne({ _id: oid(id), organization_id }).lean<MarketSupplierDoc | null>();
  if (!s) throw new AppError("not_found", "supplier not found");
  return s;
}

export async function listSuppliers(who: Staff) {
  const organization_id = allow(who, "marketplace.read");
  const [rows, counts] = await Promise.all([
    MarketSupplier.find({ organization_id }).sort({ name_key: 1 }).lean<MarketSupplierDoc[]>(),
    countBy("supplier_id", { organization_id, status: { $ne: "archived" } }),
  ]);
  return rows.map((s) => supplierView(s, counts.get(s._id.toString())));
}

const nameKey = (name: string) => name.toLowerCase().replace(/\s+/g, " ");
const sameSupplier = () => new AppError("conflict", "there is already a supplier with this name", { fields: { name: "already added" } });

export async function createSupplier(who: Staff, body: SupplierBody) {
  const organization_id = allow(who, "marketplace.manage");
  try {
    const made = await MarketSupplier.create({ organization_id, ...body, name_key: nameKey(body.name) });
    await audit(who, "supplier.create", "market_supplier", made._id, null, { name: body.name });
    return supplierView(made.toObject() as MarketSupplierDoc);
  } catch (err) {
    if (isDuplicate(err)) throw sameSupplier();
    throw err;
  }
}

export async function updateSupplier(who: Staff, id: string, body: SupplierBody) {
  const organization_id = allow(who, "marketplace.manage");
  const before = await findSupplier(organization_id, id);
  if (
    before.ownership !== body.ownership &&
    (await MarketProduct.exists({ organization_id, supplier_id: before._id }))
  ) {
    throw new AppError("conflict", "this supplier has products, so its type cannot change");
  }
  try {
    await MarketSupplier.updateOne({ _id: before._id }, { $set: { ...body, name_key: nameKey(body.name) } });
  } catch (err) {
    if (isDuplicate(err)) throw sameSupplier();
    throw err;
  }
  const changed = (Object.keys(body) as (keyof SupplierBody)[]).filter((k) => body[k] !== before[k]);
  await audit(who, "supplier.update", "market_supplier", before._id, null, { changed });
  return supplierView(await findSupplier(organization_id, id));
}

const SUPPLIER_FROM = {
  approved: ["pending", "rejected", "suspended"],
  rejected: ["pending"],
  suspended: ["approved"],
} as const;

export async function setSupplierStatus(who: Staff, id: string, status: keyof typeof SUPPLIER_FROM, reason: string) {
  const organization_id = allow(who, "marketplace.approve");
  const before = await findSupplier(organization_id, id);
  const res = await MarketSupplier.updateOne(
    { _id: before._id, status: { $in: [...SUPPLIER_FROM[status]] } },
    { $set: { status, status_reason: reason, status_at: new Date(), status_by: oid(who.actor.user_id) } }
  );
  if (res.modifiedCount === 0) throw new AppError("conflict", `a supplier that is ${before.status} cannot be ${status}`);
  await audit(who, `supplier.${status}`, "market_supplier", before._id, { status: before.status }, { status, reason });
  return supplierView(await findSupplier(organization_id, id));
}

// ---- Products: shared facts -------------------------------------------------

const onSale = (p: MarketProductDoc, now = new Date()) =>
  p.sale_price_cents !== null &&
  (!p.sale_starts_at || p.sale_starts_at <= now) &&
  (!p.sale_ends_at || p.sale_ends_at > now);
const priceNow = (p: MarketProductDoc) => (onSale(p) ? p.sale_price_cents! : (p.price_cents ?? 0));

/** Units that can be sold; `null` when only the supplier knows. */
function unitsLeft(p: MarketProductDoc, variantId?: string | null): number | null {
  if (p.stock_mode === "supplier") return p.supplier_available ? null : 0;
  if (p.variants.length === 0) return p.stock;
  if (variantId) return p.variants.find((v) => v.id === variantId)?.stock ?? 0;
  return p.variants.reduce((n, v) => n + v.stock, 0);
}
const stockStatus = (left: number | null) =>
  left === null || left > LOW_STOCK ? "in_stock" : left > 0 ? "low_stock" : "out_of_stock";

/** What still has to be filled in before a product may be offered. */
function missing(p: MarketProductDoc): string[] {
  const out: string[] = [];
  if (!p.category_id) out.push("a category");
  if (!p.price_cents) out.push("a price");
  if (!p.description) out.push("a description");
  if (p.images.length === 0) out.push("a photo");
  if (p.ownership !== "foundation") {
    if (!p.supplier_id) out.push("a supplier");
    if (p.cost_cents === null) out.push("what the supplier charges");
  }
  return out;
}

const productView = (
  p: MarketProductDoc,
  category: MarketCategoryDoc | undefined,
  supplier: MarketSupplierDoc | undefined
) => {
  const left = unitsLeft(p);
  const price = priceNow(p);
  const hidden: string[] = [];
  if (p.status === "approved") {
    if (!category?.active) hidden.push("its category is hidden");
    if (p.supplier_id && supplier?.status !== "approved") hidden.push("its supplier is not approved");
  }
  return {
    id: p._id.toString(),
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    summary: p.summary,
    description: p.description,
    category_id: p.category_id?.toString() ?? null,
    category_name: category?.name ?? null,
    ownership: p.ownership,
    supplier_id: p.supplier_id?.toString() ?? null,
    supplier_name: supplier?.name ?? null,
    supplier_ref: p.supplier_ref,
    currency: SHOP_CURRENCY,
    price_cents: p.price_cents,
    sale_price_cents: p.sale_price_cents,
    sale_starts_at: p.sale_starts_at,
    sale_ends_at: p.sale_ends_at,
    on_sale: onSale(p),
    cost_cents: p.cost_cents,
    supplier_shipping_cents: p.supplier_shipping_cents,
    /** An estimate, before payment and other fees. Unknown without a cost. */
    estimated_margin_cents: p.cost_cents === null || !price ? null : price - p.cost_cents - (p.supplier_shipping_cents ?? 0),
    stock_mode: p.stock_mode,
    stock: p.stock,
    supplier_available: p.supplier_available,
    variant_name: p.variant_name,
    variants: p.variants.map((v) => ({ id: v.id, label: v.label, stock: v.stock })),
    units_left: left,
    stock_status: stockStatus(left),
    weight_g: p.weight_g,
    length_mm: p.length_mm,
    width_mm: p.width_mm,
    height_mm: p.height_mm,
    shipping_origin: p.shipping_origin,
    delivery_min_days: p.delivery_min_days,
    delivery_max_days: p.delivery_max_days,
    return_policy: p.return_policy,
    featured: p.featured,
    images: p.images.map((i) => ({ id: i.id })),
    status: p.status,
    review_note: p.review_note,
    missing: missing(p),
    in_shop: p.status === "approved" && hidden.length === 0,
    hidden_because: hidden,
    can_delete: p.first_approved_at === null,
    version: p.version,
    updated_at: p.updated_at,
  };
};

async function withNames(organization_id: Id, products: MarketProductDoc[]) {
  const [cats, sups] = await Promise.all([
    MarketCategory.find({ organization_id }).lean<MarketCategoryDoc[]>(),
    MarketSupplier.find({ organization_id, _id: { $in: products.flatMap((p) => (p.supplier_id ? [p.supplier_id] : [])) } })
      .lean<MarketSupplierDoc[]>(),
  ]);
  return products.map((p) =>
    productView(p, cats.find((c) => c._id.equals(p.category_id ?? "")), sups.find((s) => s._id.equals(p.supplier_id ?? "")))
  );
}
const oneView = async (p: MarketProductDoc) => (await withNames(p.organization_id, [p]))[0]!;

async function findProduct(organization_id: Id, id: string) {
  const p = await MarketProduct.findOne({ _id: oid(id), organization_id }).lean<MarketProductDoc | null>();
  if (!p) throw new AppError("not_found", "product not found");
  return p;
}

const stale = () =>
  new AppError("version_conflict", "someone else changed this product. Reload the page to see the latest version");

/** The only way a saved product changes. `version` guards against overwriting. */
async function change(p: MarketProductDoc, version: number, update: mongoose.UpdateQuery<MarketProductDoc>) {
  if (p.version !== version) throw stale();
  const next = await MarketProduct.findOneAndUpdate(
    { _id: p._id, version },
    { ...update, $inc: { version: 1 } },
    { new: true, runValidators: true }
  ).lean<MarketProductDoc | null>();
  if (!next) throw stale();
  return next;
}

/**
 * Where an edited product goes next. Once it is offered or waiting for a check
 * it must stay complete, and an edit by someone who cannot approve sends it
 * back to be checked, so nobody can quietly change a price in the shop.
 */
function afterEdit(who: Staff, before: MarketProductDoc, next: MarketProductDoc): Partial<MarketProductDoc> {
  if (before.status === "archived") throw new AppError("conflict", "bring this product back before changing it");
  if (before.status !== "approved" && before.status !== "submitted") return {};
  const gaps = missing(next);
  if (gaps.length > 0) throw new AppError("unprocessable", `this product needs ${gaps.join(", ")}`);
  return before.status === "approved" && !can(who.actor, "marketplace.approve") ? { status: "submitted" } : {};
}

// ---- Products: staff --------------------------------------------------------

export async function listProducts(who: Staff, { status, q, page }: { status?: string; q: string; page: number }) {
  const organization_id = allow(who, "marketplace.read");
  const base = { organization_id, ...(q ? { $or: [{ name: likeThis(q) }, { sku: likeThis(q) }] } : {}) };
  const match = { ...base, status: status ?? { $ne: "archived" } };
  const [rows, total, byStatus] = await Promise.all([
    MarketProduct.find(match).sort({ updated_at: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean<MarketProductDoc[]>(),
    MarketProduct.countDocuments(match),
    MarketProduct.aggregate<{ _id: string; n: number }>([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  return {
    products: await withNames(organization_id, rows),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts: Object.fromEntries(byStatus.map((s) => [s._id, s.n])),
  };
}

export async function getProduct(who: Staff, id: string) {
  return oneView(await findProduct(allow(who, "marketplace.read"), id));
}

/** Checks the links and turns form ids into database ids. */
async function prepare(organization_id: Id, body: ProductBody, before?: MarketProductDoc) {
  const category_id = body.category_id ? oid(body.category_id) : null;
  if (category_id && !(await MarketCategory.exists({ _id: category_id, organization_id }))) {
    throw new AppError("bad_request", "this category no longer exists", { fields: { category_id: "choose another category" } });
  }
  const supplier_id = body.supplier_id ? oid(body.supplier_id) : null;
  if (supplier_id) {
    const s = await MarketSupplier.findOne({ _id: supplier_id, organization_id }).lean<MarketSupplierDoc | null>();
    if (!s || s.ownership !== body.ownership) {
      throw new AppError("bad_request", "this supplier does not match the product type", { fields: { supplier_id: "choose another supplier" } });
    }
  }
  const known = new Set(before?.variants.map((v) => v.id));
  const variants = body.variants.map((v) => ({ id: v.id && known.has(v.id) ? v.id : newId(), label: v.label, stock: v.stock }));
  return {
    ...body,
    sku: body.sku || before?.sku || `SFU-${newId().slice(-8).toUpperCase()}`,
    category_id,
    supplier_id,
    variants,
  };
}
const sameSku = () => new AppError("conflict", "another product already uses this SKU", { fields: { sku: "already used" } });

export async function createProduct(who: Staff, body: ProductBody) {
  const organization_id = allow(who, "marketplace.manage");
  const data = await prepare(organization_id, body);
  const base = slugOf(body.name);
  for (let i = 0; i < 5; i++) {
    try {
      const made = await MarketProduct.create({ organization_id, ...data, slug: i === 0 ? base : `${base}-${newId().slice(-5)}` });
      await audit(who, "product.create", "market_product", made._id, null, { name: body.name, sku: data.sku });
      return oneView(made.toObject() as MarketProductDoc);
    } catch (err) {
      if (isDuplicate(err, "sku")) throw sameSku();
      if (!isDuplicate(err)) throw err;
    }
  }
  throw new AppError("conflict", "please choose a different name");
}

const MONEY = ["price_cents", "sale_price_cents", "sale_starts_at", "sale_ends_at", "cost_cents", "supplier_shipping_cents"] as const;
const money = (p: MarketProductDoc) => Object.fromEntries(MONEY.map((k) => [k, p[k]]));

export async function updateProduct(who: Staff, id: string, version: number, body: ProductBody) {
  const organization_id = allow(who, "marketplace.manage");
  const before = await findProduct(organization_id, id);
  const data = await prepare(organization_id, body, before);
  const status = afterEdit(who, before, { ...before, ...data });
  try {
    const after = await change(before, version, { $set: { ...data, ...status } });
    await audit(who, "product.update", "market_product", before._id,
      { status: before.status, ...money(before) }, { status: after.status, ...money(after) });
    return oneView(after);
  } catch (err) {
    if (isDuplicate(err)) throw sameSku();
    throw err;
  }
}

/** Stock changes daily, so it never needs a new approval. */
export async function updateStock(
  who: Staff,
  id: string,
  body: { version: number; stock: number; supplier_available: boolean; variants: { id: string; stock: number }[] }
) {
  const before = await findProduct(allow(who, "marketplace.manage"), id);
  if (before.status === "archived") throw new AppError("conflict", "bring this product back before changing it");
  const variants = before.variants.map((v) => ({ ...v, stock: body.variants.find((x) => x.id === v.id)?.stock ?? v.stock }));
  const after = await change(before, body.version, {
    $set: { stock: body.stock, supplier_available: body.supplier_available, variants },
  });
  const facts = (p: MarketProductDoc) => ({ stock: p.stock, supplier_available: p.supplier_available, variants: p.variants });
  await audit(who, "product.stock", "market_product", before._id, facts(before), facts(after));
  return oneView(after);
}

const MOVES = {
  submit: { from: ["draft", "changes"], to: "submitted", needs: "marketplace.manage" },
  approve: { from: ["draft", "changes", "submitted"], to: "approved", needs: "marketplace.approve" },
  changes: { from: ["submitted", "approved"], to: "changes", needs: "marketplace.approve" },
  archive: { from: ["draft", "changes", "submitted", "approved"], to: "archived", needs: "marketplace.manage" },
  restore: { from: ["archived"], to: "draft", needs: "marketplace.manage" },
} as const;

export async function moveProduct(who: Staff, id: string, version: number, action: keyof typeof MOVES, note: string) {
  const move = MOVES[action];
  const before = await findProduct(allow(who, move.needs), id);
  if (!(move.from as readonly string[]).includes(before.status)) {
    throw new AppError("conflict", "this product has moved on. Reload the page to see its latest status");
  }
  if (action === "submit" || action === "approve") {
    const gaps = missing(before);
    if (gaps.length > 0) throw new AppError("unprocessable", `this product needs ${gaps.join(", ")}`);
  }
  const now = new Date();
  const after = await change(before, version, {
    $set: {
      status: move.to,
      review_note: action === "changes" ? note : "",
      ...(action === "approve"
        ? { approved_at: now, approved_by: oid(who.actor.user_id), first_approved_at: before.first_approved_at ?? now }
        : {}),
    },
  });
  await audit(who, `product.${action}`, "market_product", before._id, { status: before.status }, { status: after.status, note });
  return oneView(after);
}

/** Only for products that never reached the shop. Others are archived. */
export async function deleteProduct(who: Staff, id: string) {
  const organization_id = allow(who, "marketplace.manage");
  const p = await findProduct(organization_id, id);
  const gone = await MarketProduct.findOneAndDelete({ _id: p._id, first_approved_at: null }).lean<MarketProductDoc | null>();
  if (!gone) throw new AppError("conflict", "this product has been in the shop, so archive it instead");
  await Promise.all(gone.images.map(dropImage));
  await audit(who, "product.delete", "market_product", p._id, { name: p.name, sku: p.sku }, null);
  return { deleted: true };
}

// ---- Photos -----------------------------------------------------------------

async function dropImage(i: MarketImage): Promise<void> {
  await deleteObject(i.bucket, i.key).catch((err: unknown) => {
    log.warn({ key: i.key, err: (err as Error).message }, "market_image.delete_failed");
  });
}
export const photosReady = () => isStorageConfigured() || isLocalMode();

/** Checked before the upload is read. */
export async function assertCanAddImage(who: Staff, id: string) {
  const p = await findProduct(allow(who, "marketplace.manage"), id);
  if (!photosReady()) throw new AppError("unavailable", "photo storage is not set up on the server yet");
  if (p.images.length >= MAX_PRODUCT_IMAGES) throw new AppError("conflict", `a product can have ${MAX_PRODUCT_IMAGES} photos`);
}

export async function addImage(who: Staff, id: string, body: Buffer) {
  await assertCanAddImage(who, id);
  const p = await findProduct(oid(who.actor.organization_id), id);
  const { kind, mime } = sniffBuffer(body);
  if ((kind !== "jpeg" && kind !== "png") || !readImageDimensions(body)) {
    throw new AppError("bad_request", "please choose a JPG or PNG photo");
  }
  if (!(await scanBuffer(body)).ok) throw new AppError("bad_request", "this photo could not be accepted");
  const { buf } = stripMetadata(body, mime);
  const image: MarketImage = { id: newId(), mime, byte_size: buf.length, bucket: bucketName("derivatives"), key: "" };
  image.key = `marketplace/${p.organization_id}/${p._id}/${image.id}.${kind === "jpeg" ? "jpg" : "png"}`;
  const images = [...p.images, image];
  const status = afterEdit(who, p, { ...p, images });
  await putObject(image.bucket, image.key, buf, mime);
  try {
    const after = await change(p, p.version, { $set: { images, ...status } });
    await audit(who, "product.photo_add", "market_product", p._id, null, { image: image.id });
    return await oneView(after);
  } catch (err) {
    await dropImage(image);
    throw err;
  }
}

/** `ids` is the new order; a photo left out is removed. */
export async function setImages(who: Staff, id: string, version: number, ids: string[]) {
  const p = await findProduct(allow(who, "marketplace.manage"), id);
  const images = [...new Set(ids)].flatMap((x) => p.images.filter((i) => i.id === x));
  const after = await change(p, version, { $set: { images, ...afterEdit(who, p, { ...p, images }) } });
  await Promise.all(p.images.filter((i) => !images.includes(i)).map(dropImage));
  await audit(who, "product.photos", "market_product", p._id, { images: p.images.map((i) => i.id) }, { images: ids });
  return oneView(after);
}

async function imageBody(p: MarketProductDoc, imageId: string) {
  const image = p.images.find((i) => i.id === imageId);
  const body = image && (await getObject(image.bucket, image.key));
  if (!body) throw new AppError("not_found", "photo not found");
  return { mime: image.mime, body };
}
export const readImage = async (who: Staff, id: string, imageId: string) =>
  imageBody(await findProduct(allow(who, "marketplace.read"), id), imageId);

// ---- Overview ---------------------------------------------------------------

export async function overview(who: Staff) {
  const organization_id = allow(who, "marketplace.read");
  const [byStatus, inShop, suppliers, categories, live] = await Promise.all([
    MarketProduct.aggregate<{ _id: string; n: number }>([
      { $match: { organization_id } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    openFilter(organization_id).then((f) => MarketProduct.countDocuments(f)),
    MarketSupplier.aggregate<{ _id: string; n: number }>([
      { $match: { organization_id } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    MarketCategory.countDocuments({ organization_id }),
    MarketProduct.find({ organization_id, status: "approved" }).lean<MarketProductDoc[]>(),
  ]);
  return {
    products: Object.fromEntries(byStatus.map((s) => [s._id, s.n])),
    suppliers: Object.fromEntries(suppliers.map((s) => [s._id, s.n])),
    categories,
    in_shop: inShop,
    out_of_stock: live.filter((p) => unitsLeft(p) === 0).length,
    photos_ready: photosReady(),
    can_manage: can(who.actor, "marketplace.manage"),
    can_approve: can(who.actor, "marketplace.approve"),
  };
}

// ---- The public shop --------------------------------------------------------

async function openFilter(organization_id: Id) {
  const [categories, suppliers] = await Promise.all([
    MarketCategory.find({ organization_id, active: true }).distinct("_id"),
    MarketSupplier.find({ organization_id, status: "approved" }).distinct("_id"),
  ]);
  return {
    organization_id,
    status: "approved" as const,
    category_id: { $in: categories as Id[] },
    supplier_id: { $in: [null, ...(suppliers as Id[])] },
  };
}

function shopCard(p: MarketProductDoc, category: MarketCategoryDoc | undefined) {
  const sale = onSale(p);
  return {
    id: p._id.toString(),
    slug: p.slug,
    name: p.name,
    summary: p.summary,
    category: category ? { slug: category.slug, name: category.name } : null,
    currency: SHOP_CURRENCY,
    price_cents: priceNow(p),
    was_cents: sale ? p.price_cents : null,
    stock_status: stockStatus(unitsLeft(p)),
    has_options: p.variants.length > 0,
    image: p.images[0] ? imagePath(p, p.images[0].id) : null,
  };
}
const imagePath = (p: MarketProductDoc, id: string) => `/api/v1/public/marketplace/products/${p.slug}/images/${id}`;

export async function shopCategories(organization_id: Id) {
  const [rows, counts] = await Promise.all([
    MarketCategory.find({ organization_id, active: true }).sort({ position: 1, name: 1 }).lean<MarketCategoryDoc[]>(),
    openFilter(organization_id).then((f) => countBy("category_id", f)),
  ]);
  return rows.map((c) => ({
    slug: c.slug, name: c.name, description: c.description, icon: c.icon, products: counts.get(c._id.toString()) ?? 0,
  }));
}

export async function shopProducts(organization_id: Id, query: ShopQuery) {
  const [open, categories] = await Promise.all([
    openFilter(organization_id),
    MarketCategory.find({ organization_id, active: true }).lean<MarketCategoryDoc[]>(),
  ]);
  const category = query.category ? categories.find((c) => c.slug === query.category) : undefined;
  if (query.category && !category) throw new AppError("not_found", "category not found");

  const now = new Date();
  const sale = {
    $and: [
      { $ne: ["$sale_price_cents", null] },
      { $or: [{ $eq: ["$sale_starts_at", null] }, { $lte: ["$sale_starts_at", now] }] },
      { $or: [{ $eq: ["$sale_ends_at", null] }, { $gt: ["$sale_ends_at", now] }] },
    ],
  };
  const available = {
    $cond: [
      { $eq: ["$stock_mode", "supplier"] },
      "$supplier_available",
      { $gt: [{ $cond: [{ $eq: [{ $size: "$variants" }, 0] }, "$stock", { $sum: "$variants.stock" }] }, 0] },
    ],
  };
  const price = {
    ...(query.min !== undefined ? { $gte: query.min } : {}),
    ...(query.max !== undefined ? { $lte: query.max } : {}),
  };
  const sort: Record<string, 1 | -1> = {
    featured: { featured: -1, approved_at: -1 },
    newest: { first_approved_at: -1 },
    "price-asc": { price_now: 1 },
    "price-desc": { price_now: -1 },
    name: { name_key: 1 },
  }[query.sort] as Record<string, 1 | -1>;

  const [out] = await MarketProduct.aggregate<{ rows: MarketProductDoc[]; total: { n: number }[] }>([
    {
      $match: {
        ...open,
        ...(category ? { category_id: category._id } : {}),
        ...(query.q ? { $or: [{ name: likeThis(query.q) }, { summary: likeThis(query.q) }, { description: likeThis(query.q) }] } : {}),
      },
    },
    { $addFields: { price_now: { $cond: [sale, "$sale_price_cents", "$price_cents"] }, can_buy: available, name_key: { $toLower: "$name" } } },
    { $match: { ...(Object.keys(price).length ? { price_now: price } : {}), ...(query.available ? { can_buy: true } : {}) } },
    {
      $facet: {
        rows: [{ $sort: { ...sort, _id: -1 } }, { $skip: (query.page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }],
        total: [{ $count: "n" }],
      },
    },
  ]);
  const total = out?.total[0]?.n ?? 0;
  return {
    products: (out?.rows ?? []).map((p) => shopCard(p, categories.find((c) => c._id.equals(p.category_id!)))),
    total,
    page: query.page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

async function openProduct(organization_id: Id, slug: string) {
  const p = await MarketProduct.findOne({ ...(await openFilter(organization_id)), slug }).lean<MarketProductDoc | null>();
  if (!p) throw new AppError("not_found", "product not found");
  return p;
}

export async function shopProduct(organization_id: Id, slug: string) {
  const p = await openProduct(organization_id, slug);
  const category = await MarketCategory.findById(p.category_id).lean<MarketCategoryDoc | null>();
  return {
    ...shopCard(p, category ?? undefined),
    sku: p.sku,
    description: p.description,
    source: p.ownership,
    images: p.images.map((i) => imagePath(p, i.id)),
    variant_name: p.variant_name,
    variants: p.variants.map((v) => ({ id: v.id, label: v.label, stock_status: stockStatus(unitsLeft(p, v.id)) })),
    weight_g: p.weight_g,
    shipping_origin: p.shipping_origin,
    delivery_min_days: p.delivery_min_days,
    delivery_max_days: p.delivery_max_days,
    return_policy: p.return_policy,
  };
}

export const shopImage = async (organization_id: Id, slug: string, imageId: string) =>
  imageBody(await openProduct(organization_id, slug), imageId);

/** Today's price and stock for a cart, so a saved cart never shows an old price. */
export async function checkCart(organization_id: Id, { items }: CartCheckBody) {
  const found = await MarketProduct.find({
    ...(await openFilter(organization_id)),
    _id: { $in: items.map((i) => oid(i.product_id)) },
  }).lean<MarketProductDoc[]>();
  const lines = items.map((i) => {
    const p = found.find((x) => x._id.toString() === i.product_id);
    const option = p?.variants.find((v) => v.id === i.variant_id);
    const known = p && (p.variants.length === 0 ? i.variant_id === null : Boolean(option));
    const base = { product_id: i.product_id, variant_id: i.variant_id };
    if (!p || !known) {
      return { ...base, available: false, max_quantity: 0, quantity: 0, price_cents: 0, name: null, image: null, variant: null, slug: null };
    }
    const max = Math.min(999, unitsLeft(p, i.variant_id) ?? 999);
    return {
      ...base,
      available: max > 0,
      max_quantity: max,
      quantity: Math.min(i.quantity, max),
      price_cents: priceNow(p),
      name: p.name,
      image: p.images[0] ? imagePath(p, p.images[0].id) : null,
      variant: option?.label ?? null,
      slug: p.slug,
    };
  });
  return { currency: SHOP_CURRENCY, lines, subtotal_cents: lines.reduce((n, l) => n + l.price_cents * l.quantity, 0) };
}
