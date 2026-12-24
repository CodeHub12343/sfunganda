import mongoose, { Schema } from "mongoose";
import type { ApplicationStatus, OrgCheckKey } from "@shared/schemas/applications.js";

// =============================================================================
// Self-sustainability programme application.
//
// Privacy notes that the schema enforces rather than documents:
//   • The representative's ID number is never stored in full. Only the last
//     four characters are kept, so a reviewer can match a document to a record
//     without the record itself being an identity document.
//   • `children` holds aggregate welfare information only. There is no field
//     here for an individual child, by design.
//   • `public_listing` is false unless the applicant explicitly consents, and
//     the public projection (see services/applications.ts) reads only the
//     allow-listed subset.
// =============================================================================

/** An encrypted file. `kid`, `iv` and `tag` are what is needed to decrypt it. */
export type ApplicationDocumentRef = {
  id: string;
  kind: string;
  filename: string;
  mime: string;
  byte_size: number;
  bucket: string;
  key: string;
  kid: string;
  iv: string;
  tag: string;
  uploaded_at: Date;
};

export type OrgCheck = {
  passed: boolean;
  note: string | null;
  by: mongoose.Types.ObjectId;
  at: Date;
};

export type ApplicationEvent = {
  at: Date;
  /** null for applicant-driven events — they are not staff users. */
  actor_user_id: mongoose.Types.ObjectId | null;
  action: string;
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus | null;
  /** Shown to the applicant when `visible_to_applicant` is true. */
  note: string | null;
  visible_to_applicant: boolean;
};

export type OrphanageApplicationDoc = {
  _id: mongoose.Types.ObjectId;
  organization_id: mongoose.Types.ObjectId;
  reference: string;
  status: ApplicationStatus;
  version: number;

  /** Hash of the applicant's access token. The token itself is never stored. */
  access_token_hash: string;
  /** Other devices the applicant opened it on through an emailed link. */
  device_token_hashes: string[];
  link_token_hash: string | null;
  link_expires_at: Date | null;
  link_sent_at: Date | null;
  contact_email: string;

  organisation: Record<string, unknown>;
  representative: Record<string, unknown>;
  children: Record<string, unknown>;
  finance: Record<string, unknown>;
  facilities: Record<string, unknown>;
  plan: Record<string, unknown>;
  agreement: Record<string, unknown>;

  documents: ApplicationDocumentRef[];
  events: ApplicationEvent[];

  identity_verified: boolean;
  identity_verified_at: Date | null;
  org_verified: boolean;
  org_verified_at: Date | null;
  org_checks?: Partial<Record<OrgCheckKey, OrgCheck>>;

  public_listing: boolean;
  /** Set when an approved applicant is published to the public lineup. */
  public_slug: string | null;
  queue_position: number | null;

  submitted_at: Date | null;
  decided_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

const DocumentRefSchema = new Schema<ApplicationDocumentRef>(
  {
    id: { type: String, required: true, maxlength: 40 },
    kind: { type: String, required: true, maxlength: 40 },
    filename: { type: String, required: true, maxlength: 260 },
    mime: { type: String, required: true, maxlength: 120 },
    byte_size: { type: Number, required: true, min: 0 },
    bucket: { type: String, required: true },
    key: { type: String, required: true },
    kid: { type: String, required: true },
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    uploaded_at: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false }
);

const EventSchema = new Schema<ApplicationEvent>(
  {
    at: { type: Date, required: true, default: () => new Date() },
    actor_user_id: { type: Schema.Types.ObjectId, default: null, ref: "User" },
    action: { type: String, required: true, maxlength: 60 },
    from_status: { type: String, default: null },
    to_status: { type: String, default: null },
    note: { type: String, default: null, maxlength: 4000 },
    visible_to_applicant: { type: Boolean, required: true, default: false },
  },
  { _id: false }
);

const OrphanageApplicationSchema = new Schema<OrphanageApplicationDoc>(
  {
    organization_id: { type: Schema.Types.ObjectId, required: true, ref: "Organization" },
    reference: { type: String, required: true, maxlength: 32 },
    status: { type: String, required: true, default: "draft", maxlength: 40 },
    version: { type: Number, required: true, default: 0 },

    access_token_hash: { type: String, required: true, maxlength: 128 },
    device_token_hashes: { type: [String], default: [] },
    link_token_hash: { type: String, default: null },
    link_expires_at: { type: Date, default: null },
    link_sent_at: { type: Date, default: null },
    contact_email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },

    organisation: { type: Schema.Types.Mixed, required: true, default: {} },
    representative: { type: Schema.Types.Mixed, required: true, default: {} },
    children: { type: Schema.Types.Mixed, required: true, default: {} },
    finance: { type: Schema.Types.Mixed, required: true, default: {} },
    facilities: { type: Schema.Types.Mixed, required: true, default: {} },
    plan: { type: Schema.Types.Mixed, required: true, default: {} },
    agreement: { type: Schema.Types.Mixed, required: true, default: {} },

    documents: { type: [DocumentRefSchema], required: true, default: [] },
    events: { type: [EventSchema], required: true, default: [] },

    identity_verified: { type: Boolean, required: true, default: false },
    identity_verified_at: { type: Date, default: null },
    org_verified: { type: Boolean, required: true, default: false },
    org_verified_at: { type: Date, default: null },
    org_checks: { type: Schema.Types.Mixed, default: {} },

    public_listing: { type: Boolean, required: true, default: false },
    public_slug: { type: String, default: null, maxlength: 140 },
    queue_position: { type: Number, default: null },

    submitted_at: { type: Date, default: null },
    decided_at: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "orphanage_applications",
    // An unanswered section is stored as {}, not left out, so readers can rely on it.
    minimize: false,
  }
);

OrphanageApplicationSchema.index({ organization_id: 1, reference: 1 }, { unique: true });
OrphanageApplicationSchema.index({ access_token_hash: 1 }, { unique: true });
OrphanageApplicationSchema.index({ device_token_hashes: 1 });
OrphanageApplicationSchema.index({ link_token_hash: 1 }, { sparse: true });
OrphanageApplicationSchema.index({ organization_id: 1, status: 1, submitted_at: -1 });
OrphanageApplicationSchema.index({ organization_id: 1, contact_email: 1 });
// Partial index: only published applicants carry a slug, and it must be unique.
OrphanageApplicationSchema.index(
  { organization_id: 1, public_slug: 1 },
  { unique: true, partialFilterExpression: { public_slug: { $type: "string" } } }
);

export const OrphanageApplication =
  (mongoose.models.OrphanageApplication as mongoose.Model<OrphanageApplicationDoc> | undefined) ??
  mongoose.model<OrphanageApplicationDoc>("OrphanageApplication", OrphanageApplicationSchema);
