"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiClientError } from "@/lib/api";
import styled from "styled-components";
import { Badge, Banner, Button, Card, EmptyState, Skeleton, amMedia } from "@/components/admin-mobile";
import { useToast } from "@/components/ui/Toast";

export const dynamic = "force-dynamic";

type Period = {
  _id: string;
  code: string;
  status: "open" | "pending_close" | "closed";
  starts_on: string;
  ends_on: string;
  reopened_count: number;
  version: number;
  closed_at: string | null;
  snapshot: {
    gross_received_cents: number;
    net_received_cents: number;
    expenses_cents: number;
    base_currency: string;
  } | null;
};

function money(cents: number, currency: string): string {
  return `${currency} ${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
}

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--am-ink);
`;

const Muted = styled.p`
  margin: 6px 0 0;
  max-width: 62ch;
  font-size: 14px;
  line-height: 21px;
  color: var(--am-ink-muted);
`;

const OpenForm = styled.form`
  display: flex;
  align-items: flex-end;
  gap: 10px;
  label {
    display: grid;
    gap: 6px;
    flex: 1 1 auto;
    min-width: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--am-ink);
  }
  input {
    width: 100%;
    min-height: 48px;
    padding: 0 14px;
    border: 1px solid var(--am-border-strong);
    border-radius: var(--am-radius-md);
    background: var(--am-surface);
    color: var(--am-ink);
    font: inherit;
    font-weight: 500;
  }
`;

const Rows = styled.ul`
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  ${amMedia.lg} {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
`;

const Top = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  h2 {
    margin: 0;
    font-size: 19px;
    color: var(--am-ink);
  }
`;

const Figures = styled.dl`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px 16px;
  margin: 14px 0 0;
  padding: 14px 0 0;
  border-top: 1px solid var(--am-border);
  font-size: 14px;
  dt {
    color: var(--am-ink-muted);
  }
  dd {
    margin: 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--am-ink);
  }
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
`;

const STATUS = {
  open: { label: "Open", tone: "success" },
  pending_close: { label: "Closing", tone: "warning" },
  closed: { label: "Closed", tone: "neutral" },
} as const;

/** "2026-02" -> "February 2026". */
function monthName(code: string): string {
  const d = new Date(`${code}-01T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? code
    : d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Periods run on UTC midnights, so show them in UTC or the last day slips. */
const day = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

export default function PeriodsPage() {
  const toast = useToast();
  const [rows, setRows] = useState<Period[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [newCode, setNewCode] = useState("");

  const load = useCallback(async () => {
    setErr(null);
    try {
      const data = await api<Period[]>("/finance/periods");
      setRows(data);
    } catch (e) {
      setErr((e as ApiClientError).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function openOne() {
    try {
      await api("/finance/periods", { json: { code: newCode } });
      setNewCode("");
      void load();
      toast.push({ message: "Period opened", tone: "success" });
    } catch (e) {
      toast.push({ message: (e as ApiClientError).message, tone: "danger" });
    }
  }

  async function setStatus(code: string, status: Period["status"], version: number) {
    try {
      await api(`/finance/periods/${code}/status`, {
        json: { status, version },
      });
      void load();
      toast.push({ message: "Updated", tone: "success" });
    } catch (e) {
      toast.push({ message: (e as ApiClientError).message, tone: "danger" });
    }
  }

  return (
    <Page>
      <div>
        <Title>Accounting periods</Title>
        <Muted>
          Closing a month locks it: nothing can be posted or reversed inside its dates until it is
          reopened. The last figures are kept so you can compare after reopening.
        </Muted>
      </div>

      <Card>
        <OpenForm
          onSubmit={(e) => {
            e.preventDefault();
            void openOne();
          }}
        >
          <label>
            Open a new month
            <input
              placeholder="2026-02"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
            />
          </label>
          <Button type="submit" disabled={!/^\d{4}-\d{2}$/.test(newCode)}>
            Open
          </Button>
        </OpenForm>
      </Card>

      {err && (
        <Banner
          tone="danger"
          title="Could not load the periods"
          action={
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              Try again
            </Button>
          }
        >
          {err}
        </Banner>
      )}
      {rows === null && !err && <Skeleton height={160} radius="var(--am-radius-lg)" />}
      {rows?.length === 0 && (
        <Card padding="none">
          <EmptyState title="No periods yet" description="Open your first month above." />
        </Card>
      )}
      {rows && rows.length > 0 && (
        <Rows>
          {rows.map((p) => (
            <Card as="li" key={p._id}>
              <Top>
                <div>
                  <h2>{monthName(p.code)}</h2>
                  <Muted>
                    {day(new Date(p.starts_on))} to {day(new Date(new Date(p.ends_on).getTime() - 1))}
                    {p.reopened_count > 0 ? ` · reopened ${p.reopened_count}×` : null}
                  </Muted>
                </div>
                <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
              </Top>
              {p.snapshot && (
                <Figures>
                  <dt>Received</dt>
                  <dd>{money(p.snapshot.gross_received_cents, p.snapshot.base_currency)}</dd>
                  <dt>Received after fees</dt>
                  <dd>{money(p.snapshot.net_received_cents, p.snapshot.base_currency)}</dd>
                  <dt>Expenses</dt>
                  <dd>{money(p.snapshot.expenses_cents, p.snapshot.base_currency)}</dd>
                </Figures>
              )}
              <Actions>
                {p.status === "open" && (
                  <Button
                    variant="secondary"
                    onClick={() => setStatus(p.code, "pending_close", p.version)}
                  >
                    Begin close
                  </Button>
                )}
                {p.status === "pending_close" && (
                  <Button onClick={() => setStatus(p.code, "closed", p.version)}>Close month</Button>
                )}
                {p.status !== "open" && (
                  <Button variant="secondary" onClick={() => setStatus(p.code, "open", p.version)}>
                    {p.status === "closed" ? "Reopen (logged)" : "Reopen"}
                  </Button>
                )}
              </Actions>
            </Card>
          ))}
        </Rows>
      )}
    </Page>
  );
}
