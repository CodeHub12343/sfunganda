"use client";

import styled from "styled-components";
import { amMedia, type BadgeTone } from "@/components/admin-mobile";
// Shapes, wording and small layout pieces shared by the home's dashboard and
// the staff screens, so both sides always see the same words for one thing.

export type ReportStatus = "draft" | "submitted" | "changes_requested" | "approved";
export type MilestoneStatus = "planned" | "in_progress" | "ready" | "done";
export type RequestKind = "question" | "advice" | "equipment" | "urgent";
export type AchievementStatus = "submitted" | "published" | "declined" | "withdrawn";

export const INCOME_FIELDS = ["income_project_cents", "income_donations_cents", "income_other_cents"] as const;
export const COST_FIELDS = [
  "cost_food_cents",
  "cost_education_cents",
  "cost_health_cents",
  "cost_housing_cents",
  "cost_project_cents",
  "cost_other_cents",
] as const;
export type MoneyField = (typeof INCOME_FIELDS)[number] | (typeof COST_FIELDS)[number];
export type ReportData = Partial<Record<MoneyField | "children_supported", number | null>> & {
  progress?: string;
  problems?: string;
};

export type Report = {
  period: string;
  status: ReportStatus;
  version: number;
  data: ReportData;
  photos: { id: string }[];
  submitted_at: string | null;
  review_note: string;
};
export type Milestone = {
  id: string;
  title: string;
  detail: string;
  due_on: string | null;
  status: MilestoneStatus;
  partner_note: string;
  staff_note: string;
  done_at: string | null;
};
export type HelpRequest = {
  id: string;
  kind: RequestKind;
  subject: string;
  closed: boolean;
  updated_at: string;
  messages: { at: string; from: "partner" | "staff"; name: string; message: string }[];
};
export type Achievement = {
  id: string;
  title: string;
  story: string;
  happened_on: string;
  status: AchievementStatus;
  staff_note: string;
};
export type Dashboard = {
  home: {
    id: string;
    name: string;
    country: string;
    region: string;
    project_title: string;
    currency: string;
    first_period: string;
    children_supported: number | null;
    status: "active" | "closed";
    profile: { about: string; phone: string; email: string; website: string };
    listing: { allowed: boolean; public: boolean; slug: string | null };
  };
  periods: { period: string; due_on: string }[];
  overdue: string[];
  reports: Report[];
  milestones: Milestone[];
  requests: HelpRequest[];
  achievements: Achievement[];
  agreement_to_sign: boolean;
  gift_to_decide: boolean;
};

type Label = { label: string; tone: BadgeTone };
export const REPORT_LABEL: Record<ReportStatus, Label> = {
  draft: { label: "Not sent", tone: "neutral" },
  submitted: { label: "In review", tone: "info" },
  changes_requested: { label: "Needs a change", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
};
export const MILESTONE_LABEL: Record<MilestoneStatus, Label> = {
  planned: { label: "Not started", tone: "neutral" },
  in_progress: { label: "In progress", tone: "info" },
  ready: { label: "Ready to check", tone: "warning" },
  done: { label: "Done", tone: "success" },
};
export const ACHIEVEMENT_LABEL: Record<AchievementStatus, Label> = {
  submitted: { label: "Waiting for approval", tone: "warning" },
  published: { label: "Approved", tone: "success" },
  declined: { label: "Not approved", tone: "neutral" },
  withdrawn: { label: "Taken back", tone: "neutral" },
};
export const REQUEST_LABEL: Record<RequestKind, string> = {
  question: "Question",
  advice: "Advice or training",
  equipment: "Equipment or supplies",
  urgent: "Urgent: children affected",
};
export const MONEY_LABEL: Record<MoneyField, string> = {
  income_project_cents: "From your project or business",
  income_donations_cents: "Gifts and donations",
  income_other_cents: "Other income",
  cost_food_cents: "Food",
  cost_education_cents: "School and education",
  cost_health_cents: "Health care",
  cost_housing_cents: "Housing and staff",
  cost_project_cents: "Running your project",
  cost_other_cents: "Other costs",
};

const sum = (d: ReportData, keys: readonly MoneyField[]) => keys.reduce((n, k) => n + (d[k] ?? 0), 0);
export const incomeOf = (d: ReportData) => sum(d, INCOME_FIELDS);
export const costsOf = (d: ReportData) => sum(d, COST_FIELDS);

export const money = (cents: number, currency: string, compact = false) =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    ...(compact ? { notation: "compact", maximumFractionDigits: 1 } : {}),
  }).format(cents / 100);

