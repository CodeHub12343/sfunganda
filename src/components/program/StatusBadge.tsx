"use client";

import styled, { css } from "styled-components";

// The 14 application statuses from the self-sustainability programme spec.
// Identity verification, organisational verification, programme approval and
// funding are deliberately separate states — a badge must never let a reader
// infer funding from an approval.
export type AppStatus =
  | "draft"
  | "submitted"
  | "identity_verification_pending"
  | "identity_verified"
  | "org_verification_pending"
  | "under_review"
  | "additional_info_required"
  | "approved"
  | "awaiting_funding"
  | "funding_allocated"
  | "development_active"
  | "completed"
  | "rejected"
  | "withdrawn";

type Tone = "neutral" | "pending" | "verified" | "success" | "danger";

export const STATUS_META: Record<AppStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted: { label: "Submitted", tone: "pending" },
  identity_verification_pending: { label: "Identity check pending", tone: "pending" },
  identity_verified: { label: "Identity verified", tone: "verified" },
  org_verification_pending: { label: "Organisation check pending", tone: "pending" },
  under_review: { label: "Under review", tone: "pending" },
  additional_info_required: { label: "More information needed", tone: "pending" },
  approved: { label: "Approved for programme", tone: "success" },
  awaiting_funding: { label: "Awaiting funding", tone: "pending" },
  funding_allocated: { label: "Funding allocated", tone: "success" },
  development_active: { label: "Development active", tone: "success" },
  completed: { label: "Self-sustaining", tone: "success" },
  rejected: { label: "Not accepted", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};

const tones = {
  neutral: css`
    background: #f1f5f9;
    color: #475569;
    border-color: #e2e8f0;
  `,
  pending: css`
    background: #fffbeb;
    color: #b45309;
    border-color: #fde68a;
  `,
  verified: css`
    background: #eff6ff;
    color: ${({ theme }) => theme.colors.trustBlue};
    border-color: #bfdbfe;
  `,
  success: css`
    background: #f0fdf4;
    color: #15803d;
    border-color: #bbf7d0;
  `,
  danger: css`
    background: #fef2f2;
    color: #b91c1c;
    border-color: #fecaca;
  `,
} as const;

const Pill = styled.span<{ $tone: Tone }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: ${({ theme }) => theme.radius.pill};
  border: 1px solid;
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
  ${({ $tone }) => tones[$tone]}
`;

const Dot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
`;

export function StatusBadge({ status }: { status: AppStatus }) {
  const meta = STATUS_META[status];
  return (
    <Pill $tone={meta.tone}>
      <Dot />
      {meta.label}
    </Pill>
  );
}

/* ───── Verification chips ───── */

const Chip = styled.span<{ $on: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ $on, theme }) => ($on ? "#15803d" : theme.colors.inkMuted)};
  svg {
    flex-shrink: 0;
  }
`;

/**
 * A single verification fact, rendered as met / not met. Used so a reader can
 * tell identity verification apart from organisational verification instead of
 * reading one combined "verified" label.
 */
export function VerificationChip({
  label,
  verified,
}: {
  label: string;
  verified: boolean;
}) {
  return (
    <Chip $on={verified}>
      {verified ? (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      ) : (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5" />
        </svg>
      )}
      {label}
    </Chip>
  );
}
