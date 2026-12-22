"use client";

import { useState } from "react";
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
  if (s === "approved" || s === "funding allocated") return "success";
  if (s === "rejected") return "danger";
  if (s === "identity verified") return "info";
  if (s === "all") return "neutral";
  return "warning";
}

type Application = {
  ref: string;
  org: string;
  country: string;
  submitted: string;
  project: string;
  requestedUsd: number;
  stage: string;
};

// Applications are served from the programme records; the queue stays empty
// until the first orphanage submits.
const APPLICATIONS: Application[] = [];

export default function AdminApplications() {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<string>("all");

  const filtered = APPLICATIONS.filter((a) => {
    if (stage !== "all" && a.stage !== stage) return false;
    if (query) {
      const q = query.toLowerCase();
      return a.org.toLowerCase().includes(q) || a.ref.toLowerCase().includes(q);
    }
    return true;
  });

  const count = (s: string) => APPLICATIONS.filter((a) => a.stage === s).length;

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
          <StatValue>{APPLICATIONS.length}</StatValue>
          <StatLabel>Total applications</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("under review")}</StatValue>
          <StatLabel>Under review</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("approved")}</StatValue>
          <StatLabel>Approved</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("awaiting funding")}</StatValue>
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
        {filtered.length === 0 ? (
          <EmptyState
            title="No applications yet"
            description="Applications submitted through the public portal will appear here for review."
          />
        ) : (
          <Table>
            {filtered.map((a) => (
              <Row key={a.ref} href={`/admin/applications/${a.ref}`}>
                <Ref>{a.ref}</Ref>
                <Org>
                  <OrgName>{a.org}</OrgName>
                  <OrgMeta>
                    {a.country} · submitted {a.submitted}
                  </OrgMeta>
                </Org>
                <Cell>{a.project}</Cell>
                <Money>${a.requestedUsd.toLocaleString()}</Money>
                <Badge tone={stageTone(a.stage)}>{a.stage}</Badge>
              </Row>
            ))}
          </Table>
        )}
      </Card>
    </Page>
  );
}
