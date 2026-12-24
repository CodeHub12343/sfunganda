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

/** One ledger account per agreement, so what a home owes is a plain ledger sum. */
export const PARTNER_LOAN_PREFIX = "partner_loan_";

/** The general finance screens must not be a way around the funding rules. */
export function assertNotPartnerLoan(lines: { account: string }[]): void {
  if (lines.some((l) => l.account.toLowerCase().startsWith(PARTNER_LOAN_PREFIX))) {
    throw new AppError("forbidden", "partner funding is handled on the funding page of the home");
  }
}
