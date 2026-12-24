import mongoose, { Schema } from "mongoose";
import {
  AGREEMENT_STATUSES,
  MOVEMENT_STATUSES,
  type AgreementStatus,
  type MovementStatus,
} from "@shared/schemas/funding.js";

type Id = mongoose.Types.ObjectId;

export type Signature = { user_id: Id; full_name: string; at: Date; ip: string; hash: string };
export type FundingPause = {
  id: Id;
  reason: string;
  requested_by: Id;
  requested_at: Date;
  status: "requested" | "granted" | "declined";
  until: string | null;
  note: string;
  decided_by: Id | null;
  decided_at: Date | null;
};

/** The contract. Everything covered by `hash` is fixed from the moment it is offered. */
export type FundingAgreementDoc = {
  _id: Id;
  organization_id: Id;
  partner_id: Id;
  reference: string;
  status: AgreementStatus;
  title: string;
  terms: string;
  currency: string;
  amount_cents: number;
  fund_id: Id;
  stages: { _id: Id; title: string; amount_cents: number; milestone_id: Id | null }[];
  schedule: { due_on: string; amount_cents: number }[];
  hash: string | null;
  foundation_signature: Signature | null;
  partner_signature: Signature | null;
  pauses: FundingPause[];
  closing_note: string;
  created_by: Id;
  /** Raised by every change and every posting, so two cannot pass at once. */
  version: number;
  created_at: Date;
  updated_at: Date;
};

const SignatureSchema = new Schema<Signature>(
  {
    user_id: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    full_name: { type: String, required: true, maxlength: 160 },
    at: { type: Date, required: true },
    ip: { type: String, default: "", maxlength: 64 },
    hash: { type: String, required: true, maxlength: 64 },
  },
  { _id: false }
);

const AgreementSchema = new Schema<FundingAgreementDoc>(
  {
    organization_id: { type: Schema.Types.ObjectId, required: true, ref: "Organization" },
    partner_id: { type: Schema.Types.ObjectId, required: true, ref: "Partner" },
    reference: { type: String, required: true, maxlength: 32 },
    status: { type: String, enum: AGREEMENT_STATUSES, default: "draft", required: true },
    title: { type: String, required: true, maxlength: 200 },
    terms: { type: String, required: true, maxlength: 60_000 },
    currency: { type: String, required: true, maxlength: 3 },
    amount_cents: { type: Number, required: true, min: 1 },
    fund_id: { type: Schema.Types.ObjectId, required: true, ref: "Fund" },
    stages: [
      new Schema({
        title: { type: String, required: true, maxlength: 200 },
        amount_cents: { type: Number, required: true, min: 1 },
        milestone_id: { type: Schema.Types.ObjectId, ref: "PartnerMilestone", default: null },
      }),
    ],
    schedule: [
      new Schema(
        { due_on: { type: String, required: true, maxlength: 10 }, amount_cents: { type: Number, required: true, min: 1 } },
        { _id: false }
      ),
    ],
    hash: { type: String, default: null, maxlength: 64 },
    foundation_signature: { type: SignatureSchema, default: null },
    partner_signature: { type: SignatureSchema, default: null },
    pauses: [
      new Schema<FundingPause>(
        {
          id: { type: Schema.Types.ObjectId, required: true },
          reason: { type: String, required: true, maxlength: 1000 },
          requested_by: { type: Schema.Types.ObjectId, required: true, ref: "User" },
          requested_at: { type: Date, required: true },
          status: { type: String, enum: ["requested", "granted", "declined"], required: true },
          until: { type: String, default: null, maxlength: 10 },
          note: { type: String, default: "", maxlength: 1000 },
          decided_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
          decided_at: { type: Date, default: null },
        },
        { _id: false }
      ),
    ],
    closing_note: { type: String, default: "", maxlength: 1000 },
    created_by: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    version: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, collection: "funding_agreements" }
);
AgreementSchema.index({ organization_id: 1, reference: 1 }, { unique: true });
AgreementSchema.index({ partner_id: 1, created_at: -1 });

/** One release or one repayment, from request to the books. */
export type FundingMovementDoc = {
  _id: Id;
  organization_id: Id;
  partner_id: Id;
  agreement_id: Id;
  kind: "release" | "repayment";
  stage_id: Id | null;
  status: MovementStatus;
  /** True until rejected or reversed. One live release per stage. */
  live: boolean;
  amount_cents: number;
  paid_on: string | null;
  reference: string;
  note: string;
  reported_by: Id | null;
  requested_by: Id | null;
  approvals: { by: Id; at: Date }[];
  recorded_by: Id | null;
  recorded_at: Date | null;
  transaction_id: Id | null;
  receipt: string | null;
  reason: string;
  reversal_transaction_id: Id | null;
  created_at: Date;
  updated_at: Date;
};

const user = { type: Schema.Types.ObjectId, ref: "User", default: null };
const transaction = { type: Schema.Types.ObjectId, ref: "FinancialTransaction", default: null };
const MovementSchema = new Schema<FundingMovementDoc>(
  {
    organization_id: { type: Schema.Types.ObjectId, required: true, ref: "Organization" },
    partner_id: { type: Schema.Types.ObjectId, required: true, ref: "Partner" },
    agreement_id: { type: Schema.Types.ObjectId, required: true, ref: "FundingAgreement" },
    kind: { type: String, enum: ["release", "repayment"], required: true },
    stage_id: { type: Schema.Types.ObjectId, default: null },
    status: { type: String, enum: MOVEMENT_STATUSES, required: true },
    live: { type: Boolean, default: true },
    amount_cents: { type: Number, required: true, min: 1 },
    paid_on: { type: String, default: null, maxlength: 10 },
    reference: { type: String, default: "", maxlength: 120 },
    note: { type: String, default: "", maxlength: 1000 },
    reported_by: user,
    requested_by: user,
    approvals: [
      new Schema(
        { by: { type: Schema.Types.ObjectId, required: true, ref: "User" }, at: { type: Date, required: true } },
        { _id: false }
      ),
    ],
    recorded_by: user,
    recorded_at: { type: Date, default: null },
    transaction_id: transaction,
    receipt: { type: String, default: null, maxlength: 32 },
    reason: { type: String, default: "", maxlength: 1000 },
    reversal_transaction_id: transaction,
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, collection: "funding_movements" }
);
MovementSchema.index({ agreement_id: 1, created_at: -1 });
MovementSchema.index({ partner_id: 1, created_at: -1 });
MovementSchema.index(
  { agreement_id: 1, stage_id: 1 },
  { unique: true, partialFilterExpression: { live: true, stage_id: { $type: "objectId" } } }
);

export const FundingAgreement =
  (mongoose.models.FundingAgreement as mongoose.Model<FundingAgreementDoc> | undefined) ??
  mongoose.model<FundingAgreementDoc>("FundingAgreement", AgreementSchema);
export const FundingMovement =
  (mongoose.models.FundingMovement as mongoose.Model<FundingMovementDoc> | undefined) ??
  mongoose.model<FundingMovementDoc>("FundingMovement", MovementSchema);
