"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";
import { motion } from "framer-motion";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { ApplicantCard, type Applicant } from "@/components/program/ApplicantCard";
import { api } from "@/lib/api";
import type { AppStatus } from "@/components/program/StatusBadge";
import { media } from "@/styles/theme";

// What the public lineup endpoint returns. Deliberately narrow — the API's
// projection is allow-listed, so anything absent here is absent by design.
type LineupItem = {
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
};

function toApplicant(i: LineupItem): Applicant {
  return {
    slug: i.slug,
    name: i.name,
    country: i.country,
    region: i.region,
    childrenSupported: i.children_supported,
    background: i.background,
    projectTitle: i.project_title,
    projectCategory: i.project_category,
    fundingRequestedUsd:
      i.funding_requested_cents != null ? i.funding_requested_cents / 100 : undefined,
    status: i.status,
    identityVerified: i.identity_verified,
    orgVerified: i.org_verified,
    queuePosition: i.queue_position,
    appliedAt: i.applied_at,
  };
}

/* ───── Hero ───── */

const Hero = styled.section`
  position: relative;
  padding: clamp(140px, 18vh, 210px) 0 ${({ theme }) => theme.space[8]};
  background: ${({ theme }) => theme.gradients.dawn};
  overflow: hidden;
`;

const HeroGlow = styled.div`
  position: absolute;
  top: -25%;
  left: -8%;
  width: 55%;
  height: 95%;
  background: radial-gradient(circle at 50% 50%, rgba(61, 139, 55, 0.1), transparent 68%);
  pointer-events: none;
`;

const HeroCopy = styled.div`
  max-width: 700px;
`;

const HeroTitle = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h1};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.6rem 0 0;
  line-height: 1.08;
  em {
    font-style: italic;
    color: ${({ theme }) => theme.colors.sunriseOrange};
  }
`;

const HeroSub = styled.p`
  margin-top: 1.25rem;
  font-size: clamp(1.05rem, 1.3vw, 1.2rem);
  color: ${({ theme }) => theme.colors.inkSoft};
  max-width: 58ch;
  line-height: 1.65;
`;

const HeroActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 2rem;
`;

/* ───── Explainer strip ───── */

const Explainer = styled.div`
  display: grid;
  gap: 1rem;
  grid-template-columns: 1fr;
  padding: ${({ theme }) => theme.space[6]} 0;
  ${media.md} {
    grid-template-columns: repeat(3, 1fr);
    gap: 1.5rem;
  }
`;

const Step = styled.div`
  display: flex;
  gap: 0.9rem;
  align-items: flex-start;
`;

const StepNum = styled.div`
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: ${({ theme }) => theme.gradients.sunrise};
  color: #fff;
  font-weight: 700;
  font-size: 0.9rem;
  box-shadow: ${({ theme }) => theme.shadow.glow};
`;

const StepBody = styled.div`
  h3 {
    margin: 0.2rem 0 0.3rem;
    font-size: 1rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.ink};
  }
  p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

/* ───── Transparency notice ───── */

const Notice = styled.aside`
  display: flex;
  gap: 0.85rem;
  align-items: flex-start;
  padding: 1.1rem 1.25rem;
  margin-bottom: 2rem;
  border-radius: ${({ theme }) => theme.radius.md};
  background: #eff6ff;
  border: 1px solid #bfdbfe;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  p {
    margin: 0;
    font-size: 0.89rem;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  strong {
    color: ${({ theme }) => theme.colors.trustBlue};
  }
`;

/* ───── Filters ───── */

const FilterBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.75rem;
`;

const FilterGroup = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
`;

const Chip = styled.button<{ $active: boolean }>`
  padding: 8px 15px;
  border-radius: ${({ theme }) => theme.radius.pill};
  border: 1px solid
    ${({ $active, theme }) => ($active ? theme.colors.trustBlue : theme.colors.border)};
  background: ${({ $active, theme }) => ($active ? theme.colors.trustBlue : "#fff")};
  color: ${({ $active, theme }) => ($active ? "#fff" : theme.colors.inkSoft)};
  font-family: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ${({ theme }) => theme.ease.out};

  &:hover {
    border-color: ${({ theme }) => theme.colors.trustBlue};
    color: ${({ $active, theme }) => ($active ? "#fff" : theme.colors.trustBlue)};
  }
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 2px;
  }
`;

const FilterLabel = styled.span`
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.inkMuted};
  margin-right: 0.2rem;
