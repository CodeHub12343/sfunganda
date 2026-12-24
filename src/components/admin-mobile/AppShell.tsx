"use client";

import styled from "styled-components";
import { useRouter, usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { AdminToastProvider } from "./Toast";
import { TopBar } from "./TopBar";
import { BottomTabBar } from "./BottomTabBar";
import { MoreDrawer } from "./MoreDrawer";
import { Sidebar } from "./Sidebar";
import { primaryTabs, titleFor, parentOf, isActive } from "./nav";
import { dawnGlow, phonePage } from "./shell";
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

  ${dawnGlow}

  ${amMedia.lg} {
    display: grid;
    grid-template-columns: 260px 1fr;
    overflow-x: visible;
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

const Main = styled.main`
  ${phonePage}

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
