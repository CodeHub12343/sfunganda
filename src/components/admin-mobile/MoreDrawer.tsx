"use client";

import { MenuAccount, MenuSheet, type MenuTone } from "./MenuSheet";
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

const TONE: Record<NavGroup, MenuTone> = {
  primary: "blue",
  ops: "gold",
  people: "blue",
  programs: "green",
  settings: "plain",
};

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
  const groups = [
    { group: "primary" as NavGroup, title: "Everyday", items: primary },
    ...secondaryGrouped(roles),
  ].map((g) => ({ title: g.title, tone: TONE[g.group], items: g.items }));
  // The most specific match wins, so Production does not also light Businesses.
  const current = groups
    .flatMap((g) => g.items)
    .filter((n) => isActive(activeHref ?? "", n.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <MenuSheet open={open} onClose={onClose} groups={groups} current={current}>
      <MenuAccount
        name={userName}
        lines={[
          userEmail,
          `${roles.map(roleName).join(", ") || "No role"} · two-step sign-in ${mfaVerified ? "on" : "off"}`,
        ]}
        onSignOut={() => {
          onClose();
          onSignOut();
        }}
      />
    </MenuSheet>
  );
}