`;

/* ───── Grid ───── */

const SectionWrap = styled.section<{ $soft?: boolean }>`
  padding: ${({ theme }) => theme.space.section} 0;
  background: ${({ $soft, theme }) => ($soft ? theme.colors.bgSoft : "transparent")};
`;

const SectionHead = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.4rem 0 0;
`;

const Count = styled.p`
  margin: 0;
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 22px;
  ${media.md} {
    grid-template-columns: repeat(2, 1fr);
  }
  ${media.xl} {
    grid-template-columns: repeat(3, 1fr);
  }
`;

/* ───── Empty state ───── */

const EmptyBlock = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 4.5rem 2rem;
  border-radius: ${({ theme }) => theme.radius.lg};
  border: 2px dashed ${({ theme }) => theme.colors.border};
  background: #fff;
`;

const EmptyIcon = styled.div`
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: ${({ theme }) => theme.gradients.dawn};
  display: grid;
  place-items: center;
  margin-bottom: 1.1rem;
  color: ${({ theme }) => theme.colors.sunriseOrange};
`;

const EmptyTitle = styled.h3`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: 1.35rem;
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0 0 0.55rem;
`;

const EmptySub = styled.p`
  font-size: 0.95rem;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkMuted};
  max-width: 48ch;
  margin: 0 0 1.75rem;
`;

/* ───── Closing CTA ───── */

const CtaBand = styled.section`
  padding: ${({ theme }) => theme.space[12]} 0;
  background: ${({ theme }) => theme.gradients.trust};
  color: #fff;
  text-align: center;
`;

const CtaTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  margin: 0.5rem 0 0.75rem;
`;

const CtaSub = styled.p`
  color: rgba(255, 255, 255, 0.78);
  max-width: 56ch;
  margin: 0 auto 2rem;
  font-size: 1.05rem;
  line-height: 1.65;
`;

const CtaActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
`;

/* ───── Filter options ───── */

const ALL_COUNTRIES = "All countries";
const CATEGORIES = [
  "All projects",
  "Agriculture",
  "Poultry & livestock",
  "Small business",
  "Food production",
  "Crafts & manufacturing",
] as const;
const FUNDING = ["All", "Awaiting funding", "Funding allocated", "Development active"] as const;

/**
 * Public funding pipeline. Only organisations that have consented to public
 * visibility and passed verification ever appear here — the list is served
 * from approved records, so it stays empty until the foundation publishes its
 * first applicant.
 */
const STATUS_PARAM: Record<string, string | undefined> = {
  "Awaiting funding": "awaiting_funding",
  "Funding allocated": "funding_allocated",
  "Development active": "development_active",
};

export default function LineupPage() {
  const [country, setCountry] = useState<string>(ALL_COUNTRIES);
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [funding, setFunding] = useState<string>(FUNDING[0]);

  const [countries, setCountries] = useState<string[]>([]);
  const [filtered, setFiltered] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtering happens server-side so the browser never receives applicants it
  // is not showing.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (country !== ALL_COUNTRIES) params.set("country", country);
    if (category !== CATEGORIES[0]) params.set("category", category);
    const status = STATUS_PARAM[funding];
    if (status) params.set("status", status);
    const qs = params.toString();

    api<{ items: LineupItem[]; filters: { countries: string[] } }>(
      `/applications/lineup${qs ? `?${qs}` : ""}`
    )
      .then((res) => {
        if (cancelled) return;
        setFiltered(res.items.map(toApplicant));
        setCountries(res.filters.countries);
      })
      .catch(() => {
        if (!cancelled) setFiltered([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [country, category, funding]);

  const countryOptions = [ALL_COUNTRIES, ...countries];

  return (
    <>
      <Navbar />
      <main>
        <Hero>
          <HeroGlow />
          <Container $wide>
            <HeroCopy>
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                <SectionLabel>Funding pipeline</SectionLabel>
              </motion.div>
              <HeroTitle>
                Orphanages waiting for their <em>first step</em> toward independence
              </HeroTitle>
              <HeroSub>
                These organisations have applied to the self-sustainability programme and
                completed verification. They are not yet funded. Each one has a costed plan
                for a farm, a flock, or a small business that would let them feed and
                school their children from their own income.
              </HeroSub>
              <HeroActions>
                <Button href="#pipeline" variant="primary">
                  See who is waiting →
                </Button>
                <Button href="/apply" variant="secondary">
                  Apply for the programme
                </Button>
              </HeroActions>
            </HeroCopy>
          </Container>
        </Hero>

        {/* How the pipeline works */}
        <Container $wide>
          <Explainer>
            <Step>
              <StepNum>1</StepNum>
              <StepBody>
                <h3>Apply and verify</h3>
                <p>
                  An orphanage applies with its development plan. The authorised
                  representative verifies their identity, then we verify the organisation
                  itself.
                </p>
              </StepBody>
            </Step>
            <Step>
              <StepNum>2</StepNum>
              <StepBody>
                <h3>Join the lineup</h3>
                <p>
                  Verified applicants who consent to public visibility appear here while
                  they wait. We cannot fund everyone at once, so the queue is open for
                  anyone to see.
                </p>
              </StepBody>
            </Step>
            <Step>
              <StepNum>3</StepNum>
              <StepBody>
                <h3>Build, grow, pass it on</h3>
                <p>
                  Once funded, the orphanage builds its business. When it is sustainable
                  and holding a safe reserve, it helps fund the next community in the
                  queue.
                </p>
              </StepBody>
            </Step>
          </Explainer>
        </Container>

        {/* Pipeline */}
        <SectionWrap $soft id="pipeline">
          <Container $wide>
            <SectionHead>
              <div>
                <SectionLabel>The lineup</SectionLabel>
                <SectionTitle>Verified applicants awaiting support</SectionTitle>
              </div>
              <Count>
                {loading
                  ? "Loading…"
                  : filtered.length === 0
                    ? "No applicants published yet"
                    : `${filtered.length} ${filtered.length === 1 ? "organisation" : "organisations"}`}
              </Count>
            </SectionHead>

            <Notice>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
              <p>
                <strong>This is a funding queue, not a ranking.</strong> Identity
                verification, organisation verification, programme approval and funding
                are shown as separate states. An organisation listed here has{" "}
                <strong>not</strong> received funding unless its status says so. We never
                publish identity documents, financial records or any child&rsquo;s personal
                details.
              </p>
            </Notice>

            <FilterBar>
              <FilterLabel>Country</FilterLabel>
              <FilterGroup>
                {countryOptions.map((c) => (
                  <Chip key={c} $active={country === c} onClick={() => setCountry(c)}>
                    {c}
                  </Chip>
                ))}
              </FilterGroup>
            </FilterBar>

            <FilterBar>
              <FilterLabel>Project</FilterLabel>
              <FilterGroup>
                {CATEGORIES.map((c) => (
                  <Chip key={c} $active={category === c} onClick={() => setCategory(c)}>
                    {c}
                  </Chip>
                ))}
              </FilterGroup>
            </FilterBar>

            <FilterBar>
              <FilterLabel>Status</FilterLabel>
              <FilterGroup>
                {FUNDING.map((f) => (
                  <Chip key={f} $active={funding === f} onClick={() => setFunding(f)}>
                    {f}
                  </Chip>
                ))}
              </FilterGroup>
            </FilterBar>

            {filtered.length === 0 ? (
              <EmptyBlock>
                <EmptyIcon>
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5" />
                  </svg>
                </EmptyIcon>
                <EmptyTitle>No applicants published yet</EmptyTitle>
                <EmptySub>
                  The self-sustainability programme is open for applications. Verified
                  organisations that consent to public visibility will be listed here as
                  they join the funding queue.
                </EmptySub>
                <Button href="/apply" variant="primary">
                  Apply for the programme
                </Button>
              </EmptyBlock>
            ) : (
              <Grid>
                {filtered.map((a) => (
                  <ApplicantCard key={a.slug} applicant={a} />
                ))}
              </Grid>
            )}
          </Container>
        </SectionWrap>

        {/* CTA */}
        <CtaBand>
          <Container>
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <SectionLabel $onDark>Fund a community</SectionLabel>
              <CtaTitle>Help the next orphanage become self-sustaining</CtaTitle>
              <CtaSub>
                Funding one development plan does more than cover a year of costs. It gives
                an orphanage an income, and an obligation to help the community behind it
                in the queue.
              </CtaSub>
              <CtaActions>
                <Button href="/#sponsor" variant="primary">
                  Support the programme
                </Button>
                <Button href="/sustainability-program" variant="light">
                  How the programme works
                </Button>
              </CtaActions>
            </motion.div>
          </Container>
        </CtaBand>
      </main>
      <Footer />
    </>
  );
}
