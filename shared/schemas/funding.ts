import { z } from "zod";
import { nonEmpty, objectId } from "./common.js";

// =============================================================================
// Funding a partner home: agreements, releases and repayments.
//
// Money is whole cents in the foundation's base currency, the currency of the
// ledger. A home repays exactly what it received: there is no interest field,
// because whether to charge any is an open decision.
// =============================================================================

export const AGREEMENT_STATUSES = ["draft", "offered", "active", "completed", "declined", "withdrawn"] as const;
export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];

/** reported: the home says it paid. requested: staff ask for it. approved: a second person agreed. recorded: in the books. */
export const MOVEMENT_STATUSES = ["reported", "requested", "approved", "recorded", "rejected", "reversed"] as const;
export type MovementStatus = (typeof MOVEMENT_STATUSES)[number];

const cents = z.number().int().positive().max(100_000_000_000);
const pastDate = z
  .string()
  .date()
  .refine((d) => d <= new Date().toISOString().slice(0, 10), "the date cannot be in the future");
const total = (rows: { amount_cents: number }[]) => rows.reduce((n, r) => n + r.amount_cents, 0);

export const agreementBody = z
  .object({
    title: nonEmpty(200),
    terms: nonEmpty(60_000),
    amount_cents: cents,
    fund_id: objectId,
    stages: z
      .array(z.object({ title: nonEmpty(200), amount_cents: cents, milestone_id: objectId.nullable().default(null) }))
      .min(1)
      .max(20),
    schedule: z.array(z.object({ due_on: z.string().date(), amount_cents: cents })).min(1).max(120),
  })
  .superRefine((a, ctx) => {
    if (total(a.stages) !== a.amount_cents) {
      ctx.addIssue({ code: "custom", path: ["stages"], message: "the stages must add up to the full amount" });
    }
    if (total(a.schedule) !== a.amount_cents) {
      ctx.addIssue({ code: "custom", path: ["schedule"], message: "the repayments must add up to the full amount" });
    }
    if (a.schedule.some((s, i) => i > 0 && s.due_on <= a.schedule[i - 1]!.due_on)) {
      ctx.addIssue({ code: "custom", path: ["schedule"], message: "repayment dates must be in order" });
    }
  });
export type AgreementBody = z.infer<typeof agreementBody>;

/** The hash proves the person signed the text they were shown. */
export const signBody = z.object({ full_name: nonEmpty(160), hash: z.string().regex(/^[a-f0-9]{64}$/), agree: z.literal(true) });
export const releaseBody = z.object({ stage_id: objectId, note: z.string().trim().max(1000).default("") });
export const repaymentBody = z.object({
  amount_cents: cents,
  paid_on: pastDate,
  reference: nonEmpty(120),
  note: z.string().trim().max(1000).default(""),
});
export const takeUpBody = z.object({ amount_cents: cents, paid_on: pastDate, reference: nonEmpty(120) });
export const recordBody = z.object({ paid_on: pastDate.optional(), reference: z.string().trim().max(120).optional() });
export const reasonBody = z.object({ reason: nonEmpty(1000) });
export const pauseDecisionBody = z
  .object({ grant: z.boolean(), until: z.string().date().nullable().default(null), note: nonEmpty(1000) })
  .refine((p) => !p.grant || (p.until !== null && p.until > new Date().toISOString().slice(0, 10)), {
    path: ["until"],
    message: "choose a date after today",
  });

export type Installment = {
  due_on: string;
  /** Later than due_on while a pause covers it. */
  expected_on: string;
  amount_cents: number;
  left_cents: number;
  status: "paid" | "late" | "upcoming" | "not_released";
};

/**
 * The repayment plan as it stands. Repayments fill the oldest payment first.
 * Money the home has not received yet can never be late.
 */
export function installments(
  schedule: { due_on: string; amount_cents: number }[],
  repaid_cents: number,
  balance_cents: number,
  paused_until: string | null,
  today = new Date().toISOString().slice(0, 10)
): Installment[] {
  let paid = repaid_cents;
  let owed = balance_cents;
  return schedule.map(({ due_on, amount_cents }) => {
    const covered = Math.min(paid, amount_cents);
    paid -= covered;
    const open = amount_cents - covered;
    const left_cents = Math.min(open, Math.max(0, owed));
    owed -= left_cents;
    const expected_on = paused_until && due_on < paused_until && open > 0 ? paused_until : due_on;
    return {
      due_on,
      expected_on,
      amount_cents,
      left_cents,
      status: open === 0 ? "paid" : left_cents === 0 ? "not_released" : expected_on < today ? "late" : "upcoming",
    };
  });
}
