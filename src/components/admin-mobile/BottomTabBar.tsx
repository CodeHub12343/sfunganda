"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { useEffect, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { Icon } from "./icons";
import type { NavIcon } from "./nav";

export type DockTab = {
  label: string;
  href: string;
  icon: NavIcon;
  /** Shown as a number on the icon; nothing is shown for zero. */
  badge?: number;
  badgeLabel?: string;
};

/** The floating dock: the only way around the site and every signed-in area on phones. */
type Props = {
  /** Names the navigation for screen readers. */
  label?: string;
  tabs: DockTab[];
  activeHref: string | null;
  onMoreClick: () => void;
  moreActive: boolean;
  menuOpen: boolean;
  /** One tab that always stands out, such as Donate. */
  featured?: string;
};

const NOT_TYPING = /^(button|checkbox|radio|range|file|submit|reset|color|image)$/;

/** True while a text field is in use, when the keyboard needs the room. */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const check = () => {
      const el = document.activeElement;
      setTyping(
        el instanceof HTMLTextAreaElement ||
          (el instanceof HTMLInputElement && !NOT_TYPING.test(el.type))
      );
    };
    // focusout fires before the next field has focus.
    const later = () => setTimeout(check, 60);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return typing;
}

const Dock = styled(motion.nav)<{ $away: boolean }>`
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
  translate: 0 ${({ $away }) => ($away ? "160%" : "0")};
  visibility: ${({ $away }) => ($away ? "hidden" : "visible")};
  transition:
    translate var(--am-dur-slow) var(--am-ease-standard),
    visibility var(--am-dur-slow);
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
  &[data-soft="true"] { color: #fff; }
  &[data-featured="true"] { color: #0b1f3a; font-weight: 700; }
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

/** Used beside a featured tab, so only one thing in the dock is orange. */
const SoftGlow = styled(Glow)`
  background: rgba(255, 255, 255, 0.16);
`;

const Fill = styled.span`
  position: absolute;
  inset: 0;
  border-radius: 20px;
  background: var(--am-grad-sunrise);
`;

const Count = styled.b`
  position: absolute;
  top: 3px;
  left: calc(50% + 5px);
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: #f28c28;
  box-shadow: 0 0 0 2px #0b1f3a;
  color: #0b1f3a;
  font-size: 12px;
  line-height: 18px;
  text-align: center;
`;

export function BottomTabBar({
  label = "Admin",
  tabs,
  activeHref,
  onMoreClick,
  moreActive,
  menuOpen,
  featured,
}: Props) {
  const typing = useTyping();
  const Mark = featured ? SoftGlow : Glow;
  const glow = (
    <Mark
      layoutId="am-dock-glow"
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      aria-hidden="true"
    />
  );
  const soft = featured ? true : undefined;
  return (
    <MotionConfig reducedMotion="user">
      <Dock aria-label={label} layoutRoot $away={typing && !menuOpen}>
        {tabs.map((t) => {
          const on = t.href === activeHref;
          return (
            <TabLink
              key={t.href}
              href={t.href}
              data-active={on || undefined}
              data-soft={on && soft}
              data-featured={t.href === featured || undefined}
              aria-current={on ? "page" : undefined}
            >
              {t.href === featured ? <Fill aria-hidden="true" /> : on && glow}
              <Icon name={t.icon} size={22} />
              {t.badge ? (
                <Count aria-label={`${t.badge} ${t.badgeLabel ?? "new"}`}>{t.badge > 99 ? "99+" : t.badge}</Count>
              ) : null}
              <span>{t.label}</span>
            </TabLink>
          );
        })}
        <TabBtn
          type="button"
          onClick={onMoreClick}
          data-active={moreActive || undefined}
          data-soft={moreActive && soft}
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
