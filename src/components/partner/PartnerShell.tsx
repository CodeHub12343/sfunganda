"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import styled from "styled-components";
import {
  AdminToastProvider,
  BottomTabBar,
  Button,
  EmptyState,
  Icon,
  MenuAccount,
  MenuSheet,
  Skeleton,
  TopBar,
  amMedia,
  dawnGlow,
  phonePage,
  useAdminToast,
  type MenuGroup,
  type NavIcon,
} from "@/components/admin-mobile";
import { ApiClientError, api } from "@/lib/api";
import type { Dashboard } from "./kit";

export const DRAFT_KEY = "sfu_report_";

type Ctx = {
  data: Dashboard;
  busy: string | null;
  reload: () => Promise<void>;
  /** Makes one change and shows the result. Resolves false if it failed. */
  act: (name: string, path: string, method: string, json: object | undefined, done: string) => Promise<boolean>;
};
const PartnerContext = createContext<Ctx | null>(null);
export function usePartner(): Ctx {
  const c = useContext(PartnerContext);
  if (!c) throw new Error("usePartner must be used inside PartnerShell");
  return c;
}

type Place = { href: string; label: string; icon: NavIcon };
/** The three used every week have a place in the dock; the rest are in its menu. */
const EVERYDAY: Place[] = [
  { href: "/partner", label: "Overview", icon: "home" },
  { href: "/partner/reports", label: "Reports", icon: "file-text" },
  { href: "/partner/help", label: "Help", icon: "message" },
];
const HOME_PLACES: Place[] = [
  { href: "/partner/milestones", label: "Milestones", icon: "check-square" },
  { href: "/partner/funding", label: "Funding and repayments", icon: "wallet" },
  { href: "/partner/give-back", label: "Helping the next home", icon: "heart" },
  { href: "/partner/home", label: "Our home", icon: "building" },
];
const ALL = [...EVERYDAY, ...HOME_PLACES];
const TABS = ALL.filter((p) => !["/partner/funding", "/partner/give-back"].includes(p.href));
const GROUPS: MenuGroup[] = [
  { title: "Everyday", tone: "blue", items: EVERYDAY },
  { title: "Your home", tone: "gold", items: HOME_PLACES },
  { title: "Website", tone: "green", items: [{ href: "/", label: "Sarah’s Foundation site", icon: "globe" }] },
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
    background: var(--am-bg);
    padding-bottom: 48px;
  }
`;
const Phone = styled.div`
  display: contents;
  ${amMedia.lg} {
    display: none;
  }
`;
const Top = styled.header`
  display: none;
  ${amMedia.lg} {
    display: block;
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--am-surface);
    border-bottom: 1px solid var(--am-border);
  }
`;
const Bar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 1080px;
  min-height: 60px;
  margin: 0 auto;
  padding: 0 16px;
  div {
    min-width: 0;
  }
  strong {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 16px;
  }
  small {
    font-size: 12.5px;
    color: var(--am-ink-muted);
  }
`;
const Tabs = styled.nav`
  display: flex;
  gap: 6px;
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 16px 10px;
`;
const Tab = styled(Link)<{ $on: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  color: ${({ $on }) => ($on ? "var(--am-brand-600)" : "var(--am-ink-muted)")};
  background: ${({ $on }) => ($on ? "var(--am-brand-50)" : "transparent")};
  &:hover {
    background: var(--am-brand-50);
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-600);
    outline-offset: -2px;
  }
`;
const Main = styled.main`
  ${phonePage}
  ${amMedia.lg} {
    max-width: 1080px;
    margin: 0 auto;
    padding: 20px 16px;
  }
