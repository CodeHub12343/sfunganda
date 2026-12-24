"use client";

import NextLink from "next/link";
import styled, { keyframes } from "styled-components";
import { useEffect, useState } from "react";
import { Avatar } from "./Avatar";
import { SearchField } from "./SearchField";
import { Sheet } from "./Sheet";
import { Icon } from "./icons";
import { amMedia } from "./tokens";
import type { NavIcon } from "./nav";

/** The "Where to?" panel behind every dock: tiles for each place, by group. */
export type MenuTone = "blue" | "gold" | "green" | "plain";
export type MenuGroup = {
  title: string;
  tone: MenuTone;
  items: { label: string; href: string; icon: NavIcon }[];
};

const TONES: Record<MenuTone, [string, string]> = {
  blue: ["var(--am-brand-50)", "var(--am-brand-600)"],
  gold: ["var(--am-accent-50)", "var(--am-accent-ink)"],
  green: ["var(--am-success-50)", "var(--am-success-600)"],
  plain: ["var(--am-bg-soft)", "var(--am-ink-muted)"],
};

const pop = keyframes`
  from { opacity: 0; transform: translateY(12px) scale(0.96); }
`;

const Group = styled.section`
  padding-top: 20px;
`;

const GroupTitle = styled.h3`
  margin: 0 0 10px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  color: var(--am-ink-muted);
`;

const Tiles = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 8px;
`;

const Tile = styled(NextLink)<{ $bg: string; $fg: string; $i: number }>`
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  min-height: 96px;
  min-width: 0;
  padding: 12px;
  border-radius: 22px;
  background: ${({ $bg }) => $bg};
  color: var(--am-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 17px;
  text-decoration: none;
  overflow-wrap: anywhere;
  animation: ${pop} 380ms var(--am-ease-standard) backwards;
  animation-delay: ${({ $i }) => Math.min($i, 12) * 22}ms;
  transition: transform var(--am-dur-fast) var(--am-ease-standard);

  > svg {
    color: ${({ $fg }) => $fg};
  }
  &:active {
    transform: scale(0.96);
  }
  &[data-active="true"] {
    background: #0b1f3a;
    color: #fff;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
    > svg {
      color: #f7b733;
    }
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
  ${amMedia.reduceMotion} {
    animation: none;
  }
`;

const None = styled.p`
  margin: 0;
  padding: 32px 0;
  text-align: center;
  font-size: 14px;
  color: var(--am-ink-muted);
`;


const Account = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 24px;
  padding: 12px;
  border-radius: 22px;
  border: 1px solid var(--am-border-strong);
`;

const Who = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  line-height: 17px;
  color: var(--am-ink-muted);
  > * {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  strong {
    font-size: 15px;
    line-height: 20px;
    color: var(--am-ink);
  }
`;

const SignOutBtn = styled.button`
  flex-shrink: 0;
  min-height: 44px;
  padding: 0 14px;
  background: var(--am-danger-50);
  color: var(--am-danger-600);
  border: 0;
  border-radius: 14px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;

type Props = {
  open: boolean;
  onClose: () => void;
  groups: MenuGroup[];
  current?: string;
  searchLabel?: string;
  /** Sits above the search field. */
  top?: React.ReactNode;
  /** Sits after the last group. */
  children?: React.ReactNode;
};

export function MenuSheet({
  open,
  onClose,
  groups,
  current,
  searchLabel = "Find a section",
  top,
  children,
}: Props) {
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const needle = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((n) => n.label.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length > 0);
  // Searching a handful of places is slower than looking at them.
  const searchable = groups.reduce((n, g) => n + g.items.length, 0) > 8;

  let i = 0;
  return (
    <Sheet open={open} onClose={onClose} title="Where to?">
      {top}
      {searchable && (
        <SearchField
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onClear={() => setQ("")}
          placeholder={searchLabel}
          aria-label={searchLabel}
        />
      )}
      <nav aria-label="All sections">
        {shown.map((g) => (
          <Group key={g.title}>
            <GroupTitle>{g.title}</GroupTitle>
            <Tiles>
              {g.items.map((n) => (
                <Tile
                  key={n.href}
                  href={n.href}
                  onClick={onClose}
                  data-active={n.href === current || undefined}
                  aria-current={n.href === current ? "page" : undefined}
                  $bg={TONES[g.tone][0]}
                  $fg={TONES[g.tone][1]}
                  $i={i++}
                >
                  <Icon name={n.icon} size={24} />
                  {/* Lets the one very long word break tidily. */}
                  {n.label.replace("Accomplishments", "Accomplish\u00adments")}
                </Tile>
              ))}
            </Tiles>
          </Group>
        ))}
        {shown.length === 0 && <None role="status">No section matches “{q.trim()}”.</None>}
      </nav>
      {children}
    </Sheet>
  );
}

/** Who is signed in, and the way out. */
export function MenuAccount({
  name,
  lines,
  onSignOut,
}: {
  name: string;
  lines: string[];
  onSignOut: () => void;
}) {
  return (
    <Account>
      <Avatar name={name} size="md" />
      <Who>
        <strong>{name}</strong>
        {lines.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </Who>
      <SignOutBtn type="button" onClick={onSignOut}>
        Sign out
      </SignOutBtn>
    </Account>
  );
}
