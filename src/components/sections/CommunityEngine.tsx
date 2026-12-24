"use client";

import Link from "next/link";
import styled from "styled-components";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { income, priorities } from "@/data/programme";
import { media } from "@/styles/theme";

const Wrap = styled.section`
  padding: ${({ theme }) => theme.space.section} 0;
  background: ${({ theme }) => theme.colors.bgPremium};
`;

const Head = styled.div`
  max-width: 760px;
  margin-bottom: clamp(2rem, 5vw, 3.5rem);
  h2 {
    margin: 1rem 0 1rem;
    font-size: ${({ theme }) => theme.type.h2};
    line-height: 1.08;
  }
  p {
    margin: 0;
    max-width: 60ch;
    font-size: 1.08rem;
    line-height: 1.7;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Layout = styled.div`
  display: grid;
  gap: 2.5rem;
  ${media.lg} {
    grid-template-columns: 0.8fr 1.2fr;
    gap: 5rem;
  }
  h3 {
    margin: 0 0 1rem;
    font-size: 1.25rem;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
`;

const Sources = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  a {
    display: flex;
    align-items: center;
    gap: 1rem;
    min-height: 68px;
    border-top: 1px solid ${({ theme }) => theme.colors.borderStrong};
    font-weight: 600;
    font-size: 1.05rem;
    color: ${({ theme }) => theme.colors.ink};
    text-decoration: none;
    transition: padding 0.25s;
  }
  li:last-child a {
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderStrong};
  }
  a:hover {
    padding-left: 0.5rem;
    color: ${({ theme }) => theme.colors.forestGreen};
  }
  a:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 2px;
  }
  svg:first-child {
    width: 26px;
    height: 26px;
    color: ${({ theme }) => theme.colors.foundationGreen};
  }
  svg:last-child {
    width: 18px;
    height: 18px;
    margin-left: auto;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

/* Each level starts further in than the one above: what one does not need
   spills over to the next. */
const Falls = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
`;

const TONES = [
  { bg: "#F7B733", fg: "#0B1F3A" },
  { bg: "#A9CFA3", fg: "#0B1F3A" },
  { bg: "#2F7A3C", fg: "#FFFFFF" },
  { bg: "#103D7A", fg: "#FFFFFF" },
];

const Level = styled.div<{ $i: number }>`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.2rem 1.1rem;
  align-items: center;
  margin-left: calc(${({ $i }) => $i} * clamp(12px, 4vw, 52px));
  padding: 1.15rem 1.4rem;
  border-radius: 8px 28px 28px 8px;
  background: ${({ $i }) => TONES[$i]!.bg};
  color: ${({ $i }) => TONES[$i]!.fg};
  b {
    grid-row: span 2;
    font-family: ${({ theme }) => theme.font.heading};
    font-size: 2.1rem;
    line-height: 1;
  }
  strong {
    font-size: 1.12rem;
  }
  span {
    font-size: 0.95rem;
    line-height: 1.5;
  }
`;

export function CommunityEngine() {
  return (
    <Wrap id="community">
      <Container $wide>
        <Reveal>
          <Head>
            <SectionLabel>Our own community comes first</SectionLabel>
            <h2>We are building it here before we ask anyone else to.</h2>
            <p>
              Sarah&rsquo;s Foundation is becoming the first home in the chain. The aim is to earn
              enough to care for the children, cover our costs, and have something left to share.
            </p>
          </Head>
        </Reveal>
        <Layout>
          <div>
            <h3>Where the income comes from</h3>
            <Sources>
              {income.map((s) => (
                <li key={s.name}>
                  <Link href={s.href}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={s.icon} /></svg>
                    {s.name}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                  </Link>
                </li>
              ))}
            </Sources>
          </div>
          <div>
            <h3>Who it goes to, in this order</h3>
            <Falls>
              {priorities.map((p, i) => (
                <li key={p.name}>
                  <Reveal delay={i * 0.12}>
                    <Level $i={i}>
                      <b aria-hidden="true">{i + 1}</b>
                      <strong>{p.name}</strong>
                      <span>{p.line}</span>
                    </Level>
                  </Reveal>
                </li>
              ))}
            </Falls>
          </div>
        </Layout>
      </Container>
    </Wrap>
  );
}
