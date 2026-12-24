import mongoose, { Schema, type Model } from "mongoose";
import {
  ACHIEVEMENT_STATUSES,
  MILESTONE_STATUSES,
  REPORT_STATUSES,
  REQUEST_KINDS,
  type AchievementStatus,
  type MilestoneStatus,
  type ReportDraftData,
  type ReportStatus,
  type RequestKind,
} from "@shared/schemas/partners.js";

// =============================================================================
// Partner homes and what they record. Every child record carries `partner_id`,
// and every query a home makes is filtered by the partner on its login.
// =============================================================================

type Id = mongoose.Types.ObjectId;
type Base = { _id: Id; organization_id: Id; created_at: Date; updated_at: Date };

export type PartnerDoc = Base & {
  application_id: Id;
  name: string;
  country: string;
  region: string;
  project_title: string;
  /** Currency the home reports in. */
  currency: string;
  /** First month a report is expected for. */
  first_period: string;
  /** From the application, then from each approved report. */
  children_supported: number | null;
  status: "active" | "closed";
  profile: { about: string; phone: string; email: string; website: string };
};

/** Encrypted. `kid`, `iv` and `tag` are what is needed to decrypt it. */
export type PartnerPhoto = {
  id: string;
  mime: string;
  byte_size: number;
  bucket: string;
  key: string;
  kid: string;
  iv: string;
  tag: string;
};

export type PartnerReportDoc = Base & {
  partner_id: Id;
  period: string;
  status: ReportStatus;
  data: ReportDraftData;
  photos: PartnerPhoto[];
  version: number;
  submitted_at: Date | null;
  submitted_by: Id | null;
  review_note: string;
  reviewed_at: Date | null;
  reviewed_by: Id | null;
};

export type PartnerMilestoneDoc = Base & {
  partner_id: Id;
  title: string;
  detail: string;
  due_on: string | null;
  status: MilestoneStatus;
  partner_note: string;
  staff_note: string;
  done_at: Date | null;
};

export type PartnerMessage = { at: Date; by: Id; from: "partner" | "staff"; name: string; message: string };

export type AssistanceRequestDoc = Base & {
  partner_id: Id;
  kind: RequestKind;
  subject: string;
  closed: boolean;
  messages: PartnerMessage[];
};

export type PartnerAchievementDoc = Base & {
  partner_id: Id;
  title: string;
  story: string;
  happened_on: string;
  status: AchievementStatus;
  staff_note: string;
  decided_by: Id | null;
  decided_at: Date | null;
};

const id = (ref: string) => ({ type: Schema.Types.ObjectId, required: true, ref });
const maybeId = { type: Schema.Types.ObjectId, default: null, ref: "User" };
const text = (max: number) => ({ type: String, default: "", maxlength: max });
const options = (collection: string) => ({
  timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  collection,
});
const owned = { organization_id: id("Organization"), partner_id: id("Partner") };

function model<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}

const PartnerSchema = new Schema<PartnerDoc>(
  {
    organization_id: id("Organization"),
    application_id: id("OrphanageApplication"),
    name: { type: String, required: true, maxlength: 200 },
    country: text(80),
    region: text(120),
    project_title: text(200),
    currency: { type: String, required: true, minlength: 3, maxlength: 3 },
    first_period: { type: String, required: true, maxlength: 7 },
    children_supported: { type: Number, default: null, min: 0 },
    status: { type: String, enum: ["active", "closed"], required: true, default: "active" },
    profile: { about: text(3000), phone: text(32), email: text(254), website: text(300) },
  },
  options("partners")
);
PartnerSchema.index({ application_id: 1 }, { unique: true });
PartnerSchema.index({ organization_id: 1, status: 1, name: 1 });
export const Partner = model("Partner", PartnerSchema);

const PartnerReportSchema = new Schema<PartnerReportDoc>(
  {
    ...owned,
    period: { type: String, required: true, maxlength: 7 },
    status: { type: String, enum: REPORT_STATUSES, required: true, default: "draft" },
    data: { type: Schema.Types.Mixed, default: {} },
    photos: {
      type: [
        new Schema<PartnerPhoto>(
          {
            id: { type: String, required: true },
            mime: { type: String, required: true },
            byte_size: { type: Number, required: true },
            bucket: { type: String, required: true },
            key: { type: String, required: true },
            kid: { type: String, required: true },
            iv: { type: String, required: true },
            tag: { type: String, required: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    version: { type: Number, required: true, default: 0 },
    submitted_at: { type: Date, default: null },
    submitted_by: maybeId,
    review_note: text(2000),
    reviewed_at: { type: Date, default: null },
    reviewed_by: maybeId,
  },
  options("partner_reports")
);
PartnerReportSchema.index({ partner_id: 1, period: 1 }, { unique: true });
PartnerReportSchema.index({ organization_id: 1, status: 1 });
export const PartnerReport = model("PartnerReport", PartnerReportSchema);

const PartnerMilestoneSchema = new Schema<PartnerMilestoneDoc>(
  {
    ...owned,
    title: { type: String, required: true, maxlength: 200 },
    detail: text(2000),
    due_on: { type: String, default: null, maxlength: 10 },
    status: { type: String, enum: MILESTONE_STATUSES, required: true, default: "planned" },
    partner_note: text(1000),
    staff_note: text(1000),
    done_at: { type: Date, default: null },
  },
  options("partner_milestones")
);
PartnerMilestoneSchema.index({ partner_id: 1, due_on: 1 });
export const PartnerMilestone = model("PartnerMilestone", PartnerMilestoneSchema);

const AssistanceRequestSchema = new Schema<AssistanceRequestDoc>(
  {
    ...owned,
    kind: { type: String, enum: REQUEST_KINDS, required: true },
    subject: { type: String, required: true, maxlength: 160 },
    closed: { type: Boolean, required: true, default: false },
    messages: {
      type: [
        new Schema<PartnerMessage>(
          {
            at: { type: Date, required: true },
            by: id("User"),
            from: { type: String, enum: ["partner", "staff"], required: true },
            name: text(120),
            message: { type: String, required: true, maxlength: 4000 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
  },
  options("assistance_requests")
);
AssistanceRequestSchema.index({ partner_id: 1, closed: 1, updated_at: -1 });
export const AssistanceRequest = model("AssistanceRequest", AssistanceRequestSchema);

const PartnerAchievementSchema = new Schema<PartnerAchievementDoc>(
  {
    ...owned,
    title: { type: String, required: true, maxlength: 160 },
    story: { type: String, required: true, maxlength: 3000 },
    happened_on: { type: String, required: true, maxlength: 10 },
    status: { type: String, enum: ACHIEVEMENT_STATUSES, required: true, default: "submitted" },
    staff_note: text(1000),
    decided_by: maybeId,
    decided_at: { type: Date, default: null },
  },
  options("partner_achievements")
);
PartnerAchievementSchema.index({ partner_id: 1, status: 1, happened_on: -1 });
export const PartnerAchievement = model("PartnerAchievement", PartnerAchievementSchema);
