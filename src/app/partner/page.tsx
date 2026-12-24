"use client";

import Link from "next/link";
import styled from "styled-components";
import { motion, useReducedMotion } from "framer-motion";
import { Badge, Banner, Card, Icon, type NavIcon } from "@/components/admin-mobile";
import {
  Hero,
  Horizon,
  Section,
  SectionHead,
  Task,
  Tasks,
  dateLine,
  hourOf,
  useNow,
} from "@/components/admin-mobile/overview";
import { IncomeChart } from "@/components/partner/IncomeChart";
import { usePartner } from "@/components/partner/PartnerShell";
import {
  H2,
  Items,
  MILESTONE_LABEL,
  Muted,
  Page,
  REPORT_LABEL,
  Two,
  day,
  month,
} from "@/components/partner/kit";

/** Overlaps the foot of the sunrise: the one thing to do next. */
const Next = styled(Link)`
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 2px 14px;
  margin: -46px 12px 0;
  padding: 18px;
  border-radius: 26px;
  background: var(--am-surface-raised);
  box-shadow: var(--am-shadow-2);
  color: var(--am-ink);
  text-decoration: none;
  transition: transform var(--am-dur-fast) var(--am-ease-standard);
  small {
    grid-column: 1;
    font-size: 13px;
    line-height: 18px;
    color: var(--am-ink-muted);
  }
  small[data-late="true"] {
    font-weight: 700;
    color: var(--am-accent-ink);
  }
  strong {
    grid-column: 1;
    font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
    font-variant-numeric: lining-nums;
    font-size: 23px;
    line-height: 29px;
  }
  > span {
    grid-column: 2;
    grid-row: 1 / span 3;
    display: grid;
    place-items: center;
    min-height: 44px;
    padding: 0 16px;
    border-radius: 16px;
    background: var(--am-grad-sunrise);
    color: #0b1f3a;
    font-size: 14px;
    font-weight: 700;
  }
  &:active {
    transform: scale(0.98);
  }
  &:focus-visible {
    outline: 3px solid var(--am-accent-500);
    outline-offset: 2px;
  }
`;
const Facts = styled.p`
  && {
    position: absolute;
    left: 22px;
    right: 22px;
    bottom: 58px;
    color: #fff;
  }
`;
const Track = styled.div`
  height: 10px;
  margin-bottom: 16px;
  border-radius: 5px;
  background: var(--am-success-50);
  overflow: hidden;
`;
const Fill = styled(motion.div)`
  height: 100%;
  border-radius: 5px;
  background: var(--am-grad-growth);
`;
const More = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin: -12px 0;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--am-brand-600);
`;

export default function Overview() {
  const { data } = usePartner();
  const now = useNow();
  const reduce = useReducedMotion();
  const { home, reports, milestones, requests } = data;
  const byPeriod = (p: string) => reports.find((r) => r.period === p);
  const returned = reports.find((r) => r.status === "changes_requested");
  const oldest = data.overdue.at(-1);
  const next = returned?.period ?? oldest ?? data.periods.find((p) => !byPeriod(p.period) || byPeriod(p.period)?.status === "draft")?.period;
  const due = data.periods.find((p) => p.period === next)?.due_on;
  const done = milestones.filter((m) => m.status === "done").length;
  const open = milestones.filter((m) => m.status !== "done").slice(0, 3);
  const answered = requests.filter((r) => !r.closed && r.messages.at(-1)?.from === "staff");

  const tiles: { href: string; label: string; hint: string; icon: NavIcon; on: boolean }[] = [
    {
      href: "/partner/funding",
      label: "Funding and repayments",
      hint: data.agreement_to_sign ? "Agreement to read" : "Money in, and what is left",
      icon: "wallet",
      on: data.agreement_to_sign,
    },
    {
      href: "/partner/give-back",
      label: "Helping the next home",
      hint: data.gift_to_decide ? "Waiting for your choice" : "Always your choice",
      icon: "heart",
      on: data.gift_to_decide,
    },
    {
      href: "/partner/help",
      label: "Help and messages",
      hint: answered.length > 0 ? "You have a reply" : "Ask us anything",
      icon: "message",
      on: answered.length > 0,
    },
    {
      href: "/partner/home",
      label: "Our home",
      hint: home.project_title || "Your profile and stories",
      icon: "building",
      on: false,
    },
  ];

  return (
    <Page>
      <div>
        <Hero>
          <p>{dateLine(now)}</p>
          <h1>{home.name}</h1>
          <Horizon hour={hourOf(now)} />
          <Facts>
            {[
              home.children_supported != null && `${home.children_supported} children`,
              [home.region, home.country].filter(Boolean).join(", "),
            ]
              .filter(Boolean)
              .join(" · ")}
          </Facts>
        </Hero>
        {next ? (
          <Next href={`/partner/reports/${next}`}>
            <small data-late={!returned && !!oldest}>
              {returned ? "We asked for a change" : oldest ? "This report is late" : "Your next report"}
            </small>
            <strong>{month(next)}</strong>
            {due && !returned && <small>{oldest ? `It was due ${day(due)}` : `Due ${day(due)}`}</small>}
            <span>{returned ? "See change" : byPeriod(next) ? "Continue" : "Start"}</span>
          </Next>
        ) : (
          <Next href="/partner/reports">
            <small>You are up to date</small>
            <strong>All reports sent</strong>
            <span>See them</span>
          </Next>
        )}
      </div>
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

      <Section aria-label="Your home">
        <SectionHead>
          <h2>Your home</h2>
        </SectionHead>
        <Tasks>
          {tiles.map((t) => (
            <Task key={t.href} href={t.href} $on={t.on}>
              <i aria-hidden="true">
                <Icon name={t.icon} size={22} />
              </i>
              <span>
                {t.label}
                <small>{t.hint}</small>
              </span>
            </Task>
          ))}
        </Tasks>
      </Section>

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
                <Muted style={{ marginBottom: 8 }}>
                  {done} of {milestones.length} done
                </Muted>
                <Track aria-hidden="true">
                  <Fill
                    initial={{ width: 0 }}
                    animate={{ width: `${(done / milestones.length) * 100}%` }}
                    transition={{ duration: reduce ? 0 : 0.9, ease: [0.22, 1, 0.36, 1], delay: reduce ? 0 : 0.2 }}
                  />
                </Track>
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
