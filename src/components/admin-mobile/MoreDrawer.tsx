"use client";

import NextLink from "next/link";
import styled, { keyframes } from "styled-components";
import { useEffect, useState } from "react";
import { Avatar } from "./Avatar";
import { SearchField } from "./SearchField";
import { Sheet } from "./Sheet";
import { Icon } from "./icons";
import { amMedia } from "./tokens";
import { isActive, secondaryGrouped, type NavGroup, type NavLink } from "./nav";

type Props = {
  open: boolean;
  onClose: () => void;
  roles: string[];
  activeHref: string | null;
  primary: NavLink[];
  userName: string;
  userEmail: string;
  mfaVerified: boolean;
  onSignOut: () => void;
};

const TONES: Record<NavGroup, [string, string]> = {
  primary: ["var(--am-brand-50)", "var(--am-brand-600)"],
  ops: ["var(--am-accent-50)", "var(--am-accent-ink)"],
  people: ["var(--am-info-50)", "var(--am-info-600)"],
  programs: ["var(--am-success-50)", "var(--am-success-600)"],
  settings: ["var(--am-bg-soft)", "var(--am-ink-muted)"],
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

const roleName = (r: string) => {
  const s = r.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function MoreDrawer({
  open,
  onClose,
  roles,
  activeHref,
  primary,
  userName,
  userEmail,
  mfaVerified,
  onSignOut,
}: Props) {
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const needle = q.trim().toLowerCase();
  const path = activeHref ?? "";
  const all = [
    { group: "primary" as NavGroup, title: "Everyday", items: primary },
    ...secondaryGrouped(roles),
  ];
  // The most specific match wins, so Production does not also light Businesses.
  const current = all
    .flatMap((g) => g.items)
    .filter((n) => isActive(path, n.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const groups = all
    .map((g) => ({ ...g, items: g.items.filter((n) => n.label.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length > 0);

  let i = 0;
  return (
    <Sheet open={open} onClose={onClose} title="Where to?">
      <SearchField
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onClear={() => setQ("")}
        placeholder="Find a section"
        aria-label="Find a section"
      />
      <nav aria-label="All sections">
        {groups.map((g) => (
          <Group key={g.group}>
            <GroupTitle>{g.title}</GroupTitle>
            <Tiles>
              {g.items.map((n) => (
                <Tile
                  key={n.href}
                  href={n.href}
                  onClick={onClose}
                  data-active={n.href === current || undefined}
                  aria-current={n.href === current ? "page" : undefined}
                  $bg={TONES[g.group][0]}
                  $fg={TONES[g.group][1]}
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
        {groups.length === 0 && <None role="status">No section matches “{q.trim()}”.</None>}
      </nav>

      <Account>
        <Avatar name={userName} size="md" />
        <Who>
          <strong>{userName}</strong>
          <span>{userEmail}</span>
          <span>
            {roles.map(roleName).join(", ") || "No role"} · two-step sign-in{" "}
            {mfaVerified ? "on" : "off"}
          </span>
        </Who>
        <SignOutBtn
          type="button"
          onClick={() => {
            onClose();
            onSignOut();
          }}
        >
          Sign out
        </SignOutBtn>
      </Account>
    </Sheet>
  );
}
