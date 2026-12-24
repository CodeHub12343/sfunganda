import { z } from "zod";
import { nonEmpty, objectId, slug } from "./common.js";

// The shop sells in one currency, so a cart never mixes two. Amounts are cents.
export const SHOP_CURRENCY = "USD";
export const MAX_PRODUCT_IMAGES = 8;
export const MAX_VARIANTS = 30;
export const LOW_STOCK = 5;
export const PAGE_SIZE = 24;

/** Where a product comes from. `foundation` needs no supplier. */
export const OWNERSHIPS = ["foundation", "local", "dropship"] as const;
export type Ownership = (typeof OWNERSHIPS)[number];

export const PRODUCT_STATUSES = ["draft", "submitted", "changes", "approved", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const SUPPLIER_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

/** How a supplier wants to receive orders. `api` is a wish until it is connected. */
export const FULFILMENTS = ["manual", "email", "api"] as const;
export type Fulfilment = (typeof FULFILMENTS)[number];

/** `counted`: we hold a number. `supplier`: the supplier says yes or no. */
export const STOCK_MODES = ["counted", "supplier"] as const;
export type StockMode = (typeof STOCK_MODES)[number];

const text = (max: number) => z.string().trim().max(max).default("");
const cents = z.number().int().min(0).max(100_000_000);
const units = z.number().int().min(0).max(1_000_000);
const size = z.number().int().min(1).max(1_000_000).nullable().default(null);
const webAddress = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "start the address with https://")
  .default("");

export const categoryBody = z.object({
  name: nonEmpty(80),
  /** Only used when the category is created. */
  slug: slug.refine((v) => v !== "all", "this address is reserved").optional(),
  description: text(300),
  icon: text(8),
  active: z.boolean().default(true),
});
export type CategoryBody = z.infer<typeof categoryBody>;
export const categoryOrderBody = z.object({ ids: z.array(objectId).min(1).max(200) });

export const supplierBody = z.object({
  name: nonEmpty(120),
  ownership: z.enum(["local", "dropship"]),
  contact_person: text(120),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email().max(254)]).default(""),
  phone: text(40),
  country: nonEmpty(80),
  address: text(300),
  website: webAddress,
  product_types: text(300),
  fulfilment: z.enum(FULFILMENTS),
  return_policy: text(2000),
  shipping_terms: text(2000),
  payment_terms: text(2000),
  notes: text(2000),
}).refine((s) => s.fulfilment !== "email" || s.email !== "", {
  path: ["email"],
  message: "an email address is needed to send orders by email",
});
export type SupplierBody = z.infer<typeof supplierBody>;
export const supplierStatusBody = z
  .object({ status: z.enum(["approved", "rejected", "suspended"]), reason: text(500) })
  .refine((b) => b.status === "approved" || b.reason !== "", { path: ["reason"], message: "please give a reason" });

const variant = z.object({
  id: z.string().max(40).nullable().default(null),
  label: nonEmpty(80),
  stock: units.default(0),
});