export const month = (period: string, style: "long" | "short" = "long") =>
  new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en", {
    month: style,
    ...(style === "long" ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
export const day = (d: string) =>
  new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" });
export const when = (d: string) => new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/* ───── Layout ───── */

export const Page = styled.div`
  display: grid;
  gap: 16px;
  min-width: 0;
  > * {
    min-width: 0;
  }
`;
export const Title = styled.h1`
  margin: 0;
  font-size: 24px;
  line-height: 1.25;
  color: var(--am-ink);
`;
export const H2 = styled.h2`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  margin: 0 0 12px;
  font-size: 16px;
  color: var(--am-ink);
`;
export const Muted = styled.p`
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--am-ink-muted);
`;
/** Links to the same home's other pages, big enough for a thumb. */
export const LinkPills = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 16px;
    border-radius: var(--am-radius-pill);
    background: var(--am-brand-50);
    color: var(--am-brand-600);
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
  }
  a:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;
export const Stack = styled.div`
  display: grid;
  gap: 12px;
`;
export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;
export const Two = styled.div`
  display: grid;
  gap: 16px;
  align-items: start;
  > * {
    min-width: 0;
  }
  ${amMedia.lg} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;
export const Items = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  > li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 12px 0;
    border-top: 1px solid var(--am-border);
    &:first-child {
      border-top: 0;
      padding-top: 0;
    }
    &:last-child {
      padding-bottom: 0;
    }
    > div:first-child {
      flex: 1 1 200px;
      min-width: 0;
    }
  }
  strong {
    display: block;
    font-size: 15px;
    overflow-wrap: anywhere;
    color: var(--am-ink);
  }
  small {
    display: block;
    font-size: 13px;
    line-height: 1.45;
    color: var(--am-ink-muted);
  }
`;
export const Text = styled.p`
  margin: 6px 0 0;
  font-size: 14px;
  line-height: 1.55;
  white-space: pre-line;
  overflow-wrap: anywhere;
  color: var(--am-ink);
`;
export const Label = styled.label`
  display: grid;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  small {
    font-size: 13px;
    font-weight: 400;
    color: var(--am-ink-muted);
  }
  em {
    font-size: 13px;
    font-style: normal;
    font-weight: 500;
    color: var(--am-danger-600);
  }
  input,
  select,
  textarea {
    width: 100%;
    box-sizing: border-box;
    min-height: 48px;
    padding: 10px 12px;
    border: 1px solid var(--am-border-strong);
    border-radius: var(--am-radius-sm);
    background: var(--am-surface);
    color: var(--am-ink);
    font: inherit;
    font-weight: 400;
    font-size: 16px;
    &:focus-visible {
      outline: 2px solid var(--am-brand-600);
      outline-offset: 1px;
    }
    &[aria-invalid="true"] {
      border-color: var(--am-danger-600);
    }
  }
  textarea {
    min-height: 110px;
    resize: vertical;
  }
`;
export const Figures = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  color: var(--am-ink);
  caption {
    padding-bottom: 6px;
    text-align: left;
    font-weight: 600;
  }
  th {
    text-align: left;
    font-weight: 400;
    color: var(--am-ink-muted);
  }
  th,
  td {
    padding: 7px 0;
    border-top: 1px solid var(--am-border);
  }
  td,
  thead th:not(:first-child) {
    padding-left: 10px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  tfoot th,
  tfoot td {
    font-weight: 600;
    color: var(--am-ink);
  }
`;

/** The numbers of one report, the same for the home and for staff. */
export function ReportFigures({ data, currency }: { data: ReportData; currency: string }) {
  const part = (caption: string, keys: readonly MoneyField[], total: number) => (
    <Figures>
      <caption>{caption}</caption>
      <tbody>
        {keys.map((k) => (
          <tr key={k}>
            <th scope="row">{MONEY_LABEL[k]}</th>
            <td>{data[k] == null ? "Not given" : money(data[k], currency)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td>{money(total, currency)}</td>
        </tr>
      </tfoot>
    </Figures>
  );
  return (
    <Stack>
      {part("Money in", INCOME_FIELDS, incomeOf(data))}
      {part("Money out", COST_FIELDS, costsOf(data))}
    </Stack>
  );
}

const Bubble = styled.li<{ $own: boolean }>`
  justify-self: ${({ $own }) => ($own ? "end" : "start")};
  max-width: 88%;
  padding: 10px 14px;
  border-radius: 16px;
  background: ${({ $own }) => ($own ? "var(--am-brand-50)" : "var(--am-bg)")};
  border: 1px solid var(--am-border);
  small {
    font-size: 12.5px;
    color: var(--am-ink-muted);
  }
  p {
    margin: 2px 0 0;
  }
`;
const Thread = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
`;

export function Conversation({ request, side }: { request: HelpRequest; side: "partner" | "staff" }) {
  return (
    <Thread>
      {request.messages.map((m, i) => (
        <Bubble key={i} $own={m.from === side}>
          <small>
            {m.from === side && side === "partner" ? "You" : m.name} · {when(m.at)}
          </small>
          <Text>{m.message}</Text>
        </Bubble>
      ))}
    </Thread>
  );
}