`;

const isOn = (pathname: string, href: string) =>
  href === "/partner" ? pathname === href : pathname.startsWith(href);

export function PartnerShell({ children }: { children: React.ReactNode }) {
  return (
    <AdminToastProvider>
      <Shell>{children}</Shell>
    </AdminToastProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const toast = useAdminToast();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

  const reload = useCallback(async () => {
    try {
      setData(await api<Dashboard>("/partner"));
      setError(null);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "unauthorized") {
        router.replace(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      setError(e instanceof ApiClientError ? e.message : "Check your internet connection and try again.");
    }
  }, [router]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const act: Ctx["act"] = async (name, path, method, json, done) => {
    setBusy(name);
    try {
      setData(await api<Dashboard>(`/partner${path}`, { method, json }));
      toast.push({ message: done, tone: "success" });
      return true;
    } catch (e) {
      const field = e instanceof ApiClientError ? Object.values(e.fields ?? {})[0] : null;
      toast.push({
        message: field ?? (e instanceof ApiClientError ? e.message : "Not saved. Check your connection and try again."),
        tone: "danger",
      });
      return false;
    } finally {
      setBusy(null);
    }
  };

  async function signOut() {
    // Unsent reports hold money figures, so they do not stay on a shared phone.
    const drafts = Object.keys(localStorage).filter((k) => k.startsWith(DRAFT_KEY));
    if (drafts.length > 0 && !window.confirm("Some of your report is only saved on this device. Sign out and lose it?")) {
      return;
    }
    try {
      await api("/auth/sign-out", { json: {} });
      drafts.forEach((k) => localStorage.removeItem(k));
      router.replace("/sign-in");
    } catch {
      toast.push({ message: "Could not sign out. Check your connection.", tone: "danger" });
    }
  }

  const place = ALL.find((p) => isOn(pathname, p.href));
  const inDock = EVERYDAY.find((p) => p.href === place?.href)?.href ?? null;
  const waiting = data?.requests.filter((r) => !r.closed && r.messages.at(-1)?.from === "staff").length ?? 0;
  const dock = EVERYDAY.map((p) => ({
    ...p,
    ...(p.href === "/partner/reports" && { badge: data?.overdue.length, badgeLabel: "late" }),
    ...(p.href === "/partner/help" && { badge: waiting, badgeLabel: "to read" }),
  }));

  return (
    <Root>
      <Phone>
        <TopBar
          brand={data?.home.name ?? "Your home"}
          title={place?.label ?? "Your home"}
          back={
            pathname.startsWith("/partner/reports/") ? { href: "/partner/reports", label: "Reports" } : null
          }
        />
      </Phone>
      <Top>
        <Bar>
          <div>
            <strong>{data?.home.name ?? "Your home"}</strong>
            <small>Partner of Sarah&rsquo;s Foundation</small>
          </div>
          <Button variant="ghost" size="sm" onClick={signOut}>
            Sign out
          </Button>
        </Bar>
        <Tabs aria-label="Dashboard">
          {TABS.map((t) => (
            <Tab
              key={t.href}
              href={t.href}
              $on={isOn(pathname, t.href)}
              aria-current={isOn(pathname, t.href) ? "page" : undefined}
            >
              <Icon name={t.icon} size={20} />
              {t.label}
            </Tab>
          ))}
        </Tabs>
      </Top>
      <Main>
        {data ? (
          <PartnerContext.Provider value={{ data, busy, reload, act }}>{children}</PartnerContext.Provider>
        ) : error ? (
          <EmptyState
            title="Could not open your dashboard"
            description={error}
            action={<Button onClick={reload}>Try again</Button>}
          />
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            <Skeleton height={32} width={220} />
            <Skeleton height={160} />
            <Skeleton height={220} />
          </div>
        )}
      </Main>
      <Phone>
        <BottomTabBar
          label="Dashboard"
          tabs={dock}
          activeHref={inDock}
          onMoreClick={() => setMenu(true)}
          moreActive={!inDock}
          menuOpen={menu}
        />
      </Phone>
      <MenuSheet open={menu} onClose={() => setMenu(false)} groups={GROUPS} current={place?.href}>
        <MenuAccount
          name={data?.home.name ?? "Your home"}
          lines={["Partner of Sarah’s Foundation"]}
          onSignOut={() => {
            setMenu(false);
            void signOut();
          }}
        />
      </MenuSheet>
    </Root>
  );
}
