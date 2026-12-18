"use client";

import { Fragment } from "react";
import styled, { css } from "styled-components";
import { motion } from "framer-motion";
import { Container, Section } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Reveal, RevealGroup, revealItem } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import { media } from "@/styles/theme";

type Accent = "gold" | "green" | "blue";

type Activity = {
  id: string;
  title: string;
  cadence: string;
  time: string;
  blurb: string;
  detail: string;
  accent: Accent;
  led_by: string;
};

const activities: Activity[] = [
  {
    id: "school",
    title: "Schooling & homework club",
    cadence: "Mon – Fri",
    time: "7:30 – 15:30",
    blurb:
      "Primary and secondary classes at the local school, followed by a staffed homework hour at the home.",
    detail:
      "Transport, uniforms, exercise books and lunch are provided. An adult sits with the group for homework every afternoon so no child is left behind on a subject.",
    accent: "blue",
    led_by: "Teacher Agnes · Leon",
  },
  {
    id: "meals",
    title: "Three meals, every day",
    cadence: "Daily",
    time: "7:00 · 13:00 · 19:00",
    blurb:
      "Breakfast, lunch and dinner cooked on-site from the farm and the market — no exceptions, no skipped days.",
    detail:
      "Posho, beans, rice, matoke, greens from the garden and eggs from the chickens. The weekly menu rotates so the children eat a balanced plate across the week.",
    accent: "gold",
    led_by: "Mama Grace · kitchen team",
  },
  {
    id: "health",
    title: "Health checks & clinic runs",
    cadence: "Weekly + on-call",
    time: "Thursdays",
    blurb:
      "A standing Thursday clinic visit for routine care, plus same-day runs for anything urgent.",
    detail:
      "Every child's medical card is kept at the home. Deworming, malaria tests, immunisations and dental checks are tracked on a shared calendar so nothing slips.",
    accent: "green",
    led_by: "Nurse Rose · Leon",
  },
  {
    id: "counseling",
    title: "One-on-one counseling",
    cadence: "Weekly",
    time: "Wed afternoons",
    blurb:
      "A quiet hour with a trained counselor — space to talk through the hard things, and the ordinary ones too.",
    detail:
      "Sessions are confidential. Group work and family-tracing conversations happen separately, with safeguarding oversight on both.",
    accent: "blue",
    led_by: "Counselor Mariam",
  },
  {
    id: "worship",
    title: "Worship & devotion",
    cadence: "Sundays + evenings",
    time: "Sun 9:00 · nightly 20:00",
    blurb:
      "Church on Sunday morning and a short, gentle devotion with the whole household each evening before bed.",
    detail:
      "The children choose songs on rotation and lead when they want to. Attendance at outside worship is a choice, never a condition of care.",
    accent: "gold",
    led_by: "Pastor Samuel · the household",
  },
  {
    id: "farm",
    title: "Farm & kitchen garden",
    cadence: "Daily chores",
    time: "6:30 · 17:00",
    blurb:
      "Feeding the chickens, tending the garden, weeding the maize — small, age-appropriate jobs that feed the home back.",
    detail:
      "Older children earn a small stipend from poultry sales they help manage. Everything they grow lands on the dinner table that week.",
    accent: "green",
    led_by: "Farm team · the older boys",
  },
  {
    id: "play",
    title: "Play, sport & music",
    cadence: "Daily",
    time: "After school",
    blurb:
      "Football on the pitch, netball, drumming, and plenty of unstructured play — because childhood matters here, not just outcomes.",
    detail:
      "Visiting coaches run drills twice a month. Instruments live on an open shelf so any child can pick one up without asking.",
    accent: "gold",
    led_by: "Older kids · visiting coaches",
  },
  {
    id: "life-skills",
    title: "Life-skills Saturday",
    cadence: "Weekly",
    time: "Saturdays 10:00",
    blurb:
      "Cooking rotations, budgeting with real shillings, bike repair, first-aid — the quiet work of growing into an adult.",
    detail:
      "Each child keeps a notebook of what they've learned. By age 15 they can cook a full meal, patch a tyre, and keep a weekly budget.",
    accent: "blue",
    led_by: "Leon · rotating volunteers",
  },
];

