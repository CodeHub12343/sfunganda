"use client";

import { useState } from "react";
import styled from "styled-components";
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

const Notice = styled.div<{ $tone: "warn" | "ok" }>`
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  border-radius: 12px;
  background: ${({ $tone }) => ($tone === "warn" ? "#FFFBEB" : "#F0FDF4")};
  border: 1px solid ${({ $tone }) => ($tone === "warn" ? "#FDE68A" : "#BBF7D0")};

  svg {
    flex-shrink: 0;
    margin-top: 1px;
    color: ${({ $tone }) => ($tone === "warn" ? "#B45309" : "#15803D")};
  }
  div {
    min-width: 0;
  }
  strong {
    display: block;
    font-size: 14px;
    font-weight: 700;
    color: var(--am-ink);
    margin-bottom: 3px;
  }
  p {
    margin: 0;
    font-size: 13px;
    line-height: 1.55;
    color: var(--am-ink-muted);
  }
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

const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
  border-bottom: 1px solid var(--am-border);
  ${amMedia.md} {
    grid-template-columns: 1fr 200px 140px 140px;
  }
`;

const Who = styled.div`
  min-width: 0;
`;

const WhoName = styled.div`
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const WhoMeta = styled.div`
  font-size: 12px;
  color: var(--am-ink-muted);
`;

const Mono = styled.span`
  font-size: 12px;
  color: var(--am-ink-muted);
  font-variant-numeric: tabular-nums;
  word-break: break-all;
  display: none;
  ${amMedia.md} {
    display: block;
  }
`;

const Cell = styled.span`
  font-size: 13px;
  color: var(--am-ink-muted);
  display: none;
  ${amMedia.md} {
    display: block;
  }
`;

const RESULTS = [
  "all",
  "pending",
  "processing",
  "verified",
  "failed",
  "expired",
] as const;

function resultTone(s: string): "warning" | "info" | "success" | "neutral" | "danger" {
  if (s === "verified") return "success";
  if (s === "failed" || s === "expired") return "danger";
  if (s === "processing") return "info";
  if (s === "all") return "neutral";
  return "warning";
}

type Verification = {
  inquiryId: string;
  person: string;
  org: string;
  startedAt: string;
  updatedAt: string;
  result: string;
};

// Verification records mirror Persona inquiries one-for-one. Nothing is listed
// here that Persona has not reported, and a record's result is only ever what
// Persona returned.
const VERIFICATIONS: Verification[] = [];

// Whether a Persona template and API credentials are configured for this
// environment. Until they are, no inquiry can be created.
const PERSONA_CONFIGURED = false;

export default function AdminVerifications() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<string>("all");

  const filtered = VERIFICATIONS.filter((v) => {
    if (result !== "all" && v.result !== result) return false;
    if (query) {
      const q = query.toLowerCase();
      return (
        v.person.toLowerCase().includes(q) ||
        v.org.toLowerCase().includes(q) ||
        v.inquiryId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const count = (s: string) => VERIFICATIONS.filter((v) => v.result === s).length;

  return (
    <Page>
      <Title>Identity verifications</Title>
      <Lede>
        Persona inquiry records for authorised orphanage representatives. A representative
        is only ever marked verified on a successful result returned by Persona — this
        screen cannot set that state.
      </Lede>

      {PERSONA_CONFIGURED ? (
        <Notice $tone="ok">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <div>
            <strong>Persona is connected</strong>
            <p>Verification inquiries can be created and results are being received.</p>
          </div>
        </Notice>
      ) : (
        <Notice $tone="warn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </svg>
          <div>
            <strong>Persona is not configured for this environment</strong>
            <p>
              A Persona template ID and API key are required before identity verification
              can run. Until they are set, applicants can save drafts but cannot submit an
              application for review, and no inquiry records will appear below.
            </p>
          </div>
        </Notice>
      )}

      <Stats>
        <StatCard>
          <StatValue>{VERIFICATIONS.length}</StatValue>
          <StatLabel>Total inquiries</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("verified")}</StatValue>
          <StatLabel>Verified</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("processing") + count("pending")}</StatValue>
          <StatLabel>In progress</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{count("failed") + count("expired")}</StatValue>
          <StatLabel>Needs retry</StatLabel>
        </StatCard>
      </Stats>

      <Toolbar>
        <SearchField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
          placeholder="Search by person, organisation or inquiry ID..."
        />
        <Chips>
          {RESULTS.map((r) => (
            <FilterChip key={r} active={result === r} onClick={() => setResult(r)}>
              {r === "all" ? "All" : r}
            </FilterChip>
          ))}
        </Chips>
      </Toolbar>

      <Card padding="none">
        {filtered.length === 0 ? (
          <EmptyState
            title="No verification records"
            description="Persona inquiry records will appear here once representatives begin verification."
          />
        ) : (
          <Table>
            {filtered.map((v) => (
              <Row key={v.inquiryId}>
                <Who>
                  <WhoName>{v.person}</WhoName>
                  <WhoMeta>{v.org}</WhoMeta>
                </Who>
                <Mono>{v.inquiryId}</Mono>
                <Cell>{v.updatedAt}</Cell>
                <Badge tone={resultTone(v.result)}>{v.result}</Badge>
              </Row>
            ))}
          </Table>
        )}
      </Card>
    </Page>
  );
}
