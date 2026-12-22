import mongoose, { Schema } from "mongoose";
import type { VerificationResult } from "@shared/schemas/applications.js";

// =============================================================================
// Persona identity-verification record.
//
// One row per Persona inquiry. `result` only ever carries what Persona itself
// reported — there is no code path, admin screen or API route that sets it to
// "verified" on any other basis. Raw identity documents are never stored here
// or anywhere else; Persona holds them and we keep the reference.
// =============================================================================

export type VerificationRecordDoc = {
  _id: mongoose.Types.ObjectId;
  organization_id: mongoose.Types.ObjectId;
  application_id: mongoose.Types.ObjectId;
  /** Persona's inquiry id, e.g. inq_xxx. Unique so webhooks stay idempotent. */
  inquiry_id: string;
  /** The Persona template the inquiry was created against. */
  template_id: string | null;
  result: VerificationResult;
  /** Persona's own status string, kept verbatim for support and audit. */
  provider_status: string | null;
  /** Persona's decline/failure reason, where it gives one. */
  provider_reason: string | null;
  person_name: string | null;
  started_at: Date;
  completed_at: Date | null;
  /** Monotonic guard so an out-of-order webhook cannot regress the result. */
  last_event_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

const VerificationRecordSchema = new Schema<VerificationRecordDoc>(
  {
    organization_id: { type: Schema.Types.ObjectId, required: true, ref: "Organization" },
    application_id: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "OrphanageApplication",
    },
    inquiry_id: { type: String, required: true, maxlength: 128 },
    template_id: { type: String, default: null, maxlength: 128 },
    result: { type: String, required: true, default: "pending", maxlength: 24 },
    provider_status: { type: String, default: null, maxlength: 64 },
    provider_reason: { type: String, default: null, maxlength: 500 },
    person_name: { type: String, default: null, maxlength: 160 },
    started_at: { type: Date, required: true, default: () => new Date() },
    completed_at: { type: Date, default: null },
    last_event_at: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "verification_records",
  }
);

VerificationRecordSchema.index({ inquiry_id: 1 }, { unique: true });
VerificationRecordSchema.index({ organization_id: 1, result: 1, updated_at: -1 });
VerificationRecordSchema.index({ application_id: 1, started_at: -1 });

export const VerificationRecord =
  (mongoose.models.VerificationRecord as mongoose.Model<VerificationRecordDoc> | undefined) ??
  mongoose.model<VerificationRecordDoc>("VerificationRecord", VerificationRecordSchema);
