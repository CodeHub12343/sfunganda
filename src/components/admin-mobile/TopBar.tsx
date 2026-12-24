"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { useEffect, useState } from "react";
import { amMedia } from "./tokens";

/**
 * The strip above every admin page on phones. It says where you are and, on a
 * detail page, takes you back. It is deliberately not a second menu: moving
 * between sections happens in the dock at the bottom and nowhere else.
 */
type Props = {
  title: string;
  /** What the strip says at the top of a page. */
  brand?: string;
  back: { href: string; label: string } | null;
};

const Bar = styled.header`
  position: sticky;
  top: 0;
  z-index: var(--am-z-sticky);
  display: flex;
  align-items: center;
  gap: 10px;
  height: calc(56px + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) 16px 0;
  color: var(--am-ink);

  &::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background: color-mix(in srgb, var(--am-bg-soft) 82%, transparent);
    backdrop-filter: blur(16px) saturate(1.4);
    border-bottom: 1px solid var(--am-border);
    opacity: 0;
    transition: opacity var(--am-dur-base) var(--am-ease-standard);
  }
  &[data-scrolled="true"]::before {
    opacity: 1;
  }
`;

const Sun = styled.span`
  position: relative;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: 10px;
  overflow: hidden;
  background: #103d7a;
  &::before {
    content: "";
    position: absolute;
    left: 6px;
    top: 10px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--am-grad-sunrise);
  }
  &::after {
    content: "";
    position: absolute;
    inset: 19px 0 0;
    background: #3d8b37;
  }
`;

const Swap = styled.span`
  display: grid;
  flex: 1 1 auto;
  min-width: 0;
  font-size: 15px;
  font-weight: 700;
  line-height: 22px;

  > span {
    grid-area: 1 / 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition:
      opacity var(--am-dur-base) var(--am-ease-standard),
      transform var(--am-dur-base) var(--am-ease-standard);
  }
  > span[data-on="false"] {
    opacity: 0;
    transform: translateY(8px);
  }
  ${amMedia.reduceMotion} {
    > span[data-on="false"] {
      transform: none;
    }
  }
`;

const BackLink = styled(NextLink)`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 44px;
  padding: 0 16px 0 6px;
  margin-left: -6px;
  border-radius: var(--am-radius-pill);
  color: var(--am-ink);
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;

  > i {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 12px;
    background: var(--am-surface);
    box-shadow: var(--am-shadow-1);
    transition: transform var(--am-dur-base) var(--am-ease-standard);
  }
  &:active > i {
    transform: translateX(-3px);
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;

function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 36);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return scrolled;
}

export function TopBar({ title, back, brand = "Sarah's Foundation" }: Props) {
  const scrolled = useScrolled();
  return (
    <Bar data-scrolled={scrolled ? "true" : "false"}>
      {back ? (
        <BackLink href={back.href} aria-label={`Back to ${back.label}`}>
          <i aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path
                d="m11 4-5 5 5 5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </i>
          {back.label}
        </BackLink>
      ) : (
        <>
          <Sun aria-hidden="true" />
          {/* The page's own heading is the real title; this repeats it once
              that heading has scrolled away. */}
          <Swap aria-hidden="true">
            <span data-on={!scrolled}>{brand}</span>
            <span data-on={scrolled}>{title}</span>
          </Swap>
        </>
      )}
    </Bar>
  );
}
