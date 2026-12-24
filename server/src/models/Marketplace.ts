import mongoose, { Schema, type Model } from "mongoose";
import {
  FULFILMENTS,
  OWNERSHIPS,
  PRODUCT_STATUSES,
  STOCK_MODES,
  SUPPLIER_STATUSES,
  type ProductBody,
  type ProductStatus,
  type SupplierBody,
  type SupplierStatus,
} from "@shared/schemas/marketplace.js";

// =============================================================================
// The shop's catalogue. Selling is kept apart from donations: nothing here
// touches the donation or finance collections.
// =============================================================================

type Id = mongoose.Types.ObjectId;
type Base = { _id: Id; organization_id: Id; created_at: Date; updated_at: Date };

export type MarketCategoryDoc = Base & {
  name: string;
  slug: string;
  description: string;
  icon: string;
  active: boolean;
  position: number;
};

export type MarketSupplierDoc = Base &
  SupplierBody & {
    /** Lower-case name, so one business is not added twice. */
    name_key: string;
    status: SupplierStatus;
    status_reason: string;
    status_at: Date | null;
    status_by: Id | null;
  };

export type MarketImage = { id: string; mime: string; bucket: string; key: string; byte_size: number };
export type MarketVariant = { id: string; label: string; stock: number };

export type MarketProductDoc = Base &
  Omit<ProductBody, "category_id" | "supplier_id" | "variants"> & {
    slug: string;
    category_id: Id | null;
    supplier_id: Id | null;
    variants: MarketVariant[];
    images: MarketImage[];
    status: ProductStatus;
    review_note: string;
    first_approved_at: Date | null;
    approved_at: Date | null;
    approved_by: Id | null;
    /** Goes up with every change, so two people cannot overwrite each other. */
    version: number;
  };

const options = { timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, versionKey: false } as const;
const orgId = { type: Schema.Types.ObjectId, ref: "Organization", required: true } as const;
const text = { type: String, default: "" } as const;
const cents = {
  type: Number,
  default: null,
  min: 0,
  validate: { validator: (v: number | null) => v === null || Number.isInteger(v), message: "amounts are whole cents" },
} as const;
const amount = { type: Number, default: null } as const;
const date = { type: Date, default: null } as const;
const ref = { type: Schema.Types.ObjectId, default: null } as const;

const categorySchema = new Schema<MarketCategoryDoc>(
  {
    organization_id: orgId,
    name: { type: String, required: true },
    slug: { type: String, required: true },
    description: text,
    icon: text,
    active: { type: Boolean, default: true },
    position: { type: Number, default: 0 },
  },
  options
);
categorySchema.index({ organization_id: 1, slug: 1 }, { unique: true });

const supplierSchema = new Schema<MarketSupplierDoc>(
  {
    organization_id: orgId,
    name: { type: String, required: true },
    name_key: { type: String, required: true },
    ownership: { type: String, enum: OWNERSHIPS, required: true },
    contact_person: text,
    email: text,
    phone: text,
    country: { type: String, required: true },
    address: text,
    website: text,
    product_types: text,
    fulfilment: { type: String, enum: FULFILMENTS, required: true },
    return_policy: text,
    shipping_terms: text,
    payment_terms: text,
    notes: text,
    status: { type: String, enum: SUPPLIER_STATUSES, default: "pending" },
    status_reason: text,
    status_at: date,
    status_by: ref,
  },
  options
);
supplierSchema.index({ organization_id: 1, name_key: 1 }, { unique: true });

const productSchema = new Schema<MarketProductDoc>(
  {
    organization_id: orgId,
    name: { type: String, required: true },
    slug: { type: String, required: true },
    sku: { type: String, required: true },
    summary: text,
    description: text,
    category_id: ref,
    ownership: { type: String, enum: OWNERSHIPS, required: true },
    supplier_id: ref,
    supplier_ref: text,
    price_cents: cents,
    sale_price_cents: cents,
    sale_starts_at: date,
    sale_ends_at: date,
    cost_cents: cents,
    supplier_shipping_cents: cents,
    stock_mode: { type: String, enum: STOCK_MODES, required: true },
    stock: { type: Number, default: 0, min: 0 },
    supplier_available: { type: Boolean, default: false },
    variant_name: text,
    variants: { type: [new Schema({ id: String, label: String, stock: { type: Number, min: 0 } }, { _id: false })], default: [] },
    weight_g: amount,
    length_mm: amount,
    width_mm: amount,
    height_mm: amount,
    shipping_origin: text,
    delivery_min_days: amount,
    delivery_max_days: amount,
    return_policy: text,
    featured: { type: Boolean, default: false },
    images: {
      type: [new Schema({ id: String, mime: String, bucket: String, key: String, byte_size: Number }, { _id: false })],
      default: [],
    },
    status: { type: String, enum: PRODUCT_STATUSES, default: "draft" },
    review_note: text,
    first_approved_at: date,
    approved_at: date,
    approved_by: ref,
    version: { type: Number, default: 1 },
  },
  options
);
productSchema.index({ organization_id: 1, sku: 1 }, { unique: true });
productSchema.index({ organization_id: 1, slug: 1 }, { unique: true });
productSchema.index({ organization_id: 1, status: 1, category_id: 1 });
productSchema.index({ organization_id: 1, supplier_id: 1 });

const model = <T>(name: string, schema: Schema<T>, collection: string): Model<T> =>
  (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema, collection);

export const MarketCategory = model("MarketCategory", categorySchema, "market_categories");
export const MarketSupplier = model("MarketSupplier", supplierSchema, "market_suppliers");
export const MarketProduct = model("MarketProduct", productSchema, "market_products");