const Head = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 760px;
  margin-bottom: 3rem;
  h2 {
    font-size: ${({ theme }) => theme.type.h3};
    color: ${({ theme }) => theme.colors.trustBlue};
    margin: 0;
  }
  p {
    color: ${({ theme }) => theme.colors.inkSoft};
    margin: 0;
  }
`;

const accentMap = {
  gold: css`
    --accent: ${({ theme }) => theme.colors.hopeGold};
    --accent-ink: ${({ theme }) => theme.colors.sunriseOrange};
    --accent-grad: ${({ theme }) => theme.gradients.sunrise};
  `,
  green: css`
    --accent: ${({ theme }) => theme.colors.foundationGreen};
    --accent-ink: ${({ theme }) => theme.colors.forestGreen};
    --accent-grad: ${({ theme }) => theme.gradients.growth};
  `,
  blue: css`
    --accent: ${({ theme }) => theme.colors.trustBlue};
    --accent-ink: ${({ theme }) => theme.colors.trustBlue};
    --accent-grad: ${({ theme }) => theme.gradients.trust};
  `,
};

const Grid = styled(RevealGroup)`
  display: grid;
  gap: 1.5rem;
  grid-template-columns: 1fr;
  ${media.md} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  ${media.lg} {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
`;

const Card = styled(motion.article)<{ $accent: Accent }>`
  ${({ $accent }) => accentMap[$accent]}
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 2rem;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.colors.bg};
  border: 1px solid ${({ theme }) => theme.colors.border};
  box-shadow: ${({ theme }) => theme.shadow.soft};
  overflow: hidden;
  transition:
    transform 0.4s ${({ theme }) => theme.ease.out},
    box-shadow 0.4s ${({ theme }) => theme.ease.out};

  &::before {
    content: "";
    position: absolute;
    inset: 0 0 auto 0;
    height: 4px;
    background: var(--accent-grad);
  }

  &:hover {
    transform: translateY(-6px);
    box-shadow: ${({ theme }) => theme.shadow.lift};
  }
`;

const CardTop = styled.header`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
`;

const IconRing = styled.div`
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--accent) 14%, white);
  color: var(--accent-ink);
  flex-shrink: 0;
`;

const CadencePill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  padding: 4px 12px;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: color-mix(in srgb, var(--accent) 10%, white);
  color: var(--accent-ink);
  font-size: 0.72rem;
  font-weight: ${({ theme }) => theme.weight.bold};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
`;

const Title = styled.h3`
  margin: 0;
  font-size: 1.25rem;
  color: ${({ theme }) => theme.colors.trustBlue};
  line-height: 1.3;
`;

const Time = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.font.body};
  font-size: 0.85rem;
  font-weight: ${({ theme }) => theme.weight.medium};
  color: ${({ theme }) => theme.colors.inkMuted};
  letter-spacing: 0.02em;
`;

const Blurb = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.inkSoft};
  line-height: 1.6;
`;

const Detail = styled.p`
  margin: 0;
  padding-top: 0.9rem;
  border-top: 1px dashed ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.inkMuted};
  font-size: 0.92rem;
  line-height: 1.55;
`;

const LedBy = styled.footer`
  margin-top: auto;
  padding-top: 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8rem;
  color: var(--accent-ink);
  font-weight: ${({ theme }) => theme.weight.semibold};
  letter-spacing: 0.02em;
  span.label {
    text-transform: uppercase;
    letter-spacing: 0.14em;
    font-size: 0.68rem;
    color: ${({ theme }) => theme.colors.inkMuted};
    font-weight: ${({ theme }) => theme.weight.bold};
  }
`;

const RhythmPanel = styled.div`
  margin-top: 4rem;
  padding: 2.5rem;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.gradients.dawn};
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: grid;
  gap: 2rem;
  grid-template-columns: 1fr;
  ${media.md} {
    grid-template-columns: 1fr 1.2fr;
    align-items: center;
    padding: 3rem;
  }
  h3 {
    font-size: ${({ theme }) => theme.type.h4};
    color: ${({ theme }) => theme.colors.trustBlue};
    margin: 0.5rem 0 0.75rem;
  }
  p {
    margin: 0 0 1.5rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const DayGrid = styled.ol`
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 0.5rem;
  grid-template-columns: 1fr;
  ${media.sm} {
    grid-template-columns: 80px 1fr;
    row-gap: 0.75rem;
    column-gap: 1.25rem;
    align-items: baseline;
  }
