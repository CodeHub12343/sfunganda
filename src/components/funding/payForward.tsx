"use client";

import styled from "styled-components";
import { Banner, type BadgeTone } from "@/components/admin-mobile";
import { Figures, day, money, month } from "@/components/partner/kit";
// Shapes, wording and tables for pay it forward, the same for homes and staff.

export type GiftStatus = "proposed" | "approved" | "accepted" | "received" | "cleared" | "passed_on" | "refused" | "declined";
export type Gift = {
  id: string;
  reference: string;
  status: GiftStatus;
  recipient: string;
  amount_cents: number;
  currency: string;
  received_cents: number | null;
  received_on: string | null;
  passed_on: string | null;
  receipt_in: string | null;
  receipt_out: string | null;
  reason: string;
  created_at: string;
};
export type Review = {
  id: string;
  periods: string[];
  currency: string;
  reserve_cents: number;
  reserve_seen_on: string;
  status: "submitted" | "approved" | "declined";
  result: {
    income_cents: number;
    essential_cents: number;
    other_cents: number;
    surplus_cents: number;
    monthly_essential_cents: number;
    reserve_needed_cents: number;
    limit_cents: number;
    trend: "growing" | "steady" | "falling" | null;
    problems: ("no_surplus" | "below_reserve")[];
  };
};
export type SurplusBasis = "after_essentials" | "after_all_costs";
export type Rules = {
  id: string;
  reserve_months: number;
  surplus_basis: SurplusBasis;
  share_bps: number;
  review_months: number;
  duration_months: number;
  fund_id: string;
  agreed_note: string;
  mine: boolean;
};

export const GIFT_LABEL: Record<GiftStatus, { label: string; tone: BadgeTone }> = {
  proposed: { label: "Waiting for approval", tone: "warning" },
  approved: { label: "Waiting for the home to agree", tone: "warning" },
  accepted: { label: "Agreed, waiting for the money", tone: "info" },
  received: { label: "Money received", tone: "info" },
  cleared: { label: "Approved to pass on", tone: "info" },
  passed_on: { label: "Reached the next home", tone: "success" },
  refused: { label: "Stopped", tone: "neutral" },
  declined: { label: "The home said no", tone: "neutral" },
};
export const BASIS_LABEL: Record<SurplusBasis, string> = {
  after_essentials: "Income minus food, school, health care and housing",
  after_all_costs: "Income minus all costs, including running the project",
};
const PROBLEM = {
  no_surplus: "There was no surplus in these months.",
  below_reserve: "The reserve is not above the amount the children need kept safe.",
};
const TREND = { growing: "Growing", steady: "Steady", falling: "Falling" };

/** The calculation, line by line, so nobody has to trust a single number. */
export function ReviewFigures({ r }: { r: Review }) {
  const x = r.result;
  const m = (n: number) => money(n, r.currency);
  const first = r.periods[0]!;
  const last = r.periods.at(-1)!;
  const rows: [string, string][] = [
    ["Income", m(x.income_cents)],
    ["Food, school, health care and housing", m(x.essential_cents)],
    ["Other costs", m(x.other_cents)],
    ["Surplus", m(x.surplus_cents)],
    ...(x.trend ? [["Surplus over these months", TREND[x.trend]] as [string, string]] : []),
    ["Reserve that must stay", m(x.reserve_needed_cents)],
    [`Reserve seen on ${day(r.reserve_seen_on)}`, m(r.reserve_cents)],
    ["The most the home can give", m(x.limit_cents)],
  ];
  return (
    <>
      <Figures>
        <caption>{first === last ? month(first) : `${month(first)} to ${month(last)}`}</caption>
        <tbody>
          {rows.map(([k, val]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>{val}</td>
            </tr>
          ))}
        </tbody>
      </Figures>
      {x.problems.length > 0 && (
        <Banner tone="warning" title="This home should not give now">
          {x.problems.map((p) => PROBLEM[p]).join(" ")}
        </Banner>
      )}
    </>
  );
}

/** Read aloud by screen readers, not shown. */
export const Unseen = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;
const Steps = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    position: relative;
    padding: 0 0 16px 30px;
    font-size: 14px;
    color: var(--am-ink-muted);
  }
  li::before {
    content: "";
    position: absolute;
    left: 4px;
    top: 4px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid var(--am-border-strong);
    background: var(--am-surface, #fff);
    box-sizing: border-box;
  }
  li:not(:last-child)::after {
    content: "";
    position: absolute;
    left: 9px;
    top: 18px;
    bottom: -2px;
    width: 2px;
    background: var(--am-border);
  }
  li[data-done="true"] {
    color: var(--am-ink);
    font-weight: 600;
  }
  li[data-done="true"]::before {
    background: #1f7a4d;
    border-color: #1f7a4d;
  }
  li:last-child {
    padding-bottom: 0;
  }
`;
const ORDER: GiftStatus[] = ["proposed", "approved", "accepted", "received", "cleared", "passed_on"];

/** Where a gift is on its way from one home to the next. */
export function GiftTrail({ g, home, base }: { g: Gift; home: string; base: string }) {
  const at = ORDER.indexOf(g.status);
  if (at < 0) return null;
  const steps = [
    { from: 1, text: at >= 1 ? "The foundation approved it" : "The foundation approves it" },
    { from: 2, text: at >= 2 ? `${home} agreed` : `${home} decides` },
    {
      from: 3,
      text: g.received_cents
        ? `${money(g.received_cents, base)} arrived on ${day(g.received_on!)}, receipt ${g.receipt_in}`
        : "The money arrives at the foundation",
    },
    {
      from: 5,
      text: g.passed_on ? `It reached ${g.recipient} on ${day(g.passed_on)}, receipt ${g.receipt_out}` : `It reaches ${g.recipient}`,
    },
  ];
  return (
    <Steps aria-label={`Progress of gift ${g.reference}`}>
      {steps.map((s) => (
        <li key={s.from} data-done={at >= s.from}>
          {s.text}
          <Unseen>{at >= s.from ? " (done)" : " (not yet)"}</Unseen>
        </li>
      ))}
    </Steps>
  );
}

export function PayForwardOff() {
  return (
    <Banner tone="info" title="Pay it forward is switched off">
      No gift can be approved and no money can move until the legal review is complete. You can prepare the rules and
      review homes.
    </Banner>
  );
}
