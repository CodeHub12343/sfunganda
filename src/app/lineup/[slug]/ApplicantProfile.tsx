"use client";

import styled from "styled-components";
import { motion } from "framer-motion";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { StatusBadge, VerificationChip, type AppStatus } from "@/components/program/StatusBadge";
import { media } from "@/styles/theme";

export type PublicApplicant = {
  slug: string;
  name: string;
  country: string;
  region?: string;
  background: string;
  project_title: string;
  project_category: string;
  children_supported?: number;
  funding_requested_cents?: number;
  status: AppStatus;
  identity_verified: boolean;
  org_verified: boolean;
  queue_position?: number;
  applied_at?: string;
  achievements?: { title: string; story: string; happened_on: string }[];
};

/* ───── Not published ───── */

const Empty = styled.main`
  min-height: 70vh;
  display: grid;
  place-items: center;
  padding: clamp(140px, 18vh, 200px) 0 ${({ theme }) => theme.space[12]};
  background: ${({ theme }) => theme.gradients.dawn};
`;

const Panel = styled.div`
  text-align: center;
  max-width: 48ch;
`;

const EmptyIcon = styled.div`
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: grid;
  place-items: center;
  margin: 0 auto 1.5rem;
  color: ${({ theme }) => theme.colors.sunriseOrange};
  box-shadow: ${({ theme }) => theme.shadow.soft};
`;

const EmptyTitle = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0 0 0.75rem;
`;

const EmptySub = styled.p`
  font-size: 1rem;
  line-height: 1.65;
  color: ${({ theme }) => theme.colors.inkSoft};
  margin: 0 0 2rem;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
`;

/* ───── Profile ───── */

const Hero = styled.section`
  padding: clamp(130px, 16vh, 190px) 0 ${({ theme }) => theme.space[6]};
  background: ${({ theme }) => theme.gradients.dawn};
`;

const Place = styled.p`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 0.6rem;
  font-size: 0.86rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const Name = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h2};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0 0 1rem;
  line-height: 1.12;
`;

const Badges = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1.25rem;
`;

const Body = styled.section`
  padding: ${({ theme }) => theme.space[8]} 0 ${({ theme }) => theme.space[12]};
`;

const Layout = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 2rem;
  align-items: start;
  ${media.lg} {
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 3rem;
  }
`;

const Prose = styled.div`
  h2 {
    font-family: ${({ theme }) => theme.font.heading};
    font-size: 1.4rem;
    color: ${({ theme }) => theme.colors.trustBlue};
    margin: 0 0 0.75rem;
  }
  p {
    font-size: 1rem;
    line-height: 1.7;
    color: ${({ theme }) => theme.colors.inkSoft};
    margin: 0 0 1.5rem;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  h3 {
    margin: 0 0 0.15rem;
    font-size: 1.1rem;
    color: ${({ theme }) => theme.colors.ink};
  }
  time {
    display: block;
    margin-bottom: 0.4rem;
    font-size: 0.85rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const Aside = styled.aside`
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.card};
  padding: 1.5rem;
  box-shadow: ${({ theme }) => theme.shadow.soft};
  ${media.lg} {
    position: sticky;
    top: 110px;
  }
`;

const Facts = styled.dl`
  display: grid;
  gap: 1rem;
  margin: 0 0 1.5rem;

  dt {
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.inkMuted};
    margin-bottom: 3px;
  }
  dd {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.ink};
  }
`;

const Disclaimer = styled.p`
  margin: 1.25rem 0 0;
  font-size: 0.78rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const usd = (cents: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);

export function ApplicantProfile({ applicant }: { applicant: PublicApplicant | null }) {
  if (!applicant) {
    return (
      <Empty>
        <Container>
          <Panel>
            <EmptyIcon>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5" />
              </svg>
            </EmptyIcon>
            <EmptyTitle>This profile isn&rsquo;t published</EmptyTitle>
            <EmptySub>
              We only publish an applicant&rsquo;s profile once the organisation has been
              verified and has given consent for public visibility. This one either
              hasn&rsquo;t reached that stage or is no longer listed.
            </EmptySub>
            <Actions>
              <Button href="/lineup" variant="primary">
                Back to the lineup
              </Button>
              <Button href="/sustainability-program" variant="secondary">
                How the programme works
              </Button>
            </Actions>
          </Panel>
        </Container>
      </Empty>
    );
  }

  const a = applicant;

  return (
    <main>
      <Hero>
        <Container>
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
            <SectionLabel>Funding pipeline</SectionLabel>
            <Place>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              {a.region ? `${a.region}, ${a.country}` : a.country}
            </Place>
            <Name>{a.name}</Name>
            <Badges>
              <StatusBadge status={a.status} />
              <VerificationChip label="Identity verified" verified={a.identity_verified} />
              <VerificationChip label="Organisation verified" verified={a.org_verified} />
            </Badges>
          </motion.div>
        </Container>
      </Hero>

      <Body>
        <Container>
          <Layout>
            <Prose>
              <h2>{a.project_title}</h2>
              <p>{a.background}</p>

              <h2>Why this matters</h2>
              <p>
                {a.name} has completed verification and is waiting for the funding that
                would let them build this project. Once it is earning, the home covers more
                of its own costs — and in time contributes toward the next orphanage in the
                queue.
              </p>

              {a.achievements && a.achievements.length > 0 && (
                <>
                  <h2>Achievements</h2>
                  {a.achievements.map((x) => (
                    <div key={`${x.happened_on}${x.title}`}>
                      <h3>{x.title}</h3>
                      <time dateTime={x.happened_on}>
                        {new Date(`${x.happened_on}T00:00:00Z`).toLocaleDateString("en", {
                          dateStyle: "long",
                          timeZone: "UTC",
                        })}
                      </time>
                      <p>{x.story}</p>
                    </div>
                  ))}
                </>
              )}
            </Prose>

            <Aside>
              <Facts>
                <div>
                  <dt>Project category</dt>
                  <dd>{a.project_category || "—"}</dd>
                </div>
                {a.children_supported != null && (
                  <div>
                    <dt>Children supported</dt>
                    <dd>{a.children_supported}</dd>
                  </div>
                )}
                {a.funding_requested_cents != null && (
                  <div>
                    <dt>Funding sought</dt>
                    <dd>{usd(a.funding_requested_cents)}</dd>
                  </div>
                )}
                {a.queue_position != null && (
                  <div>
                    <dt>Queue position</dt>
                    <dd>#{a.queue_position}</dd>
                  </div>
                )}
                {a.applied_at && (
                  <div>
                    <dt>Applied</dt>
                    <dd>{a.applied_at}</dd>
                  </div>
                )}
              </Facts>

              <Button href="/#sponsor" variant="primary" full>
                Support Sarah&rsquo;s Foundation
              </Button>
              <p style={{ margin: "0.75rem 0 0", fontSize: "0.85rem", lineHeight: 1.5 }}>
                Gifts go to Sarah&rsquo;s Foundation, not directly to this home.
              </p>

              <Disclaimer>
                Status reflects where this organisation sits in the programme. It has not
                received funding unless its status says so. We never publish identity
                documents, financial records or any child&rsquo;s personal details.
              </Disclaimer>
            </Aside>
          </Layout>
        </Container>
      </Body>
    </main>
  );
}
