import mongoose, { Schema } from "mongoose";
import type {
  CaptureSource,
  VerificationChecklist,
  VerificationImageKind,
  VerificationResult,
} from "@shared/schemas/verifications.js";
import type { EncryptedIdentityField } from "@/services/identityCrypto.js";

// =============================================================================
// Identity check for an application's authorised representative.
//
// One row per attempt. The applicant captures an ID document and selfies; a
// founder or director compares them and decides. `result` becomes "verified"
// in exactly one place: decideVerification() in services/verifications.ts.
//
// The photos are the most sensitive thing this platform holds after the
// children's records. They are encrypted before they reach object storage,
// only ever served through an audited staff route, and deleted on a schedule
// (`purge_after`). This row keeps the decision, not the document.
// =============================================================================

export type VerificationImage = {
  bucket: string;
  key: string;
  /** AES-256-GCM envelope. The ciphertext is the stored object. */
  kid: string;
  iv: string;
  tag: string;
  byte_size: number;
  width: number;
  height: number;
  /** Keyed hash, used only to spot the same photo on another application. */
  fingerprint: string;
  /** Reported by the applicant's browser, so a hint and not proof. */
  source: CaptureSource;
  captured_at: Date;
};

export type VerificationRecordDoc = {
  _id: mongoose.Types.ObjectId;
  organization_id: mongoose.Types.ObjectId;
  application_id: mongoose.Types.ObjectId;
  /** Public reference, e.g. VER-7K2M9QXA. */
  inquiry_id: string;
  attempt: number;
  version: number;
  result: VerificationResult;
  /** True while pending or processing. At most one open row per application. */
  open: boolean;

  person_name: string;
  document_type: string;
  document_country: string;
  /** Encrypted date of birth. Cleared together with the photos. */
  date_of_birth: EncryptedIdentityField | null;
  images: Partial<Record<VerificationImageKind, VerificationImage>>;
  consent_at: Date;

  started_at: Date;
  submitted_at: Date | null;
  completed_at: Date | null;

  decided_by: mongoose.Types.ObjectId | null;
  checklist: VerificationChecklist | null;
  reason_code: string | null;
  /** Shown to the applicant. */
  applicant_message: string | null;
  /** Staff only. */
  internal_note: string | null;

  purge_after: Date | null;
  purged_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

const VerificationRecordSchema = new Schema<VerificationRecordDoc>(
  {
    organization_id: { type: Schema.Types.ObjectId, required: true, ref: "Organization" },
    application_id: { type: Schema.Types.ObjectId, required: true, ref: "OrphanageApplication" },
    inquiry_id: { type: String, required: true, maxlength: 32 },
    attempt: { type: Number, required: true, min: 1 },
    version: { type: Number, required: true, default: 0 },
    result: { type: String, required: true, default: "pending", maxlength: 24 },
    open: { type: Boolean, required: true, default: true },

    person_name: { type: String, required: true, maxlength: 160 },
    document_type: { type: String, required: true, maxlength: 40 },
    document_country: { type: String, required: true, maxlength: 80 },
    date_of_birth: { type: Schema.Types.Mixed, default: null },
    images: { type: Schema.Types.Mixed, required: true, default: () => ({}) },
    consent_at: { type: Date, required: true },

    started_at: { type: Date, required: true, default: () => new Date() },
    submitted_at: { type: Date, default: null },
    completed_at: { type: Date, default: null },

    decided_by: { type: Schema.Types.ObjectId, default: null, ref: "User" },
    checklist: { type: Schema.Types.Mixed, default: null },
    reason_code: { type: String, default: null, maxlength: 40 },
    applicant_message: { type: String, default: null, maxlength: 1000 },
    internal_note: { type: String, default: null, maxlength: 2000 },

    purge_after: { type: Date, default: null },
    purged_at: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "verification_records",
    minimize: false,
  }
);

VerificationRecordSchema.index({ inquiry_id: 1 }, { unique: true });
VerificationRecordSchema.index({ application_id: 1, attempt: 1 }, { unique: true });
VerificationRecordSchema.index(
  { application_id: 1 },
  { unique: true, partialFilterExpression: { open: true }, name: "one_open_per_application" }
);
VerificationRecordSchema.index({ organization_id: 1, result: 1, submitted_at: 1 });
VerificationRecordSchema.index({ purged_at: 1, purge_after: 1 });

export const VerificationRecord =
  (mongoose.models.VerificationRecord as mongoose.Model<VerificationRecordDoc> | undefined) ??
  mongoose.model<VerificationRecordDoc>("VerificationRecord", VerificationRecordSchema);
