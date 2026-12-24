"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { MotionConfig, motion } from "framer-motion";
import { Icon } from "./icons";
import type { NavLink } from "./nav";

/** The floating dock: the only way around the admin area on phones. */
type Props = {
  tabs: NavLink[];
  activeHref: string | null;
  onMoreClick: () => void;
  moreActive: boolean;
  menuOpen: boolean;
};

const Dock = styled(motion.nav)`
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: var(--am-dock-gap);
  z-index: var(--am-z-sticky);
  max-width: 440px;
  height: var(--am-dock-height);
  margin: 0 auto;
  padding: 6px;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 2px;
  border-radius: 26px;
  background: #0b1f3a;
  box-shadow:
    0 18px 40px rgba(7, 17, 29, 0.34),
    inset 0 0 0 1px rgba(255, 255, 255, 0.09);
`;

const itemStyles = `
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  border: 0;
  border-radius: 20px;
  background: transparent;
  color: #c3cfe0;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 14px;
  text-decoration: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: color var(--am-dur-base) var(--am-ease-standard);

  > svg, > span:last-child {
    position: relative;
    transition: transform var(--am-dur-base) var(--am-ease-standard);
  }
  &[data-active="true"] { color: #0b1f3a; font-weight: 700; }
  &:active > svg { transform: scale(0.86); }
  &:focus-visible { outline: 2px solid #f7b733; outline-offset: 2px; }
`;

const TabLink = styled(NextLink)`
  ${itemStyles}
`;
const TabBtn = styled.button`
  ${itemStyles}
`;

const Glow = styled(motion.span)`
  position: absolute;
  inset: 0;
  border-radius: 20px;
  background: var(--am-grad-sunrise);
`;

const glow = (
  <Glow
    layoutId="am-dock-glow"
    transition={{ type: "spring", stiffness: 420, damping: 34 }}
    aria-hidden="true"
  />
);

export function BottomTabBar({ tabs, activeHref, onMoreClick, moreActive, menuOpen }: Props) {
  return (
    <MotionConfig reducedMotion="user">
      <Dock aria-label="Admin" layoutRoot>
        {tabs.map((t) => {
          const on = t.href === activeHref;
          return (
            <TabLink
              key={t.href}
              href={t.href}
              data-active={on || undefined}
              aria-current={on ? "page" : undefined}
            >
              {on && glow}
              <Icon name={t.icon} size={22} />
              <span>{t.label}</span>
            </TabLink>
          );
        })}
        <TabBtn
          type="button"
          onClick={onMoreClick}
          data-active={moreActive || undefined}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
        >
          {moreActive && glow}
          <Icon name="grid" size={22} />
          <span>Menu</span>
        </TabBtn>
      </Dock>
    </MotionConfig>
  );
}
