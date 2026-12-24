"use client";

import styled from "styled-components";
import { Badge, Banner, type BadgeTone } from "@/components/admin-mobile";
import { Figures, Muted, Text, day, money } from "@/components/partner/kit";
// Shapes, wording and tables for funding, the same for homes and for staff.

export type MovementStatus = "reported" | "requested" | "approved" | "recorded" | "rejected" | "reversed";
export type Movement = {
  id: string;
  kind: "release" | "repayment";
  status: MovementStatus;
  stage_id: string | null;
  amount_cents: number;
  paid_on: string | null;
  reference: string;
  receipt: string | null;
  reason: string;
  from_home: boolean;
  created_at: string;
};
export type Installment = {
  due_on: string;
  expected_on: string;
  amount_cents: number;
  left_cents: number;
  status: "paid" | "late" | "upcoming" | "not_released";
};
export type AgreementStatus = "draft" | "offered" | "active" | "completed" | "declined" | "withdrawn";
type Signed = { full_name: string; at: string } | null;
export type Agreement<M extends Movement = Movement> = {
  id: string;
  reference: string;
  status: AgreementStatus;
  title: string;
  terms: string;
  currency: string;
  amount_cents: number;
  hash: string | null;
  intact: boolean;
  reconciled: boolean;
  stages: { id: string; title: string; amount_cents: number; milestone_id: string | null; state: MovementStatus | null }[];
  schedule: { due_on: string; amount_cents: number }[];
  plan: Installment[];
  foundation_signature: Signed;
  partner_signature: Signed;
  released_cents: number;
  repaid_cents: number;
  balance_cents: number;
  paused_until: string | null;
  pauses: { id: string; reason: string; requested_at: string; status: "requested" | "granted" | "declined"; until: string | null; note: string }[];
  closing_note: string;
  movements: M[];
};

type Look = { label: string; tone: BadgeTone };
export const AGREEMENT_LABEL: Record<AgreementStatus, Look> = {
  draft: { label: "Draft", tone: "neutral" },
  offered: { label: "Waiting for the home to sign", tone: "warning" },
  active: { label: "Active", tone: "success" },
  completed: { label: "Fully repaid", tone: "success" },
  declined: { label: "Not signed", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};
export const PLAN_LABEL: Record<Installment["status"], Look> = {
  paid: { label: "Paid", tone: "success" },
  late: { label: "Late", tone: "warning" },
  upcoming: { label: "To pay", tone: "info" },
  not_released: { label: "Nothing owed yet", tone: "neutral" },
};

const Totals = styled.dl`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 12px;
  margin: 0;
  div {
    padding: 14px;
    border: 1px solid var(--am-border);
    border-radius: var(--am-radius-sm);
  }
  dt {
    font-size: 13px;
    color: var(--am-ink-muted);
  }
  dd {
    margin: 4px 0 0;
    font-size: 20px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
    color: var(--am-ink);
  }
`;
const Track = styled.div`
  height: 10px;
  margin-top: 12px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--am-border);
  i {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: #1f7a4d;
  }
`;

export function Balance({ a }: { a: Agreement }) {
  const share = a.released_cents > 0 ? Math.round((a.repaid_cents / a.released_cents) * 100) : 0;
  return (
    <div>
      <Totals>
        <div>
          <dt>Received</dt>
          <dd>{money(a.released_cents, a.currency)}</dd>
        </div>
        <div>
          <dt>Repaid</dt>
          <dd>{money(a.repaid_cents, a.currency)}</dd>
        </div>
        <div>
          <dt>Left to repay</dt>
          <dd>{money(a.balance_cents, a.currency)}</dd>
        </div>
      </Totals>
      {a.released_cents > 0 && (
        <>
          <Track role="img" aria-label={`${share}% of the money received has been repaid`}>
            <i style={{ width: `${share}%` }} />
          </Track>
          <Muted style={{ marginTop: 6 }}>{share}% of the money received has been repaid</Muted>
        </>
      )}
    </div>
  );
}

export function Plan({ a }: { a: Agreement }) {
  return (
    <Figures>
      <caption>Repayment plan</caption>
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Amount</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {a.plan.map((p) => (
          <tr key={p.due_on}>
            <th scope="row">
              {day(p.expected_on)}
              {p.expected_on !== p.due_on && <> (was {day(p.due_on)})</>}
            </th>
            <td>
              {money(p.amount_cents, a.currency)}
              {p.left_cents > 0 && p.left_cents < p.amount_cents && <> ({money(p.left_cents, a.currency)} to pay)</>}
            </td>
            <td>
              <Badge tone={PLAN_LABEL[p.status].tone}>{PLAN_LABEL[p.status].label}</Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </Figures>
  );
}

const Paper = styled.div`
  max-height: 380px;
  overflow-y: auto;
  padding: 16px;
  border: 1px solid var(--am-border-strong);
  border-radius: var(--am-radius-sm);
  background: var(--am-bg);
  &:focus-visible {
    outline: 2px solid var(--am-brand-600);
  }
`;

/** The full contract, exactly as it is signed. */
export function Contract({ a, milestone }: { a: Agreement; milestone: (id: string) => string }) {
  return (
    <Paper tabIndex={0} role="region" aria-label={`Agreement ${a.reference}`}>
      <strong>
        {a.title} ({a.reference})
      </strong>
      <Text>Amount: {money(a.amount_cents, a.currency)}. The home repays exactly what it receives.</Text>
      <Text>{a.terms}</Text>
      <Text>
        <b>How the money is released</b>
        {a.stages.map(
          (s, i) =>
            `\n${i + 1}. ${s.title}: ${money(s.amount_cents, a.currency)}${s.milestone_id ? `, after “${milestone(s.milestone_id)}” is confirmed` : ""}`
        )}
      </Text>
      <Text>
        <b>When it is repaid</b>
        {a.schedule.map((s) => `\n${day(s.due_on)}: ${money(s.amount_cents, a.currency)}`)}
      </Text>
    </Paper>
  );
}

export function Signatures({ a }: { a: Agreement }) {
  if (!a.foundation_signature) return null;
  return (
    <Muted>
      Signed for Sarah&rsquo;s Foundation by {a.foundation_signature.full_name}, {day(a.foundation_signature.at)}.
      {a.partner_signature && ` Signed for the home by ${a.partner_signature.full_name}, ${day(a.partner_signature.at)}.`}
    </Muted>
  );
}

/** "1,250.50" to cents, or null when it is not a plain positive amount. */
export function toCents(text: string): number | null {
  const t = text.replace(/[,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}
export const todayISO = () => new Date().toISOString().slice(0, 10);

export function SwitchedOff() {
  return (
    <Banner tone="info" title="Funding is switched off">
      Nobody can sign an agreement or move money until the legal review is complete. You can prepare drafts and look at
      records.
    </Banner>
  );
}