export const productBody = z
  .object({
    name: nonEmpty(160),
    /** Left empty, a code is made for it. */
    sku: z.string().trim().toUpperCase().max(60).regex(/^[A-Z0-9._-]*$/, "use letters, numbers, dots and dashes").default(""),
    summary: text(200),
    description: text(8000),
    category_id: objectId.nullable().default(null),
    ownership: z.enum(OWNERSHIPS),
    supplier_id: objectId.nullable().default(null),
    supplier_ref: text(120),
    price_cents: cents.nullable().default(null),
    sale_price_cents: cents.min(1).nullable().default(null),
    sale_starts_at: z.coerce.date().nullable().default(null),
    sale_ends_at: z.coerce.date().nullable().default(null),
    cost_cents: cents.nullable().default(null),
    supplier_shipping_cents: cents.nullable().default(null),
    stock_mode: z.enum(STOCK_MODES),
    stock: units.default(0),
    supplier_available: z.boolean().default(false),
    /** What the choice is called, such as "Size". */
    variant_name: text(40),
    variants: z.array(variant).max(MAX_VARIANTS).default([]),
    weight_g: size,
    length_mm: size,
    width_mm: size,
    height_mm: size,
    shipping_origin: text(120),
    delivery_min_days: z.number().int().min(0).max(365).nullable().default(null),
    delivery_max_days: z.number().int().min(0).max(365).nullable().default(null),
    return_policy: text(2000),
    featured: z.boolean().default(false),
  })
  .superRefine((p, ctx) => {
    const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (p.ownership === "foundation" && p.supplier_id) bad("supplier_id", "the foundation's own products have no supplier");
    if (p.sale_price_cents !== null && (p.price_cents === null || p.sale_price_cents >= p.price_cents)) {
      bad("sale_price_cents", "the sale price must be lower than the normal price");
    }
    if (p.sale_starts_at && p.sale_ends_at && p.sale_ends_at <= p.sale_starts_at) {
      bad("sale_ends_at", "the sale must end after it starts");
    }
    if ((p.delivery_min_days === null) !== (p.delivery_max_days === null)) {
      bad("delivery_max_days", "give both the fewest and the most days, or neither");
    } else if (p.delivery_min_days !== null && p.delivery_max_days! < p.delivery_min_days) {
      bad("delivery_max_days", "the most days cannot be less than the fewest");
    }
    if (p.variants.length > 0 && !p.variant_name) bad("variant_name", "say what the choice is, for example Size");
    if (new Set(p.variants.map((v) => v.label.toLowerCase())).size !== p.variants.length) {
      bad("variants", "each option needs a different name");
    }
  });
export type ProductBody = z.infer<typeof productBody>;

export const versionField = z.object({ version: z.number().int().min(1) });
export const productStatusBody = z
  .object({
    version: z.number().int().min(1),
    action: z.enum(["submit", "approve", "changes", "archive", "restore"]),
    note: text(500),
  })
  .refine((b) => b.action !== "changes" || b.note !== "", { path: ["note"], message: "say what needs to change" });
export const stockBody = z.object({
  version: z.number().int().min(1),
  stock: units.default(0),
  supplier_available: z.boolean().default(false),
  variants: z.array(z.object({ id: z.string().max(40), stock: units })).max(MAX_VARIANTS).default([]),
});

export const adminProductQuery = z.object({
  status: z.enum(PRODUCT_STATUSES).optional(),
  q: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

export const SORTS = ["featured", "newest", "price-asc", "price-desc", "name"] as const;
export const shopQuery = z.object({
  q: z.string().trim().max(100).default(""),
  category: slug.optional(),
  sort: z.enum(SORTS).default("featured"),
  min: z.coerce.number().int().min(0).optional(),
  max: z.coerce.number().int().min(0).optional(),
  available: z.enum(["1"]).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
export type ShopQuery = z.infer<typeof shopQuery>;

export const cartCheckBody = z.object({
  items: z
    .array(
      z.object({
        product_id: objectId,
        variant_id: z.string().max(40).nullable().default(null),
        quantity: z.number().int().min(1).max(999),
      })
    )
    .min(1)
    .max(50),
});
export type CartCheckBody = z.infer<typeof cartCheckBody>;

/** Starting points an administrator can add with one tap, then change freely. */
export const SUGGESTED_CATEGORIES: { slug: string; name: string; icon: string; description: string }[] = [
  { slug: "agriculture", name: "Agriculture & Farming", icon: "🌾", description: "Coffee, produce, seeds and farming supplies." },
  { slug: "food", name: "Food & Natural Products", icon: "🍯", description: "Local food, packaged goods and natural products." },
  { slug: "clothing", name: "Clothing & Accessories", icon: "👕", description: "Clothing, shoes, bags and accessories." },
  { slug: "home-living", name: "Home & Living", icon: "🏠", description: "Household products, furniture and kitchen items." },
  { slug: "health", name: "Health & Personal Care", icon: "💚", description: "Personal care and beauty products." },
  { slug: "tech", name: "Technology & Accessories", icon: "📱", description: "Phone, computer and electronics accessories." },
  { slug: "local-business", name: "Local Business Products", icon: "🤝", description: "Products from Ugandan entrepreneurs." },
  { slug: "handmade", name: "Handmade", icon: "🎨", description: "Goods made by hand." },
];
