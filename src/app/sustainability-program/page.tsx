"use client";

import styled from "styled-components";
import { motion } from "framer-motion";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { media } from "@/styles/theme";

/* ───── Hero ───── */

const Hero = styled.section`
  position: relative;
  padding: clamp(140px, 18vh, 210px) 0 ${({ theme }) => theme.space[8]};
  background: ${({ theme }) => theme.gradients.dawn};
  overflow: hidden;
`;

const HeroGlow = styled.div`
  position: absolute;
  top: -20%;
  right: -10%;
  width: 52%;
  height: 92%;
  background: radial-gradient(circle at 55% 45%, rgba(247, 183, 51, 0.14), transparent 66%);
  pointer-events: none;
`;

const HeroCopy = styled.div`
  max-width: 680px;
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
  max-width: 56ch;
  line-height: 1.65;
`;

const HeroActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 2rem;
`;

/* ───── Philosophy band ───── */

const Philosophy = styled.section`
  padding: ${({ theme }) => theme.space[6]} 0;
  background: ${({ theme }) => theme.gradients.trust};
  color: #fff;
  overflow: hidden;
`;

const Cycle = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 0.5rem 0.25rem;
`;

const CycleWord = styled(motion.span)`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: clamp(1.05rem, 2.4vw, 1.75rem);
  font-weight: 700;
  letter-spacing: 0.02em;
  padding: 0 0.5rem;

  &:nth-child(odd) {
    color: ${({ theme }) => theme.colors.hopeGold};
  }
`;

const CycleSep = styled.span`
  color: rgba(255, 255, 255, 0.35);
  font-size: 1rem;
`;

/* ───── Generic section ───── */

const SectionWrap = styled.section<{ $soft?: boolean }>`
  padding: ${({ theme }) => theme.space.section} 0;
  background: ${({ $soft, theme }) => ($soft ? theme.colors.bgSoft : "transparent")};
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.4rem 0 0.75rem;
`;

const SectionIntro = styled.p`
  font-size: 1.02rem;
  line-height: 1.7;
  color: ${({ theme }) => theme.colors.inkSoft};
  max-width: 64ch;
  margin: 0 0 2.5rem;
`;

/* ───── Lifecycle ───── */

const Timeline = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0;
  position: relative;

  &::before {
    content: "";
    position: absolute;
    left: 17px;
    top: 18px;
    bottom: 18px;
    width: 2px;
    background: linear-gradient(
      180deg,
      ${({ theme }) => theme.colors.hopeGold},
      ${({ theme }) => theme.colors.foundationGreen}
    );
    ${media.md} {
      left: 19px;
    }
  }
`;

const Phase = styled(motion.li)`
  display: flex;
  gap: 1.1rem;
  align-items: flex-start;
  padding: 0.7rem 0;
  position: relative;
`;

const PhaseDot = styled.span`
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #fff;
  border: 2px solid ${({ theme }) => theme.colors.hopeGold};
  font-size: 0.8rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.trustBlue};
  ${media.md} {
    width: 40px;
    height: 40px;
  }
`;

const PhaseBody = styled.div`
  padding-top: 0.35rem;
  h3 {
    margin: 0 0 0.25rem;
    font-size: 1.02rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.ink};
  }
  p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkMuted};
    max-width: 58ch;
  }
`;

/* ───── Initiative cards ───── */

const CardGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
  ${media.md} {
    grid-template-columns: repeat(2, 1fr);
  }
  ${media.lg} {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const InitCard = styled(motion.article)`
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.card};
  padding: 1.5rem;
  box-shadow: ${({ theme }) => theme.shadow.soft};
  transition: box-shadow 0.3s ${({ theme }) => theme.ease.out},
    transform 0.3s ${({ theme }) => theme.ease.out};

  &:hover {
    box-shadow: ${({ theme }) => theme.shadow.lift};
    transform: translateY(-3px);
  }

  h3 {
    margin: 1rem 0 0.5rem;
    font-family: ${({ theme }) => theme.font.heading};
    font-size: 1.15rem;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const InitIcon = styled.div<{ $bg: string }>`
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: ${({ $bg }) => $bg};
  display: grid;
  place-items: center;
  font-size: 1.4rem;
`;

/* ───── Principles ───── */

const PrincipleList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.9rem;
  ${media.md} {
    grid-template-columns: repeat(2, 1fr);
    gap: 1rem 2rem;
  }
`;

const Principle = styled.li`
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  font-size: 0.93rem;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkSoft};

  svg {
    flex-shrink: 0;
    margin-top: 3px;
    color: ${({ theme }) => theme.colors.foundationGreen};
  }
