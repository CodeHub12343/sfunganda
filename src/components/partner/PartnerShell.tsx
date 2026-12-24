"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import styled from "styled-components";
import {
  AdminToastProvider,
  Button,
  EmptyState,
  Icon,
  Skeleton,
  amMedia,
  useAdminToast,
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

const TABS: { href: string; label: string; icon: NavIcon }[] = [
  { href: "/partner", label: "Overview", icon: "home" },
  { href: "/partner/reports", label: "Reports", icon: "file-text" },
  { href: "/partner/milestones", label: "Milestones", icon: "check-square" },
  { href: "/partner/help", label: "Help", icon: "share" },
  { href: "/partner/home", label: "Our home", icon: "building" },
];

const Root = styled.div`
  min-height: 100dvh;
  background: var(--am-bg);
  color: var(--am-ink);
  padding-bottom: calc(84px + env(safe-area-inset-bottom));
  ${amMedia.lg} {
    padding-bottom: 48px;
  }
`;
const Top = styled.header`
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--am-surface);
  border-bottom: 1px solid var(--am-border);
`;
const Inner = styled.div`
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 16px;
`;
const Bar = styled(Inner)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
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
  position: fixed;
  z-index: 30;
  left: 0;
  right: 0;
  bottom: 0;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  padding-bottom: env(safe-area-inset-bottom);
  background: var(--am-surface);
  border-top: 1px solid var(--am-border);
  ${amMedia.lg} {
    position: static;
    display: flex;
    gap: 6px;
    max-width: 1080px;
    margin: 0 auto;
    padding: 0 16px 10px;
    border: 0;
  }
`;
const Tab = styled(Link)<{ $on: boolean }>`
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 3px;
  min-height: 60px;
  font-size: 11.5px;
  font-weight: 600;
  text-decoration: none;
  color: ${({ $on }) => ($on ? "var(--am-brand-600)" : "var(--am-ink-muted)")};
  &:focus-visible {
    outline: 2px solid var(--am-brand-600);
    outline-offset: -2px;
  }
  ${amMedia.lg} {
    display: flex;
    align-items: center;
    min-height: 40px;
    padding: 0 14px;
    border-radius: 999px;
    font-size: 14px;
    background: ${({ $on }) => ($on ? "var(--am-brand-50)" : "transparent")};
    &:hover {
      background: var(--am-brand-50);
    }
  }
`;
const Main = styled.main`
  max-width: 1080px;
  margin: 0 auto;
  padding: 20px 16px;
`;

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

  return (
    <Root>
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
          {TABS.map((t) => {
            const on = t.href === "/partner" ? pathname === t.href : pathname.startsWith(t.href);
            return (
              <Tab key={t.href} href={t.href} $on={on} aria-current={on ? "page" : undefined}>
                <Icon name={t.icon} size={20} />
                {t.label}
              </Tab>
            );
          })}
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
    </Root>
  );
}
