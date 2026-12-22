"use client";

import styled from "styled-components";
import { motion } from "framer-motion";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { media } from "@/styles/theme";

const Wrap = styled.section`
  padding: ${({ theme }) => theme.space.section} 0;
  background: ${({ theme }) => theme.colors.bgPremium};
`;

const Layout = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 2.5rem;
  align-items: center;
  ${media.lg} {
    grid-template-columns: 1fr 1fr;
    gap: 4rem;
  }
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.5rem 0 1rem;
  line-height: 1.15;
  em {
    font-style: italic;
    color: ${({ theme }) => theme.colors.foundationGreen};
  }
`;

const Lede = styled.p`
  font-size: 1.02rem;
  line-height: 1.7;
  color: ${({ theme }) => theme.colors.inkSoft};
  margin: 0 0 1.5rem;
  max-width: 54ch;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
`;

const Cycle = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.75rem;
`;

const Stage = styled(motion.li)`
  display: flex;
  gap: 0.9rem;
  align-items: flex-start;
  padding: 1rem 1.15rem;
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  box-shadow: ${({ theme }) => theme.shadow.soft};
`;

const Num = styled.span`
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: ${({ theme }) => theme.gradients.growth};
  color: #fff;
  font-size: 0.8rem;
  font-weight: 700;
`;

const StageBody = styled.div`
  h3 {
    margin: 0.15rem 0 0.2rem;
    font-size: 0.97rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.ink};
  }
  p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.55;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const STAGES = [
  { t: "Receive", d: "A verified orphanage receives funding for a costed business plan." },
  { t: "Build & grow", d: "They build the farm, the flock or the enterprise, and it starts earning." },
  { t: "Repay", d: "Once the project earns, repayment begins — never from the children's needs." },
  { t: "Give back", d: "When sustainable, they help fund the next orphanage in the queue." },
];

export function ProgrammePreview() {
  return (
    <Wrap id="programme">
      <Container $wide>
        <Layout>
          <div>
            <SectionLabel>Self-sustainability programme</SectionLabel>
            <Title>
              We don&rsquo;t just fund orphanages. We help them <em>fund themselves</em>.
            </Title>
            <Lede>
              Orphanages across the world apply to build a business that pays for the
              children in their care — a farm, a poultry unit, a small enterprise. Once
              they&rsquo;re standing on their own, they help the next home do the same.
            </Lede>
            <Actions>
              <Button href="/lineup" variant="primary">
                See who&rsquo;s waiting for funding →
              </Button>
              <Button href="/sustainability-program" variant="secondary">
                How it works
              </Button>
            </Actions>
          </div>

          <Cycle>
            {STAGES.map((s, i) => (
              <Stage
                key={s.t}
                initial={{ opacity: 0, x: 18 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.45, delay: i * 0.08 }}
              >
                <Num>{i + 1}</Num>
                <StageBody>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                </StageBody>
              </Stage>
            ))}
          </Cycle>
        </Layout>
      </Container>
    </Wrap>
  );
}
