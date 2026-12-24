"use client";

import styled, { keyframes } from "styled-components";
import { useRouter, usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { AdminToastProvider } from "./Toast";
import { TopBar } from "./TopBar";
import { BottomTabBar } from "./BottomTabBar";
import { MoreDrawer } from "./MoreDrawer";
import { Sidebar } from "./Sidebar";
import { primaryTabs, titleFor, parentOf, isActive } from "./nav";
import { amMedia } from "./tokens";
import { UploadsProvider, UploadsBanner } from "./UploadsProvider";

type Me = {
  user: { id: string; email: string; display_name: string } | null;
  session: { mfa_verified: boolean };
  assignments: { role: string; scope_type: string; scope_id: string | null }[];
};

type Props = {
  me: Me;
  children: React.ReactNode;
};

const Root = styled.div`
  min-height: 100dvh;
  background: var(--am-bg-soft);
  color: var(--am-ink);
  position: relative;
  isolation: isolate;
  /* Contain any accidental mobile overflow (long tx memos, fixed-width
     SVGs, etc.) so the page never scrolls horizontally. */
  overflow-x: clip;

  /* First light behind the page title. */
  &::before {
    content: "";
    position: absolute;
    inset: 0 0 auto 0;
    height: 340px;
    z-index: -1;
    pointer-events: none;
    background:
      radial-gradient(90% 70% at 88% 0%, rgba(247, 183, 51, 0.3), transparent 70%),
      radial-gradient(70% 60% at 0% 0%, rgba(120, 160, 219, 0.2), transparent 70%);
  }

  ${amMedia.lg} {
    display: grid;
    grid-template-columns: 260px 1fr;
    overflow-x: visible;
    &::before {
      display: none;
    }
  }
`;

const SidebarSlot = styled.div`
  display: none;
  ${amMedia.lg} {
    display: block;
  }
`;

const MobileSlot = styled.div`
  display: contents;
  ${amMedia.lg} {
    display: none;
  }
`;

const rise = keyframes`
  from { opacity: 0; transform: translateY(14px); }
`;

const Main = styled.main`
  padding: 8px 16px 16px;
  /* Room for the dock plus a floating button or action bar above it. */
  padding-bottom: calc(var(--am-above-dock) + 88px);
  outline: none;
  /* Allow children in grid/flex layouts to shrink below their intrinsic
     width — without this, a long text/SVG child can push the main
     column wider than the viewport. */
  min-width: 0;

  ${amMedia.belowLg} {
    h1 {
      font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
      font-size: clamp(28px, 8vw, 36px);
      font-weight: 700;
      line-height: 1.12;
      letter-spacing: -0.02em;
      text-wrap: balance;
      overflow-wrap: anywhere;
    }
    :where(small) {
      font-size: 13px;
    }
    /* Below 16px, iPhones zoom the whole page when a field is tapped. */
    input,
    select,
    textarea {
      font-size: 16px;
    }
    /* The header already has the way back. */
    [data-am-back] {
      display: none;
    }
    /* Each block of a screen settles in just after the one above it. */
    > * > * {
      animation: ${rise} 460ms var(--am-ease-standard) backwards;
    }
    > * > *:nth-child(2) { animation-delay: 50ms; }
    > * > *:nth-child(3) { animation-delay: 100ms; }
    > * > *:nth-child(4) { animation-delay: 150ms; }
    > * > *:nth-child(n + 5) { animation-delay: 190ms; }
  }
  ${amMedia.reduceMotion} {
    > * > * {
      animation: none;
    }
  }

  ${amMedia.lg} {
    padding: 32px;
    padding-bottom: 32px;
    max-width: 1200px;
  }
`;

export function AppShell({ me, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const roles = me.assignments.map((a) => a.role);
  const userName = me.user?.display_name ?? "You";
  const userEmail = me.user?.email ?? "";
  const roleSummary = roles.length > 0 ? roles.join(", ") : "no roles";

  const primary = primaryTabs(roles);
  const activeHref =
    [...primary]
      .reverse()
      .find((n) => isActive(pathname ?? "", n.href))?.href ?? null;
  const moreActive = !activeHref;

  const signOut = useCallback(async () => {
    try {
      await api("/auth/sign-out", { json: {} });
    } finally {
      router.replace("/sign-in");
    }
  }, [router]);

  const title = titleFor(pathname ?? "");

  return (
    <AdminToastProvider>
     <UploadsProvider>
      <Root>
        <SidebarSlot>
          <Sidebar
            pathname={pathname ?? ""}
            roles={roles}
            userName={userName}
            userRoles={roleSummary}
            onSignOut={signOut}
          />
        </SidebarSlot>

        <div>
          <MobileSlot>
            <TopBar
              title={title}
              back={parentOf(pathname ?? "")}
            />
          </MobileSlot>

          <Main id="am-main" tabIndex={-1}>
            {children}
          </Main>

          <MobileSlot>
            <BottomTabBar
              tabs={primary}
              activeHref={activeHref}
              onMoreClick={() => setDrawerOpen(true)}
              moreActive={moreActive}
              menuOpen={drawerOpen}
            />
          </MobileSlot>
        </div>

        <MoreDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          activeHref={pathname ?? null}
          primary={primary}
          userName={userName}
          userEmail={userEmail}
          roles={roles}
          mfaVerified={me.session.mfa_verified}
          onSignOut={signOut}
        />

        <UploadsBanner />
      </Root>
     </UploadsProvider>
    </AdminToastProvider>
  );
}
