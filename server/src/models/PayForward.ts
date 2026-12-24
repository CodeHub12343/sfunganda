import mongoose, { Schema } from "mongoose";
import {
  CONTRIBUTION_STATUSES,
  SURPLUS_BASES,
  type Assessment,
  type ContributionStatus,
  type PayForwardRules,
} from "@shared/schemas/payForward.js";

type Id = mongoose.Types.ObjectId;
const ref = (model: string, required = false) => ({
  type: Schema.Types.ObjectId,
  ref: model,
  ...(required ? { required: true } : { default: null }),
});
const options = (collection: string) => ({
  timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  collection,
});

/** Rules are never edited: a change is a new row, so old decisions keep theirs. */
export type PayForwardRulesDoc = Omit<PayForwardRules, "fund_id"> & {
  _id: Id;
  organization_id: Id;
  fund_id: Id;
  proposed_by: Id;
  confirmed_by: Id | null;
  confirmed_at: Date | null;
  created_at: Date;
};
const RulesSchema = new Schema<PayForwardRulesDoc>(
  {
    organization_id: ref("Organization", true),
    reserve_months: { type: Number, required: true, min: 1 },
    surplus_basis: { type: String, enum: SURPLUS_BASES, required: true },
    share_bps: { type: Number, required: true, min: 1, max: 10_000 },
    review_months: { type: Number, required: true, min: 1 },
    duration_months: { type: Number, required: true, min: 1 },
    fund_id: ref("Fund", true),
    agreed_note: { type: String, required: true, maxlength: 1000 },
    proposed_by: ref("User", true),
    confirmed_by: ref("User"),
    confirmed_at: { type: Date, default: null },
  },
  options("pay_forward_rules")
);
RulesSchema.index({ organization_id: 1, confirmed_at: -1 });

export type SustainabilityAssessmentDoc = {
  _id: Id;
  organization_id: Id;
  partner_id: Id;
  rules_id: Id;
  periods: string[];
  currency: string;
  reserve_cents: number;
  reserve_seen_on: string;
  /** The calculation as it was shown to the person who approved it. */
  result: Assessment;
  note: string;
  status: "submitted" | "approved" | "declined";
  made_by: Id;
  decided_by: Id | null;
  decided_at: Date | null;
  decision_note: string;
  created_at: Date;
};
const AssessmentSchema = new Schema<SustainabilityAssessmentDoc>(
  {
    organization_id: ref("Organization", true),
    partner_id: ref("Partner", true),
    rules_id: ref("PayForwardRules", true),
    periods: { type: [String], required: true },
    currency: { type: String, required: true, maxlength: 3 },
    reserve_cents: { type: Number, required: true, min: 0 },
    reserve_seen_on: { type: String, required: true, maxlength: 10 },
    result: { type: Schema.Types.Mixed, required: true },
    note: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ["submitted", "approved", "declined"], default: "submitted" },
    made_by: ref("User", true),
    decided_by: ref("User"),
    decided_at: { type: Date, default: null },
    decision_note: { type: String, default: "", maxlength: 1000 },
  },
  options("sustainability_assessments")
);
AssessmentSchema.index({ partner_id: 1, created_at: -1 });

/** One gift from one home to the next, with its whole trail. */
export type PayForwardContributionDoc = {
  _id: Id;
  organization_id: Id;
  reference: string;
  partner_id: Id;
  assessment_id: Id;
  /** The months this gift comes from. */
  periods: string[];
  /** The application of the home that is helped, always from the public lineup. */
  recipient_id: Id;
  recipient_name: string;
  status: ContributionStatus;
  live: boolean;
  /** In the giving home's currency. */
  amount_cents: number;
  currency: string;
  /** In the foundation's currency, once the money arrived. */
  received_cents: number | null;
  received_on: string | null;
  received_reference: string;
  passed_on: string | null;
  passed_reference: string;
  fund_id: Id;
  proposed_by: Id;
  approved_by: Id | null;
  accepted_by: Id | null;
  accepted_at: Date | null;
  received_by: Id | null;
  clearances: { by: Id; at: Date }[];
  passed_by: Id | null;
  receipt_in: string | null;
  receipt_out: string | null;
  transaction_in: Id | null;
  transaction_out: Id | null;
  reason: string;
  created_at: Date;
  updated_at: Date;
};
const text = (max: number) => ({ type: String, default: "", maxlength: max });
const maybe = (max: number) => ({ type: String, default: null, maxlength: max });
const ContributionSchema = new Schema<PayForwardContributionDoc>(
  {
    organization_id: ref("Organization", true),
    reference: { type: String, required: true, maxlength: 32 },
    partner_id: ref("Partner", true),
    assessment_id: ref("SustainabilityAssessment", true),
    periods: { type: [String], required: true },
    recipient_id: ref("OrphanageApplication", true),
    recipient_name: { type: String, required: true, maxlength: 200 },
    status: { type: String, enum: CONTRIBUTION_STATUSES, default: "proposed" },
    live: { type: Boolean, default: true },
    amount_cents: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, maxlength: 3 },
    received_cents: { type: Number, default: null },
    received_on: maybe(10),
    received_reference: text(120),
    passed_on: maybe(10),
    passed_reference: text(120),
    fund_id: ref("Fund", true),
    proposed_by: ref("User", true),
    approved_by: ref("User"),
    accepted_by: ref("User"),
    accepted_at: { type: Date, default: null },
    received_by: ref("User"),
    clearances: [new Schema({ by: ref("User", true), at: { type: Date, required: true } }, { _id: false })],
    passed_by: ref("User"),
    receipt_in: maybe(32),
    receipt_out: maybe(32),
    transaction_in: ref("FinancialTransaction"),
    transaction_out: ref("FinancialTransaction"),
    reason: text(1000),
  },
  options("pay_forward_contributions")
);
ContributionSchema.index({ organization_id: 1, reference: 1 }, { unique: true });
ContributionSchema.index({ partner_id: 1, created_at: -1 });
// A month's surplus can be shared once, whichever review it was counted in.
ContributionSchema.index({ partner_id: 1, periods: 1 }, { unique: true, partialFilterExpression: { live: true } });

const model = <T>(name: string, schema: Schema<T>) =>
  (mongoose.models[name] as mongoose.Model<T> | undefined) ?? mongoose.model<T>(name, schema);
export const PayForwardRulesModel = model("PayForwardRules", RulesSchema);
export const SustainabilityAssessment = model("SustainabilityAssessment", AssessmentSchema);
export const PayForwardContribution = model("PayForwardContribution", ContributionSchema);
