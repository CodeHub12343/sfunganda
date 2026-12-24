"use client";

import Link from "next/link";
import styled from "styled-components";
import { Badge, Banner, Card } from "@/components/admin-mobile";
import { IncomeChart } from "@/components/partner/IncomeChart";
import { usePartner } from "@/components/partner/PartnerShell";
import {
  H2,
  Items,
  MILESTONE_LABEL,
  Muted,
  Page,
  REPORT_LABEL,
  Title,
  Two,
  day,
  month,
} from "@/components/partner/kit";

const Next = styled(Link)`
  display: grid;
  gap: 4px;
  padding: 20px;
  border-radius: var(--am-radius-lg);
  background: linear-gradient(120deg, #103d7a, #1f5aa6);
  color: #fff;
  text-decoration: none;
  small {
    font-size: 13px;
    opacity: 0.88;
  }
  strong {
    font-size: 20px;
    line-height: 1.3;
  }
  span {
    margin-top: 8px;
    font-size: 15px;
    font-weight: 600;
  }
  &:focus-visible {
    outline: 3px solid var(--am-accent-500);
    outline-offset: 2px;
  }
`;
const More = styled(Link)`
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--am-brand-600);
`;

export default function Overview() {
  const { data } = usePartner();
  const { home, reports, milestones, requests } = data;
  const byPeriod = (p: string) => reports.find((r) => r.period === p);
  const returned = reports.find((r) => r.status === "changes_requested");
  const oldest = data.overdue.at(-1);
  const next = returned?.period ?? oldest ?? data.periods.find((p) => !byPeriod(p.period) || byPeriod(p.period)?.status === "draft")?.period;
  const due = data.periods.find((p) => p.period === next)?.due_on;
  const done = milestones.filter((m) => m.status === "done").length;
  const open = milestones.filter((m) => m.status !== "done").slice(0, 3);
  const answered = requests.filter((r) => !r.closed && r.messages.at(-1)?.from === "staff");

  return (
    <Page>
      <div>
        <Title>{home.project_title || home.name}</Title>
        <Muted>
          {[home.region, home.country].filter(Boolean).join(", ")}
          {home.children_supported != null && ` · ${home.children_supported} children`}
        </Muted>
      </div>

      {next ? (
        <Next href={`/partner/reports/${next}`}>
          <small>{returned ? "We asked for a change" : oldest ? "This report is late" : "Your next report"}</small>
          <strong>{month(next)}</strong>
          {due && !returned && <small>{oldest ? `It was due ${day(due)}` : `Due ${day(due)}`}</small>}
          <span>{returned ? "See what to change" : byPeriod(next) ? "Continue report" : "Start report"} →</span>
        </Next>
      ) : (
        <Banner tone="success" title="You are up to date">
          All your reports have been sent. Thank you.
        </Banner>
      )}
      {data.agreement_to_sign && (
        <Banner tone="warning" title="An agreement is waiting for you">
          <More href="/partner/funding">Read it and decide</More>
        </Banner>
      )}
      {data.gift_to_decide && (
        <Banner tone="info" title="You could help another home">
          <More href="/partner/give-back">See how, and decide</More>
        </Banner>
      )}
      {answered.length > 0 && (
        <Banner tone="info" title="You have a reply">
          <More href="/partner/help">Read it in Help</More>
        </Banner>
      )}

      <Two>
        <Card padding="md">
          <H2>
            Money in and out <More href="/partner/reports">All reports</More>
          </H2>
          {reports.some((r) => r.status === "submitted" || r.status === "approved") ? (
            <IncomeChart reports={reports} currency={home.currency} />
          ) : (
            <Muted>Your numbers appear here after you send your first report.</Muted>
          )}
        </Card>
        <Page>
          <Card padding="md">
            <H2>
              Milestones <More href="/partner/milestones">See all</More>
            </H2>
            {milestones.length === 0 ? (
              <Muted>The foundation will add your milestones here.</Muted>
            ) : (
              <>
                <Muted style={{ marginBottom: 12 }}>
                  {done} of {milestones.length} done
                </Muted>
                <Items>
                  {open.map((m) => (
                    <li key={m.id}>
                      <div>
                        <strong>{m.title}</strong>
                        {m.due_on && <small>Planned for {day(m.due_on)}</small>}
                      </div>
                      <Badge tone={MILESTONE_LABEL[m.status].tone}>{MILESTONE_LABEL[m.status].label}</Badge>
                    </li>
                  ))}
                </Items>
              </>
            )}
          </Card>
          <Card padding="md">
            <H2>
              Funding and repayments <More href="/partner/funding">Open</More>
            </H2>
            <Muted>Your agreement, the money you received, what is left to repay, and how to ask for a pause.</Muted>
          </Card>
          <Card padding="md">
            <H2>
              Helping the next home <More href="/partner/give-back">Open</More>
            </H2>
            <Muted>When your home is safely self-sustaining, it can help another. It is always your choice.</Muted>
          </Card>
          {reports[0] && (
            <Card padding="md">
              <H2>Latest report</H2>
              <Items>
                <li>
                  <div>
                    <strong>{month(reports[0].period)}</strong>
                  </div>
                  <Badge tone={REPORT_LABEL[reports[0].status].tone}>{REPORT_LABEL[reports[0].status].label}</Badge>
                </li>
              </Items>
            </Card>
          )}
        </Page>
      </Two>
    </Page>
  );
}
