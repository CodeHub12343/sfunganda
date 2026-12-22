"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";
import NextLink from "next/link";
import {
  Badge,
  Card,
  EmptyState,
  FilterChip,
  SearchField,
  amMedia,
} from "@/components/admin-mobile";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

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

const Lede = styled.p`
  margin: -8px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--am-ink-muted);
  max-width: 68ch;
`;

const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  ${amMedia.md} {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const StatCard = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const StatValue = styled.div`
  font-size: 24px;
  font-weight: 700;
  color: var(--am-ink);
  font-variant-numeric: tabular-nums;
`;

const StatLabel = styled.div`
  font-size: 12px;
  color: var(--am-ink-muted);
`;

const Toolbar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Chips = styled.div`
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const Table = styled.div`
  display: flex;
  flex-direction: column;
`;

const Row = styled(NextLink)`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
  border-bottom: 1px solid var(--am-border);
  text-decoration: none;
  color: inherit;
  &:hover {
    background: var(--am-bg-soft);
  }
  ${amMedia.md} {
    grid-template-columns: 110px 1fr 140px 110px 150px;
  }
`;

const Ref = styled.span`
  font-size: 13px;
  font-weight: 600;
  color: var(--am-brand-600);
  font-variant-numeric: tabular-nums;
  display: none;
  ${amMedia.md} {
    display: block;
  }
`;

const Org = styled.div`
  min-width: 0;
`;

const OrgName = styled.div`
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const OrgMeta = styled.div`
  font-size: 12px;
  color: var(--am-ink-muted);
`;

const Cell = styled.span`
  font-size: 13px;
  color: var(--am-ink-muted);
  display: none;
  ${amMedia.md} {
    display: block;
  }
`;

const Money = styled.span`
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  font-variant-numeric: tabular-nums;
  display: none;
  ${amMedia.md} {
    display: block;
  }
`;

// Review stages, mapped to the public application statuses.
const STAGES = [
  "all",
  "submitted",
  "identity pending",
  "org pending",
  "under review",
  "info required",
  "approved",
  "awaiting funding",
  "rejected",
] as const;

function stageTone(s: string): "warning" | "info" | "success" | "neutral" | "danger" {
  if (s === "approved" || s === "funding_allocated" || s === "development_active")
    return "success";
  if (s === "rejected" || s === "withdrawn") return "danger";
  if (s === "identity_verified") return "info";
  return "warning";
}

type Application = {
  id: string;
  reference: string;
  status: string;
  organisation_name: string;
  country: string;
  project_title: string;
  project_category: string;
  requested_cents: number | null;
  identity_verified: boolean;
  org_verified: boolean;
  submitted_at: string | null;
  version: number;
};

/** Maps a filter chip to the status the API understands. */
const STAGE_PARAM: Record<string, string | undefined> = {
  all: undefined,
  submitted: "submitted",
  "identity pending": "identity_verification_pending",
  "org pending": "org_verification_pending",
  "under review": "under_review",
  "info required": "additional_info_required",
  approved: "approved",
  "awaiting funding": "awaiting_funding",
  rejected: "rejected",
};

export default function AdminApplications() {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<string>("all");
  const [items, setItems] = useState<Application[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Searching and filtering run server-side so a reviewer's browser never
  // holds applications outside the view they asked for.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    const status = STAGE_PARAM[stage];
    if (status) params.set("status", status);
    if (query.trim()) params.set("q", query.trim());
    const qs = params.toString();

    const t = setTimeout(() => {
      api<{ items: Application[]; total: number }>(
        `/admin/applications${qs ? `?${qs}` : ""}`
      )
        .then((res) => {
          if (cancelled) return;
          setItems(res.items);
          setTotal(res.total);
          setError(null);
        })
        .catch((e: unknown) => {
          if (cancelled) return;
          setItems([]);
          setError(e instanceof Error ? e.message : "could not load applications");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, query ? 250 : 0);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [stage, query]);

  const count = (s: string) => items.filter((a) => a.status === s).length;

  return (
    <Page>
      <Title>Applications</Title>
      <Lede>
        Self-sustainability programme applications. An application can only move to
        approval once identity verification and organisation verification have both
        returned a successful result.
      </Lede>

      <Stats>
        <StatCard>
          <StatValue>{total}</StatValue>
          <StatLabel>Matching applications</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("under_review")}</StatValue>
          <StatLabel>Under review</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("approved")}</StatValue>
          <StatLabel>Approved</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("awaiting_funding")}</StatValue>
          <StatLabel>Awaiting funding</StatLabel>
        </StatCard>
      </Stats>

      <Toolbar>
        <SearchField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
          placeholder="Search by organisation or reference..."
        />
        <Chips>
          {STAGES.map((s) => (
            <FilterChip key={s} active={stage === s} onClick={() => setStage(s)}>
              {s === "all" ? "All" : s}
            </FilterChip>
          ))}
        </Chips>
      </Toolbar>

      <Card padding="none">
        {loading ? (
          <EmptyState title="Loading applications…" description="" />
        ) : error ? (
          <EmptyState title="Could not load applications" description={error} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No applications yet"
            description="Applications submitted through the public portal will appear here for review."
          />
        ) : (
          <Table>
            {items.map((a) => (
              <Row key={a.id} href={`/admin/applications/${a.id}`}>
                <Ref>{a.reference}</Ref>
                <Org>
                  <OrgName>{a.organisation_name}</OrgName>
                  <OrgMeta>
                    {a.country}
                    {a.submitted_at
                      ? ` · submitted ${new Date(a.submitted_at).toLocaleDateString()}`
                      : ""}
                  </OrgMeta>
                </Org>
                <Cell>{a.project_title}</Cell>
                <Money>
                  {a.requested_cents != null
                    ? `$${(a.requested_cents / 100).toLocaleString()}`
                    : "—"}
                </Money>
                <Badge tone={stageTone(a.status)}>{a.status.replace(/_/g, " ")}</Badge>
              </Row>
            ))}
          </Table>
        )}
      </Card>
    </Page>
  );
}
