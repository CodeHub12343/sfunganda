"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/admin-mobile";
import { Items, Muted, Page, Row, Title } from "@/components/partner/kit";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

type Home = {
  id: string;
  name: string;
  country: string;
  project_title: string;
  children_supported: number | null;
  status: "active" | "closed";
  overdue: string[];
  to_review: number;
  open_requests: number;
  urgent: boolean;
  to_approve: number;
};

const Name = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 15px;
  font-weight: 600;
  color: var(--am-brand-600);
`;

/** Homes that need someone come first. */
const weight = (h: Home) =>
  h.status === "closed" ? -1 : (h.urgent ? 1000 : 0) + h.overdue.length * 10 + h.to_review + h.open_requests + h.to_approve;

export default function Partners() {
  const [items, setItems] = useState<Home[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: Home[] }>("/admin/partners")).items);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Page>
      <div>
        <Title>Partner homes</Title>
        <Muted>Approved orphanages with their own dashboard.</Muted>
      </div>
      {error ? (
        <EmptyState title="Could not load partner homes" description={error} action={<Button onClick={load}>Try again</Button>} />
      ) : !items ? (
        <Skeleton height={220} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No partner homes yet"
          description="Open an approved application and choose “Set up dashboard”."
          action={<Name href="/admin/applications">Go to applications</Name>}
        />
      ) : (
        <Card padding="md">
          <Items>
            {[...items]
              .sort((a, b) => weight(b) - weight(a))
              .map((h) => (
                <li key={h.id}>
                  <div>
                    <Name href={`/admin/partners/${h.id}`}>{h.name}</Name>
                    <small>
                      {[h.country, h.project_title, h.children_supported != null && `${h.children_supported} children`]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <Row>
                    {h.status === "closed" && <Badge>Closed</Badge>}
                    {h.urgent && <Badge tone="danger">Urgent request</Badge>}
                    {h.overdue.length > 0 && <Badge tone="warning">{h.overdue.length} late</Badge>}
                    {h.to_review > 0 && <Badge tone="info">{h.to_review} to review</Badge>}
                    {h.open_requests > 0 && !h.urgent && <Badge tone="info">{h.open_requests} open</Badge>}
                    {h.to_approve > 0 && <Badge tone="info">{h.to_approve} to check</Badge>}
                    {h.status === "active" && weight(h) === 0 && <Badge tone="success">Up to date</Badge>}
                  </Row>
                </li>
              ))}
          </Items>
        </Card>
      )}
    </Page>
  );
}
