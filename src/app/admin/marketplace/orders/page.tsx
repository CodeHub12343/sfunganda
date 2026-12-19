"use client";

import { useState } from "react";
import styled from "styled-components";
import NextLink from "next/link";
import {
  Badge,
  Button,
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
  &::-webkit-scrollbar { display: none; }
`;

const Table = styled.div`
  display: flex;
  flex-direction: column;
`;

const Row = styled(NextLink)`
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
  border-bottom: 1px solid var(--am-border);
  text-decoration: none;
  color: inherit;
  &:hover { background: var(--am-bg-soft); }
  ${amMedia.md} {
    grid-template-columns: 100px 1fr 100px 120px 100px;
  }
`;

const OrderId = styled.span`
  font-size: 14px;
  font-weight: 600;
  color: var(--am-brand-600);
  font-variant-numeric: tabular-nums;
`;

const Customer = styled.div`
  min-width: 0;
`;

const CustName = styled.div`
  font-size: 14px;
  font-weight: 500;
  color: var(--am-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CustDate = styled.div`
  font-size: 12px;
  color: var(--am-ink-muted);
`;

const Amount = styled.span`
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  font-variant-numeric: tabular-nums;
`;

const Items = styled.span`
  font-size: 13px;
  color: var(--am-ink-muted);
  display: none;
  ${amMedia.md} { display: block; }
`;

const STATUSES = [
  "all", "pending", "paid", "processing", "shipped", "delivered", "cancelled", "refund"
] as const;

function statusTone(s: string): "warning" | "info" | "success" | "neutral" | "danger" {
  if (s === "pending") return "warning";
  if (s === "paid" || s === "processing") return "info";
  if (s === "shipped") return "info";
  if (s === "delivered") return "success";
  if (s === "cancelled" || s === "refund") return "danger";
  return "neutral";
}

const ORDERS: { id: string; customer: string; email: string; date: string; items: number; amount: number; status: string }[] = [];

export default function AdminOrders() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string>("all");

  const filtered = ORDERS.filter((o) => {
    if (status !== "all" && o.status !== status) return false;
    if (query) {
      const q = query.toLowerCase();
      return o.id.toLowerCase().includes(q) || o.customer.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <Page>
      <Title>Orders</Title>

      <Toolbar>
        <SearchField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
          placeholder="Search orders or customers..."
        />
        <Chips>
          {STATUSES.map((s) => (
            <FilterChip key={s} active={status === s} onClick={() => setStatus(s)}>
              {s === "all" ? "All" : s}
            </FilterChip>
          ))}
        </Chips>
      </Toolbar>

      <Card padding="none">
        {filtered.length === 0 ? (
          <EmptyState
            title="No orders found"
            description="Orders will appear here when customers make purchases."
          />
        ) : (
          <Table>
            {filtered.map((o) => (
              <Row key={o.id} href={`/admin/marketplace/orders/${o.id}`}>
                <OrderId>{o.id}</OrderId>
                <Customer>
                  <CustName>{o.customer}</CustName>
                  <CustDate>{o.date}</CustDate>
                </Customer>
                <Items>{o.items} {o.items === 1 ? "item" : "items"}</Items>
                <Amount>${o.amount.toFixed(2)}</Amount>
                <Badge tone={statusTone(o.status)}>{o.status}</Badge>
              </Row>
            ))}
          </Table>
        )}
      </Card>
    </Page>
  );
}
