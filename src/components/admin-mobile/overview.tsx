"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { useEffect, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { amMedia } from "./tokens";

// The opening screen of every signed-in area: a sunrise that follows the
// reader's clock, then tiles for what they can do.

/* ------------------------------ Horizon hero ------------------------------ */

export const Hero = styled.section`
  position: relative;
  overflow: hidden;
  border-radius: 32px;
  padding: 22px 22px 136px;
  color: #f4f7fb;
  background: linear-gradient(180deg, #0b1f3a 0%, #103d7a 62%, #2a5c9c 100%);
  box-shadow: 0 24px 48px rgba(16, 61, 122, 0.24);

  h1 {
    position: relative;
    z-index: 1;
    margin: 4px 0 0;
    max-width: 14ch;
    color: #fff;
    font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
    font-size: clamp(30px, 9vw, 44px);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.02em;
  }
  > p {
    position: relative;
    z-index: 1;
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
    color: #c9d8ec;
  }
  ${amMedia.lg} {
    padding: 32px 32px 150px;
    h1 {
      max-width: none;
    }
  }
`;

const Sky = styled.svg`
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 170px;
  pointer-events: none;
`;

/** Keeps the sun round on wide screens, where the hills stretch. */
const Arc = styled(Sky)`
  left: auto;
  right: 0;
  max-width: 390px;
`;

export const Waiting = styled.div`
  position: absolute;
  left: 22px;
  right: 22px;
  bottom: 18px;
  display: flex;
  align-items: baseline;
  gap: 10px;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;

  strong {
    font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
    font-variant-numeric: lining-nums;
    font-size: 44px;
    line-height: 1;
  }
  ${amMedia.lg} {
    left: 32px;
  }
`;

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** The sun climbs and sets with the reader's own clock; at night it is a moon. */
export function Horizon({ hour }: { hour: number | null }) {
  const day = hour !== null && hour >= 6 && hour < 19;
  const t = hour === null ? 0 : day ? clamp((hour - 6) / 13) : clamp(((hour + 5) % 24) / 11);
  const x = 60 + t * 270;
  const y = 108 - Math.sin(t * Math.PI) * 44;
  return (
    <MotionConfig reducedMotion="user">
      <Arc viewBox="0 0 390 170" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <path
          d="M60 108Q195 20 330 108"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeDasharray="2 7"
          strokeLinecap="round"
        />
        {hour !== null && (
          <motion.g
            initial={{ x, y: 150, opacity: 0 }}
            animate={{ x, y, opacity: 1 }}
            transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <circle r="38" fill={day ? "#f7b733" : "#a6d7ff"} opacity="0.16" />
            <circle r="26" fill={day ? "#f7b733" : "#a6d7ff"} opacity="0.2" />
            <circle r="16" fill={day ? "#f7b733" : "#eaf1fb"} />
          </motion.g>
        )}
      </Arc>
      <Sky viewBox="0 0 390 170" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 112C70 72 130 88 200 102s130 8 190-16v84H0z" fill="#2f7a3a" />
        <path d="M0 128c90-30 160-10 230-6s110-8 160-22v70H0z" fill="#1e5d35" />
      </Sky>
    </MotionConfig>
  );
}

/* --------------------------------- Tiles ---------------------------------- */

export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
`;

export const SectionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--am-ink);
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 4px;
    font-size: 14px;
    font-weight: 700;
    color: var(--am-brand-500);
    text-decoration: none;
  }
  a:focus-visible {
    outline: 2px solid var(--am-brand-500);
    border-radius: 8px;
  }
`;

export const Tasks = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  ${amMedia.lg} {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
`;

export const Task = styled(NextLink)<{ $on: boolean }>`
  display: grid;
  grid-template-columns: 1fr auto;
  align-content: space-between;
  gap: 18px 8px;
  min-height: 132px;
  padding: 16px;
  border-radius: 26px;
  background: ${({ $on }) => ($on ? "var(--am-accent-50)" : "var(--am-surface)")};
  box-shadow: ${({ $on }) =>
    $on ? "inset 0 0 0 1.5px rgba(242, 140, 40, 0.35)" : "var(--am-shadow-1)"};
  color: var(--am-ink);
  text-decoration: none;
  transition: transform var(--am-dur-fast) var(--am-ease-standard);

  /* With an odd number of tiles the first takes the full row. */
  &:first-child:nth-last-child(odd) {
    grid-column: 1 / -1;
    ${amMedia.lg} {
      grid-column: auto;
    }
  }
  > i {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: 15px;
    background: ${({ $on }) => ($on ? "var(--am-grad-sunrise)" : "var(--am-brand-50)")};
    color: ${({ $on }) => ($on ? "#0b1f3a" : "var(--am-brand-600)")};
  }
  > strong {
    font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
    font-variant-numeric: lining-nums;
    font-size: 36px;
    line-height: 42px;
  }
  > span {
    grid-column: 1 / -1;
    font-size: 14px;
    font-weight: 600;
    line-height: 19px;
    small {
      display: block;
      font-size: 13px;
      font-weight: 500;
      color: var(--am-ink-muted);
    }
  }
  &:active {
    transform: scale(0.97);
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;

/** Runs to the edge of the screen so it is clear there is more to the side. */
export const Reel = styled.div`
  display: flex;
  gap: 12px;
  margin: 0 -16px;
  padding: 2px 16px 12px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-padding: 0 16px;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
  ${amMedia.lg} {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin: 0;
    padding: 0;
    overflow: visible;
  }
`;

export function greetingFor(hour: number): string {
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** The reader's own time. Null on the server, whose clock is not theirs. */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  return now;
}
export const hourOf = (d: Date | null) => (d ? d.getHours() + d.getMinutes() / 60 : null);
export const dateLine = (d: Date | null) =>
  d ? d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : "\u00a0";
