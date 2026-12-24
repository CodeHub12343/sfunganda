import { z } from "zod";
import { nonEmpty, objectId } from "./common.js";
import { INCOME_FIELDS, type ReportDraftData } from "./partners.js";

// =============================================================================
// Pay it forward: a home that is safely self-sustaining helps the next one.
//
// The rules have no defaults on purpose. The founder decides them; until then
// nothing here can run. Reviews are in the home's own currency, like its
// reports. Money that arrives is recorded in the foundation's currency.
// =============================================================================

export const SURPLUS_BASES = ["after_essentials", "after_all_costs"] as const;
export type SurplusBasis = (typeof SURPLUS_BASES)[number];

export const rulesBody = z.object({
  /** Months of essential costs a home must always keep. */
  reserve_months: z.number().int().min(1).max(60),
  surplus_basis: z.enum(SURPLUS_BASES),
  /** Share of the surplus, in hundredths of a percent. */
  share_bps: z.number().int().min(1).max(10_000),
  /** Approved monthly reports looked at in one review. */
  review_months: z.number().int().min(1).max(24),
  /** How long a home contributes, counted from its first contribution. */
  duration_months: z.number().int().min(1).max(600),
  fund_id: objectId,
  agreed_note: nonEmpty(1000),
});
export type PayForwardRules = z.infer<typeof rulesBody>;

const cents = z.number().int().positive().max(100_000_000_000_000);
const pastDate = z
  .string()
  .date()
  .refine((d) => d <= new Date().toISOString().slice(0, 10), "the date cannot be in the future");

export const assessmentBody = z.object({
  reserve_cents: z.number().int().min(0).max(100_000_000_000_000),
  reserve_seen_on: pastDate,
  note: nonEmpty(2000),
});
export const assessmentDecisionBody = z.object({ approve: z.boolean(), note: nonEmpty(1000) });
export const contributionBody = z.object({ assessment_id: objectId, recipient_id: objectId, amount_cents: cents });
export const receivedBody = z.object({
  /** What reached the foundation's account, in the foundation's currency. */
  received_cents: cents.max(100_000_000_000),
  paid_on: pastDate,
  reference: nonEmpty(120),
});
export const passedOnBody = z.object({ paid_on: pastDate, reference: nonEmpty(120) });
export const acceptBody = z.object({ agree: z.literal(true) });

export const CONTRIBUTION_STATUSES = [
  "proposed",
  "approved",
  "accepted",
  "received",
  "cleared",
  "passed_on",
  "refused",
  "declined",
] as const;
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number];

const ESSENTIALS = ["cost_food_cents", "cost_education_cents", "cost_health_cents", "cost_housing_cents"] as const;
const OTHERS = ["cost_project_cents", "cost_other_cents"] as const;

export type Assessment = {
  income_cents: number;
  essential_cents: number;
  other_cents: number;
  surplus_cents: number;
  /** Essential costs of an average month, rounded up. */
  monthly_essential_cents: number;
  reserve_needed_cents: number;
  /** The most the home may give. Zero when it is not ready. */
  limit_cents: number;
  trend: "growing" | "steady" | "falling" | null;
  problems: ("no_surplus" | "below_reserve")[];
};

/** Reports oldest first. Rounding always favours the children's reserve. */
export function assess(
  reports: ReportDraftData[],
  reserve_cents: number,
  rules: Pick<PayForwardRules, "reserve_months" | "surplus_basis" | "share_bps">
): Assessment {
  const sum = (r: ReportDraftData, keys: readonly (keyof ReportDraftData)[]) =>
    keys.reduce((n, k) => n + (Number(r[k]) || 0), 0);
  const all = (keys: readonly (keyof ReportDraftData)[]) => reports.reduce((n, r) => n + sum(r, keys), 0);
  // Income always pays for the children first, then for running the project.
  const spent = rules.surplus_basis === "after_essentials" ? ESSENTIALS : [...ESSENTIALS, ...OTHERS];
  const surplusOf = (r: ReportDraftData) => sum(r, INCOME_FIELDS) - sum(r, spent);

  const income_cents = all(INCOME_FIELDS);
  const essential_cents = all(ESSENTIALS);
  const surplus_cents = reports.reduce((n, r) => n + surplusOf(r), 0);
  const monthly_essential_cents = Math.ceil(essential_cents / Math.max(1, reports.length));
  const reserve_needed_cents = monthly_essential_cents * rules.reserve_months;
  const spare = reserve_cents - reserve_needed_cents;
  const share = Number((BigInt(Math.max(0, surplus_cents)) * BigInt(rules.share_bps)) / 10_000n);

  const half = Math.floor(reports.length / 2);
  const early = reports.slice(0, half).reduce((n, r) => n + surplusOf(r), 0);
  const late = reports.slice(reports.length - half).reduce((n, r) => n + surplusOf(r), 0);
  return {
    income_cents,
    essential_cents,
    other_cents: all(OTHERS),
    surplus_cents,
    monthly_essential_cents,
    reserve_needed_cents,
    limit_cents: Math.max(0, Math.min(share, spare)),
    trend: half === 0 ? null : late > early ? "growing" : late < early ? "falling" : "steady",
    problems: [
      ...(surplus_cents <= 0 ? (["no_surplus"] as const) : []),
      ...(spare <= 0 ? (["below_reserve"] as const) : []),
    ],
  };
}
