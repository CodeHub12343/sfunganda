"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styled from "styled-components";
import {
  Badge,
  Banner,
  Card,
  EmptyState,
  FilterChip,
  SearchField,
  amMedia,
} from "@/components/admin-mobile";
import { api } from "@/lib/api";
import { RESULT_LABEL } from "./labels";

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

const Chips = styled.div`
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 2px;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const Row = styled(Link)`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  min-height: 64px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--am-border);
  color: var(--am-ink);
  text-decoration: none;
  &:last-child {
    border-bottom: 0;
  }
  &:hover {
    background: var(--am-bg-soft);
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-600);
    outline-offset: -2px;
  }
  ${amMedia.md} {
    grid-template-columns: minmax(0, 1fr) 150px 170px 130px;
  }
`;

const Who = styled.div`
  min-width: 0;
  strong,
  span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  strong {
    font-size: 14px;
  }
  span {
    font-size: 12px;
    color: var(--am-ink-muted);
  }
`;

const Cell = styled.span`
  display: none;
  font-size: 13px;
  color: var(--am-ink-muted);
  ${amMedia.md} {
    display: block;
  }
`;

type Item = {
  id: string;
  inquiry_id: string;
  person_name: string;
  organisation_name: string;
  application_reference: string;
  document_type: string;
  result: string;
  attempt: number;
  submitted_at: string | null;
  updated_at: string;
};
type List = { ready: boolean; counts: Record<string, number>; items: Item[] };

export default function AdminVerifications() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState("processing");
  const [data, setData] = useState<List | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (result) params.set("result", result);
    if (query.trim()) params.set("q", query.trim());
    const t = setTimeout(
      () => {
        api<List>(`/admin/verifications?${params}`)
          .then((res) => {
            if (cancelled) return;
            setData(res);
            setError(null);
          })
          .catch((e: unknown) => {
            if (!cancelled) setError(e instanceof Error ? e.message : "Please try again.");
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      },
      query ? 250 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [result, query]);

  const total = Object.values(data?.counts ?? {}).reduce((a, b) => a + b, 0);
  const items = data?.items ?? [];

  return (
    <Page>
      <Title>Identity checks</Title>
      <Lede>
        Compare each representative&rsquo;s ID with their selfies and decide. An application cannot
        be submitted until its representative is approved here.
      </Lede>

      {data && !data.ready && (
        <Banner tone="warning" title="Identity checks are switched off">
          The server has no encryption key or file storage for ID photos, so applicants cannot
          start a check. Set IDENTITY_ENCRYPTION_KEY on the server to switch them on.
        </Banner>
      )}

      <SearchField
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onClear={() => setQuery("")}
        placeholder="Search by person, organisation or reference"
      />
      <Chips>
        {Object.entries(RESULT_LABEL).map(([key, { label }]) => (
          <FilterChip
            key={key}
            active={result === key}
            count={data?.counts[key] ?? 0}
            onClick={() => setResult(key)}
          >
            {label}
          </FilterChip>
        ))}
        <FilterChip active={result === ""} count={total} onClick={() => setResult("")}>
          All
        </FilterChip>
      </Chips>

      <Card padding="none">
        {loading && !data ? (
          <EmptyState title="Loading identity checks…" />
        ) : error ? (
          <EmptyState title="Could not load identity checks" description={error} />
        ) : items.length === 0 ? (
          <EmptyState
            title={result === "processing" && !query ? "Nothing to review" : "No identity checks found"}
            description={
              result === "processing" && !query
                ? "New checks appear here when a representative sends their photos."
                : "Try another filter or search."
            }
          />
        ) : (
          items.map((v) => {
            const r = RESULT_LABEL[v.result];
            return (
              <Row key={v.id} href={`/admin/verifications/${v.id}`}>
                <Who>
                  <strong>{v.person_name}</strong>
                  <span>
                    {[v.organisation_name, v.application_reference].filter(Boolean).join(" · ")}
                  </span>
                </Who>
                <Cell>{v.document_type}</Cell>
                <Cell>
                  {new Date(v.submitted_at ?? v.updated_at).toLocaleString([], {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </Cell>
                <Badge tone={r?.tone}>{r?.label ?? v.result}</Badge>
              </Row>
            );
          })
        )}
      </Card>
    </Page>
  );
}