`;

const DayTime = styled.span`
  font-family: ${({ theme }) => theme.font.body};
  font-weight: ${({ theme }) => theme.weight.bold};
  color: ${({ theme }) => theme.colors.sunriseOrange};
  font-size: 0.95rem;
  letter-spacing: 0.02em;
`;

const DayLabel = styled.span`
  color: ${({ theme }) => theme.colors.ink};
  font-size: 0.98rem;
  line-height: 1.4;
`;

const CTAWrap = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
`;

const typicalDay: Array<[string, string]> = [
  ["06:30", "Wake, chores on the farm, tidy the dorms"],
  ["07:00", "Breakfast together — porridge, tea, fruit"],
  ["07:30", "Walk to school"],
  ["13:00", "Lunch at the home"],
  ["15:30", "School ends · homework hour"],
  ["17:00", "Play, sport, music · evening chores"],
  ["19:00", "Dinner"],
  ["20:00", "Devotion, then quiet reading"],
  ["21:00", "Lights out for the little ones"],
];

const icons: Record<string, React.ReactNode> = {
  school: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M3 8l9-4 9 4-9 4-9-4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M7 10v5c0 1.1 2.2 2.5 5 2.5s5-1.4 5-2.5v-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  meals: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 3v8a2 2 0 0 0 2 2v8M8 3v10M4 3v6a2 2 0 0 0 2 2M16 3c-1.5 0-3 2-3 5s1.5 5 3 5v8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  health: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 21s-7-4.5-7-9.5A4 4 0 0 1 12 9a4 4 0 0 1 7 2.5C19 16.5 12 21 12 21Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 11v4M10 13h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  counseling: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 6h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 4v-4H4a2 2 0 0 1-2-2V8" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  ),
  worship: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 3v18M8 8h8M5 21h14M7 21V11l5-3 5 3v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  farm: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 20V9M12 9c0-3 2-5 5-5-1 3-2 5-5 5ZM12 11c0-2.5-1.8-4.5-4.5-4.5C8.3 9 10 11 12 11Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M5 20h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  play: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 3v18M3 12h18M6 5l12 14M18 5 6 19" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  ),
  "life-skills": (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="m17 15 2 2 3-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

export function ActivitiesView() {
  return (
    <Section>
      <Container>
        <Head>
          <Reveal>
            <SectionLabel>What a week looks like</SectionLabel>
            <h2>The rhythms that make a home.</h2>
            <p>
              Donations keep a schedule running. These are the activities that
              fill the week at Sarah&apos;s Foundation — the routines that turn
              a safe building into somewhere a child actually grows up.
            </p>
          </Reveal>
        </Head>

        <Grid>
          {activities.map((a) => (
            <Card
              key={a.id}
              $accent={a.accent}
              variants={revealItem}
              initial="rest"
              whileHover="hover"
              animate="rest"
            >
              <CardTop>
                <IconRing>{icons[a.id]}</IconRing>
                <CadencePill>{a.cadence}</CadencePill>
              </CardTop>
              <Title>{a.title}</Title>
              <Time>{a.time}</Time>
              <Blurb>{a.blurb}</Blurb>
              <Detail>{a.detail}</Detail>
              <LedBy>
                <span className="label">Led by</span>
                {a.led_by}
              </LedBy>
            </Card>
          ))}
        </Grid>

        <Reveal>
          <RhythmPanel>
            <div>
              <SectionLabel>A typical weekday</SectionLabel>
              <h3>From sunrise to lights out.</h3>
              <p>
                No two days are identical, but the shape is steady on purpose —
                predictability is part of the care.
              </p>
              <CTAWrap>
                <Button href="/#volunteer" variant="secondary">
                  Volunteer with us
                </Button>
                <Button href="/#sponsor" variant="primary">
                  Fund a week
                </Button>
              </CTAWrap>
            </div>
            <DayGrid>
              {typicalDay.map(([time, label]) => (
                <Fragment key={time}>
                  <DayTime>{time}</DayTime>
                  <DayLabel>{label}</DayLabel>
                </Fragment>
              ))}
            </DayGrid>
          </RhythmPanel>
        </Reveal>
      </Container>
    </Section>
  );
}
