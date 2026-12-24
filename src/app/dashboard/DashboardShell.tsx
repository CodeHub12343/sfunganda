"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import styled from "styled-components";
import { useCallback, useEffect, useState } from "react";
import {
  BottomTabBar,
  MenuAccount,
  MenuSheet,
  TopBar,
  amMedia,
  dawnGlow,
  phonePage,
  type MenuGroup,
  type NavIcon,
} from "@/components/admin-mobile";
import { ToastProvider } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { UPDATES_READ } from "./events";

type Me = {
  user: { id: string; email: string; display_name: string } | null;
};

type Place = { href: string; label: string; icon: NavIcon };
const NAV: Place[] = [
  { href: "/dashboard", label: "Overview", icon: "home" },
  { href: "/dashboard/follows", label: "Following", icon: "star" },
  { href: "/dashboard/donations", label: "Donations", icon: "heart" },
  { href: "/dashboard/notifications", label: "Notifications", icon: "bell" },
  { href: "/dashboard/preferences", label: "Preferences", icon: "settings" },
  { href: "/dashboard/account", label: "Account", icon: "user" },
];
const DOCK: Place[] = [
  { href: "/dashboard", label: "Overview", icon: "home" },
  { href: "/dashboard/donations", label: "Donations", icon: "heart" },
  { href: "/dashboard/notifications", label: "Updates", icon: "bell" },
];
const GROUPS: MenuGroup[] = [
  { title: "Your account", tone: "blue", items: NAV },
  {
    title: "Sarah’s Foundation",
    tone: "gold",
    items: [
      { href: "/projects", label: "Find a project", icon: "folder" },
      { href: "/#sponsor", label: "Give again", icon: "heart" },
      { href: "/transparency", label: "Where money goes", icon: "wallet" },
      { href: "/", label: "Website", icon: "globe" },
    ],
  },
];

const Root = styled.div`
  position: relative;
  isolation: isolate;
  min-height: 100dvh;
  overflow-x: clip;
  background: var(--am-bg-soft);
  color: var(--am-ink);
  ${dawnGlow}
  ${amMedia.lg} {
    overflow-x: visible;
    background: none;
  }
`;

const Phone = styled.div`
  display: contents;
  ${amMedia.lg} {
    display: none;
  }
`;

const Wrap = styled.div`
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;

  ${amMedia.lg} {
    display: grid;
    grid-template-columns: 240px minmax(0, 1fr);
    gap: 2.25rem;
    padding: 2rem 1.5rem 4rem;
  }
`;

/* ---------------- Desktop sidebar ---------------- */

const Aside = styled.aside`
  display: none;

  ${amMedia.lg} {
    display: block;
    background: #fff;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: ${({ theme }) => theme.radius.md};
    padding: 1rem;
    box-shadow: ${({ theme }) => theme.shadow.ring};
    height: fit-content;
    position: sticky;
    top: 1.5rem;
  }
`;

const AsideHeader = styled.div`
  padding: 0.4rem 0.6rem 0.9rem;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  margin-bottom: 0.75rem;

  h2 {
    font-family: ${({ theme }) => theme.font.heading};
    font-size: 1.05rem;
    color: ${({ theme }) => theme.colors.trustBlue};
    margin: 0;
    font-weight: 700;
  }

  small {
    display: block;
    margin-top: 0.2rem;
    color: ${({ theme }) => theme.colors.inkMuted};
    font-size: 0.78rem;
  }
`;

const NavList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 0.2rem;
`;

const NavLink = styled(NextLink)<{ $active: boolean }>`
  display: flex;
  align-items: center;
  padding: 0.6rem 0.85rem;
  border-radius: 10px;
  color: ${({ theme, $active }) =>
    $active ? theme.colors.trustBlue : theme.colors.inkSoft};
  text-decoration: none;
  font-size: 0.93rem;
  font-weight: ${({ $active }) => ($active ? 600 : 500)};
  background: ${({ $active }) => ($active ? "rgba(16, 61, 122, 0.07)" : "transparent")};
  position: relative;

  &::before {
    content: "";
    position: absolute;
    left: 0;
    top: 25%;
    bottom: 25%;
    width: 3px;
    border-radius: 3px;
    background: ${({ theme, $active }) =>
      $active ? theme.gradients.sunrise : "transparent"};
  }

  &:hover,
  &:focus-visible {
    background: rgba(16, 61, 122, 0.07);
    color: ${({ theme }) => theme.colors.trustBlue};
  }
`;

const MainCol = styled.main`
  ${phonePage}
  ${amMedia.lg} {
    padding: 0;
  }
`;

const SignOutButton = styled.button`
  margin-top: 0.75rem;
  width: 100%;
  display: block;
  padding: 0.6rem 0.85rem;
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  color: #991b1b;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  text-align: left;

  &:hover,
  &:focus-visible {
    background: #fef2f2;
    border-color: #fecaca;
  }
`;

export function DashboardShell({ me, children }: { me: Me; children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);

  const place = NAV.find((n) => isActive(n.href));
  const inDock = DOCK.find((n) => n.href === place?.href)?.href ?? null;

  // The dock shows how many updates are unread. Opening a page may change it.
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let live = true;
    const read = () =>
      api<{ unread_notifications: number }>("/me/dashboard").then(
        (d) => live && setUnread(d.unread_notifications),
        () => {},
      );
    void read();
    window.addEventListener(UPDATES_READ, read);
    return () => {
      live = false;
      window.removeEventListener(UPDATES_READ, read);
    };
  }, [pathname]);

  const signOut = useCallback(async () => {
    try {
      await api("/auth/sign-out", { json: {} });
    } finally {
      router.replace("/sign-in");
    }
  }, [router]);

  return (
    <ToastProvider>
      <Root className="am-light">
        <Phone>
          <TopBar title={place?.label ?? "Your account"} back={null} />
        </Phone>
        <Wrap>
        <Aside aria-label="Dashboard">
          <AsideHeader>
            <h2>{me.user?.display_name ?? "Dashboard"}</h2>
            <small>Supporter area</small>
          </AsideHeader>
          <nav aria-label="Dashboard">
            <NavList>
              {NAV.map((n) => (
                <li key={n.href}>
                  <NavLink href={n.href} $active={isActive(n.href)}>
                    {n.label}
                  </NavLink>
                </li>
              ))}
            </NavList>
          </nav>
          <SignOutButton type="button" onClick={signOut}>
            Sign out
          </SignOutButton>
        </Aside>

        <MainCol>{children}</MainCol>
        </Wrap>
        <Phone>
          <BottomTabBar
            label="Dashboard"
            tabs={DOCK.map((t) => (t.icon === "bell" ? { ...t, badge: unread, badgeLabel: "unread" } : t))}
            activeHref={inDock}
            onMoreClick={() => setOpen(true)}
            moreActive={!inDock}
            menuOpen={open}
          />
        </Phone>
        <MenuSheet open={open} onClose={() => setOpen(false)} groups={GROUPS} current={place?.href}>
          <MenuAccount
            name={me.user?.display_name ?? "Supporter"}
            lines={[me.user?.email ?? "Supporter"]}
            onSignOut={() => {
              setOpen(false);
              void signOut();
            }}
          />
        </MenuSheet>
      </Root>
    </ToastProvider>
  );
}