`;

/* ───── Safeguard notice ───── */

const Safeguard = styled.aside`
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  padding: 1.5rem;
  border-radius: ${({ theme }) => theme.radius.md};
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  box-shadow: ${({ theme }) => theme.shadow.soft};

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    color: ${({ theme }) => theme.colors.foundationGreen};
  }
  h3 {
    margin: 0 0 0.45rem;
    font-size: 1.05rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  p {
    margin: 0;
    font-size: 0.92rem;
    line-height: 1.65;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

/* ───── CTA ───── */

const CtaBand = styled.section`
  padding: ${({ theme }) => theme.space[12]} 0;
  background: ${({ theme }) => theme.gradients.growth};
  color: #fff;
  text-align: center;
`;

const CtaTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  margin: 0.5rem 0 0.75rem;
`;

const CtaSub = styled.p`
  color: rgba(255, 255, 255, 0.82);
  max-width: 54ch;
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

/* ───── Data ───── */

const CYCLE = ["Receive", "Build", "Grow", "Repay", "Give back", "Repeat"];

const LIFECYCLE = [
  { t: "Application and verification", d: "An orphanage applies with a costed development plan. The authorised representative verifies their identity, then the organisation itself is verified." },
  { t: "Development assessment", d: "We assess the plan against the resources the organisation already holds — land, buildings, water, skills — and what the local market will actually buy." },
  { t: "Approval and planning", d: "An approved plan is turned into milestones, with the equipment, timeline and operating costs agreed in writing." },
  { t: "Funding agreement", d: "Terms are set out and signed before any money moves. Nothing is disbursed against an unsigned agreement." },
  { t: "Funding disbursement", d: "Funds are released against the agreed milestones rather than as a single lump sum." },
  { t: "Business establishment", d: "The project is built: the land is prepared, the structures go up, the first stock or seed arrives." },
  { t: "Operational monitoring", d: "Progress and spending are reported on a regular schedule, so problems surface while they can still be fixed." },
  { t: "Repayment", d: "Repayment begins only once the project is earning, on the agreed schedule — never from the children's food or school fees." },
  { t: "Sustainability assessment", d: "We confirm the business covers its own costs and contributes to the home's running expenses." },
  { t: "Minimum reserve confirmation", d: "The organisation must hold an agreed cash reserve before anything further is asked of it." },
  { t: "Pay-it-forward eligibility", d: "Only after the reserve is confirmed and the children's needs are fully met does the organisation become eligible to contribute." },
  { t: "Contribution to another orphanage", d: "An agreed share of surplus helps fund the next community in the queue — and that relationship is recorded publicly." },
];

const INITIATIVES = [
  { icon: "🌾", bg: "#F0FDF4", t: "Agriculture and crops", d: "Arable production sized to the land available, with a buyer identified before planting." },
  { icon: "🐓", bg: "#FFFBEB", t: "Poultry and livestock", d: "Layer and broiler units, goats and cattle — fast to income and well understood locally." },
  { icon: "🏪", bg: "#EFF6FF", t: "Small business", d: "Retail, services and trading enterprises run by the home and its community." },
  { icon: "🛠️", bg: "#FDF2F8", t: "Crafts and manufacturing", d: "Workshop production that creates both income and skills for older children." },
  { icon: "🛒", bg: "#FFF7ED", t: "Online revenue", d: "Products sold through the foundation marketplace, reaching buyers beyond the local market." },
  { icon: "🏡", bg: "#ECFDF5", t: "Community development", d: "The permanent home project and the infrastructure the wider community shares." },
];

const PRINCIPLES = [
  "This is a development programme, not a donation scheme — support is structured around a documented plan.",
  "Every orphanage receiving development support commits to the self-sustainability programme.",
  "Children's food, education, healthcare, housing and welfare always take priority over repayment.",
  "Repayment begins only once the funded project is actually earning.",
  "A minimum cash reserve must be held before pay-it-forward contributions begin.",
  "Contributions are based on documented financial performance, never on an estimate.",
  "Every funding decision and contribution carries a complete transaction history.",
  "One self-sustaining community helps fund the next, so the network grows itself.",
];

export default function SustainabilityProgramPage() {
  return (
    <>
      <Navbar />
      <main>
        <Hero>
          <HeroGlow />
          <Container $wide>
            <HeroCopy>
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                <SectionLabel>The programme</SectionLabel>
              </motion.div>
              <HeroTitle>
                From dependence to <em>independence</em> — and then to helping others
              </HeroTitle>
              <HeroSub>
                Sarah&rsquo;s Foundation does not simply send money to orphanages. We help
                them build businesses that pay for the children in their care, and ask that
                once they are standing on their own, they help the next home do the same.
              </HeroSub>
              <HeroActions>
                <Button href="/apply" variant="primary">
                  Apply for the programme →
                </Button>
                <Button href="/lineup" variant="secondary">
                  See who is waiting
                </Button>
              </HeroActions>
            </HeroCopy>
          </Container>
        </Hero>

        {/* Philosophy */}
        <Philosophy>
          <Container $wide>
            <Cycle>
              {CYCLE.map((w, i) => (
                <motion.span
                  key={w}
                  style={{ display: "contents" }}
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.07 }}
                >
                  <CycleWord>{w}</CycleWord>
                  {i < CYCLE.length - 1 && <CycleSep aria-hidden>→</CycleSep>}
                </motion.span>
              ))}
            </Cycle>
          </Container>
        </Philosophy>

        {/* Initiatives */}
        <SectionWrap>
          <Container $wide>
            <SectionLabel>What gets built</SectionLabel>
            <SectionTitle>The kinds of projects we fund</SectionTitle>
            <SectionIntro>
              A sustainability project has to suit the land, the skills and the market
              around it. These are the categories we work in — the specific plan always
              comes from the organisation itself.
            </SectionIntro>
            <CardGrid>
              {INITIATIVES.map((it, i) => (
                <InitCard
                  key={it.t}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.45, delay: i * 0.05 }}
                >
                  <InitIcon $bg={it.bg} aria-hidden>
                    {it.icon}
                  </InitIcon>
                  <h3>{it.t}</h3>
                  <p>{it.d}</p>
                </InitCard>
              ))}
            </CardGrid>
          </Container>
        </SectionWrap>

        {/* Lifecycle */}
        <SectionWrap $soft>
          <Container>
            <SectionLabel>Step by step</SectionLabel>
            <SectionTitle>How a community moves through the programme</SectionTitle>
            <SectionIntro>
              Each stage has to be completed before the next begins. The order matters —
              it is what keeps funding tied to a real plan and keeps the children&rsquo;s
              needs ahead of any financial obligation.
            </SectionIntro>
            <Timeline>
              {LIFECYCLE.map((p, i) => (
                <Phase
                  key={p.t}
                  initial={{ opacity: 0, x: -12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-30px" }}
                  transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.3) }}
                >
                  <PhaseDot>{i + 1}</PhaseDot>
                  <PhaseBody>
                    <h3>{p.t}</h3>
                    <p>{p.d}</p>
                  </PhaseBody>
                </Phase>
              ))}
            </Timeline>
          </Container>
        </SectionWrap>

        {/* Principles */}
        <SectionWrap>
          <Container>
            <SectionLabel>Ground rules</SectionLabel>
            <SectionTitle>The principles we hold to</SectionTitle>
            <SectionIntro>
              These are not aspirations. They are the conditions every funding decision in
              the programme is checked against.
            </SectionIntro>
            <PrincipleList>
              {PRINCIPLES.map((p) => (
                <Principle key={p}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  {p}
                </Principle>
              ))}
            </PrincipleList>
          </Container>
        </SectionWrap>

        {/* Safeguard */}
        <SectionWrap $soft>
          <Container>
            <Safeguard>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l8 3.2v5.6c0 5.3-3.4 9.3-8 11.2-4.6-1.9-8-5.9-8-11.2V5.2L12 2Z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              <div>
                <h3>Children come first, always</h3>
                <p>
                  No repayment schedule and no pay-it-forward contribution is ever allowed
                  to come out of a child&rsquo;s meals, schooling, healthcare or housing. An
                  organisation only becomes eligible to contribute after its own children
                  are fully provided for and it holds the agreed cash reserve. Where a
                  funded project struggles, the obligation is restructured — not taken from
                  the children.
                </p>
              </div>
            </Safeguard>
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
              <SectionLabel $onDark>Get started</SectionLabel>
              <CtaTitle>Run an orphanage that could stand on its own?</CtaTitle>
              <CtaSub>
                If you have land, a plan, or simply an idea of the business your community
                could run, we would like to hear from you. Applications are open.
              </CtaSub>
              <CtaActions>
                <Button href="/apply" variant="light">
                  Start an application
                </Button>
                <Button href="/lineup" variant="light">
                  View the funding lineup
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
