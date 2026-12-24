import { z } from "zod";
import { currency, email, nonEmpty, objectId } from "./common.js";

// =============================================================================
// Partner homes: approved orphanages with their own dashboard.
//
// Money is a whole number of hundredths in the home's own currency. Nothing is
// converted here; a converted figure needs a recorded exchange rate.
// =============================================================================

/** "2026-12" */
export const period = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "invalid month");

/** A month's report is due by this day of the next month. */
export const REPORT_DUE_DAY = 10;

export const currentPeriod = (now = new Date()): string => now.toISOString().slice(0, 7);

export function nextPeriod(p: string): string {
  const [y, m] = p.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
}

export function reportDue(p: string): string {
  return `${nextPeriod(p)}-${String(REPORT_DUE_DAY).padStart(2, "0")}`;
}

/** Every month a home has to report on so far, newest first. */
export function periodsSince(first: string, now = new Date()): string[] {
  const out: string[] = [];
  for (let p = first; p <= currentPeriod(now) && out.length < 600; p = nextPeriod(p)) out.push(p);
  return out.reverse();
}

export const isPastDue = (p: string, now = new Date()): boolean =>
  now.toISOString().slice(0, 10) > reportDue(p);

export const REPORT_STATUSES = ["draft", "submitted", "changes_requested", "approved"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const INCOME_FIELDS = ["income_project_cents", "income_donations_cents", "income_other_cents"] as const;
export const COST_FIELDS = [
  "cost_food_cents",
  "cost_education_cents",
  "cost_health_cents",
  "cost_housing_cents",
  "cost_project_cents",
  "cost_other_cents",
] as const;
export const MONEY_FIELDS = [...INCOME_FIELDS, ...COST_FIELDS] as const;
export type MoneyField = (typeof MONEY_FIELDS)[number];

const amount = z.number().int().min(0).max(100_000_000_000_000);
const money = Object.fromEntries(MONEY_FIELDS.map((f) => [f, amount])) as Record<MoneyField, typeof amount>;

/** Required to send a report. A draft may leave any of it out. */
export const reportData = z.object({
  ...money,
  children_supported: z.number().int().min(0).max(100_000),
  progress: nonEmpty(4000),
  problems: z.string().max(4000).trim(),
});
export type ReportData = z.infer<typeof reportData>;

export const reportDraftData = z.object({
  ...(Object.fromEntries(MONEY_FIELDS.map((f) => [f, amount.nullable()])) as Record<
    MoneyField,
    z.ZodNullable<typeof amount>
  >),
  children_supported: z.number().int().min(0).max(100_000).nullable(),
  progress: z.string().max(4000).trim(),
  problems: z.string().max(4000).trim(),
}).partial();
export type ReportDraftData = z.infer<typeof reportDraftData>;

export const reportSaveBody = z.object({ data: reportDraftData, submit: z.boolean().default(false) });

export const MAX_REPORT_PHOTOS = 8;
export const photoId = z.string().uuid();

export const reportReviewBody = z
  .object({
    version: z.number().int().min(0),
    approve: z.boolean(),
    note: z.string().max(2000).trim().default(""),
  })
  .refine((b) => b.approve || b.note !== "", { path: ["note"], message: "say what needs to change" });

/* ───── Profile ───── */

export const partnerProfileBody = z.object({
  about: z.string().max(3000).trim(),
  phone: z.string().max(32).trim(),
  email: email.or(z.literal("")),
  website: z
    .string()
    .max(300)
    .trim()
    .regex(/^(https?:\/\/\S+)?$/i, "start the address with https://"),
});

/* ───── Milestones ───── */

export const MILESTONE_STATUSES = ["planned", "in_progress", "ready", "done"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

const day = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), "invalid date");

export const milestoneBody = z.object({
  title: nonEmpty(200),
  detail: z.string().max(2000).trim().default(""),
  due_on: day.nullable().default(null),
});
/** A home can say work has started or is ready to check. Only staff say done. */
export const milestoneProgressBody = z.object({
  status: z.enum(["in_progress", "ready"]),
  note: z.string().max(1000).trim().default(""),
});
export const milestoneCheckBody = z.object({
  done: z.boolean(),
  note: z.string().max(1000).trim().default(""),
});

/* ───── Requests for help and messages ───── */

export const REQUEST_KINDS = ["question", "advice", "equipment", "urgent"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const MAX_REPLIES = 200;

export const requestBody = z.object({
  kind: z.enum(REQUEST_KINDS),
  subject: nonEmpty(160),
  message: nonEmpty(4000),
});
export const replyBody = z.object({ message: nonEmpty(4000) });
export const requestStatusBody = z.object({ closed: z.boolean() });

/* ───── Achievements ───── */

export const ACHIEVEMENT_STATUSES = ["submitted", "published", "declined", "withdrawn"] as const;
export type AchievementStatus = (typeof ACHIEVEMENT_STATUSES)[number];

export const achievementBody = z.object({
  title: nonEmpty(160),
  story: nonEmpty(3000),
  happened_on: day,
});
export const achievementDecisionBody = z
  .object({ publish: z.boolean(), note: z.string().max(1000).trim().default("") })
  .refine((b) => b.publish || b.note !== "", { path: ["note"], message: "say why" });

/* ───── Staff ───── */

export const partnerCreateBody = z.object({
  application_id: objectId,
  currency,
  first_period: period,
});
export const partnerInviteBody = z.object({ email, display_name: nonEmpty(120) });
export const partnerStatusBody = z.object({ active: z.boolean() });
