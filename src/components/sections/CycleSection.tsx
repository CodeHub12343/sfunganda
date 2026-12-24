"use client";

import { useState } from "react";
import styled from "styled-components";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { cycle } from "@/data/programme";
import { media } from "@/styles/theme";

const Wrap = styled.section`
  position: relative;
  overflow: hidden;
  padding: ${({ theme }) => theme.space.section} 0;
  color: #fff;
  background:
    radial-gradient(60% 70% at 78% 45%, rgba(247, 183, 51, 0.17), transparent 70%),
    ${({ theme }) => theme.gradients.trust};
`;

const Layout = styled.div`
  display: grid;
  gap: 3rem;
  align-items: center;
  ${media.lg} {
    grid-template-columns: 1fr 1fr;
    gap: 5rem;
  }
`;

const Title = styled.h2`
  margin: 1rem 0 1.25rem;
  font-size: ${({ theme }) => theme.type.h2};
  line-height: 1.08;
  color: #fff;
`;

const Lede = styled.p`
  margin: 0 0 2rem;
  max-width: 50ch;
  font-size: 1.08rem;
  line-height: 1.7;
  color: ${({ theme }) => theme.colors.onDarkSoft};
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  a:last-child {
    color: #fff;
    text-underline-offset: 5px;
    text-decoration: underline;
  }
`;

const Wheel = styled.div`
  position: relative;
  width: min(100%, 520px);
  aspect-ratio: 1;
  margin-inline: auto;
  > svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }
`;

const Node = styled.button<{ $state: "done" | "on" | "todo" }>`
  position: absolute;
  translate: -50% -50%;
  width: clamp(52px, 15vw, 76px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  cursor: pointer;
  border: 2px solid
    ${({ $state, theme }) => ($state === "todo" ? "rgba(255,255,255,0.28)" : theme.colors.hopeGold)};
  background: ${({ $state, theme }) =>
    $state === "on" ? theme.gradients.sunrise : theme.colors.bgDark};
  color: ${({ $state, theme }) =>
    $state === "on" ? theme.colors.bgDark : $state === "done" ? theme.colors.hopeGold : "#fff"};
  box-shadow: ${({ $state }) => ($state === "on" ? "0 0 0 9px rgba(247,183,51,0.16)" : "none")};
  transition:
    background 0.3s,
    box-shadow 0.3s,
    border-color 0.3s;
  svg {
    width: 42%;
    height: 42%;
  }
  &:hover {
    border-color: ${({ theme }) => theme.colors.hopeGold};
  }
  &:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 4px;
  }
`;

const Centre = styled.div`
  position: absolute;
  inset: 24%;
  display: grid;
  place-content: center;
  text-align: center;
  strong {
    display: block;
    font-family: ${({ theme }) => theme.font.heading};
    font-size: clamp(1.7rem, 6vw, 2.7rem);
    line-height: 1.1;
    color: ${({ theme }) => theme.colors.hopeGold};
  }
  p {
    margin: 0.6rem 0 0;
    font-size: clamp(0.84rem, 2.6vw, 1rem);
    line-height: 1.5;
    color: ${({ theme }) => theme.colors.onDark};
  }
`;

const R = 42;
const LENGTH = 2 * Math.PI * R;
// Rounded so the server and browser render identical positions.
const place = (i: number) => {
  const a = (i / cycle.length) * 2 * Math.PI - Math.PI / 2;
  return { left: `${(50 + R * Math.cos(a)).toFixed(2)}%`, top: `${(50 + R * Math.sin(a)).toFixed(2)}%` };
};

export function CycleSection() {
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion();
  const step = cycle[active]!;

  return (
    <Wrap id="programme">
      <Container $wide>
        <Layout>
          <div>
            <SectionLabel $onDark>Our philosophy</SectionLabel>
            <Title>One home stands on its own. Then it helps the next.</Title>
            <Lede>
              Giving feeds a child today. A farm or a business can keep feeding them for years. We
              are building a way for orphanages anywhere to earn their own income, and to pass that
              chance on.
            </Lede>
            <Actions>
              <Button href="/sustainability-program">See how the programme works</Button>
              <a href="#orphanages">I run an orphanage</a>
            </Actions>
          </div>

          <Wheel role="group" aria-label="The six steps of the programme">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.7" />
              <motion.circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke="#F7B733"
                strokeWidth="1.3"
                strokeDasharray={LENGTH}
                initial={false}
                animate={{
                  strokeDashoffset:
                    active === cycle.length - 1 ? 0 : LENGTH * (1 - active / cycle.length),
                }}
                transition={{ duration: reduce ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
            {cycle.map((s, i) => (
              <Node
                key={s.key}
                type="button"
                style={place(i)}
                $state={i === active ? "on" : i < active ? "done" : "todo"}
                aria-label={`Step ${i + 1}: ${s.word}`}
                aria-pressed={i === active}
                onClick={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={s.icon} />
                </svg>
              </Node>
            ))}
            <Centre aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step.key}
                  initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.2 }}
                >
                  <strong>{step.word}</strong>
                  <p>{step.line}</p>
                </motion.div>
              </AnimatePresence>
            </Centre>
          </Wheel>
        </Layout>
      </Container>
    </Wrap>
  );
}
