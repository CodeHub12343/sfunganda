import { env } from "@/config/env.js";
import { AppError } from "@/util/errors.js";

// The legal switch for funding partner homes. It stays off until a qualified
// adviser has approved the lending model; see section 6 of
// docs/SELF_SUSTAINABILITY_PLAN.md. Read on every call, never cached.

export const fundingOpen = (): boolean => env.FUNDING_LEGAL_SIGNOFF;

export function assertFundingOpen(): void {
  if (!fundingOpen()) {
    throw new AppError("forbidden", "funding is switched off until the legal review is complete");
  }
}

export const payForwardOpen = (): boolean => env.PAY_FORWARD_LEGAL_SIGNOFF;

export function assertPayForwardOpen(): void {
  if (!payForwardOpen()) {
    throw new AppError("forbidden", "pay it forward is switched off until the legal review is complete");
  }
}

/** One ledger account per agreement, so what a home owes is a plain ledger sum. */
export const PARTNER_LOAN_PREFIX = "partner_loan_";
/** One per gift, holding the money until it reaches the next home. */
export const PAY_FORWARD_PREFIX = "pay_forward_";

/** The general finance screens must not be a way around the funding rules. */
export function assertNotPartnerLoan(lines: { account: string }[]): void {
  const guarded = [PARTNER_LOAN_PREFIX, PAY_FORWARD_PREFIX];
  if (lines.some((l) => guarded.some((p) => l.account.toLowerCase().startsWith(p)))) {
    throw new AppError("forbidden", "partner funding is handled on the funding page of the home");
  }
}
