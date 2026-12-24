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

const TopRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  > :first-child {
    flex: 1 1 260px;
  }
  > a {
    display: inline-flex;
  }
`;

const Chips = styled.div`
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
`;

const Table = styled.div`
  display: flex;
  flex-direction: column;
`;

const Row = styled(NextLink)`
  display: grid;
  grid-template-columns: 48px 1fr auto auto auto;
  gap: 12px;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid var(--am-border);
  text-decoration: none;
  color: inherit;
  transition: background 0.1s;
  &:hover {
    background: var(--am-bg-soft);
  }
  ${amMedia.md} {
    grid-template-columns: 48px 1fr 120px 100px 100px 80px;
  }
`;

const Thumb = styled.div`
  width: 48px;
  height: 48px;
  border-radius: 10px;
  background: var(--am-bg-soft);
  border: 1px solid var(--am-border);
  display: grid;
  place-items: center;
  overflow: hidden;
  color: var(--am-ink-subtle);
`;

const NameCell = styled.div`
  min-width: 0;
`;

const ProductName = styled.div`
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ProductSku = styled.div`
  font-size: 12px;
  color: var(--am-ink-muted);
  margin-top: 2px;
`;

const PriceCell = styled.span`
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  font-variant-numeric: tabular-nums;
  display: none;
  ${amMedia.md} { display: block; }
`;

const StockCell = styled.span<{ $low?: boolean; $out?: boolean }>`
  font-size: 13px;
  font-weight: 500;
  color: ${({ $out, $low }) => ($out ? "var(--am-danger-600, #DC2626)" : $low ? "var(--am-warning-600, #D97706)" : "var(--am-success-600, #16A34A)")};
  display: none;
  ${amMedia.md} { display: block; }
`;

const MobilePrice = styled.span`
  font-size: 14px;
  font-weight: 700;
  color: var(--am-ink);
  font-variant-numeric: tabular-nums;
  ${amMedia.md} { display: none; }
`;

const STATUSES = ["all", "active", "draft", "archived"] as const;

const PRODUCTS: { id: string; name: string; sku: string; price: number; stock: number; status: string; category: string }[] = [];

function statusTone(s: string): "success" | "warning" | "neutral" {
  if (s === "active") return "success";
  if (s === "draft") return "warning";
  return "neutral";
}

export default function AdminProducts() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string>("all");

  const filtered = PRODUCTS.filter((p) => {
    if (status !== "all" && p.status !== status) return false;
    if (query) {
      const q = query.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <Page>
      <Title>Products</Title>

      <Toolbar>
        <TopRow>
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery("")}
            placeholder="Search products..."
          />
          <NextLink href="/admin/marketplace/products/new" style={{ textDecoration: "none" }}>
            <Button>+ Add Product</Button>
          </NextLink>
        </TopRow>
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
            title="No products found"
            description="Try a different search or add your first product."
            action={
              <NextLink href="/admin/marketplace/products/new" style={{ textDecoration: "none" }}>
                <Button>+ Add Product</Button>
              </NextLink>
            }
          />
        ) : (
          <Table>
            {filtered.map((p) => (
              <Row key={p.id} href={`/admin/marketplace/products/${p.id}`}>
                <Thumb>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1"><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a4 4 0 00-8 0v2" /></svg>
                </Thumb>
                <NameCell>
                  <ProductName>{p.name}</ProductName>
                  <ProductSku>{p.sku} · {p.category}</ProductSku>
                </NameCell>
                <PriceCell>${p.price.toFixed(2)}</PriceCell>
                <StockCell $low={p.stock > 0 && p.stock <= 5} $out={p.stock === 0}>
                  {p.stock === 0 ? "Out of stock" : p.stock <= 5 ? `${p.stock} left` : `${p.stock} in stock`}
                </StockCell>
                <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                <MobilePrice>${p.price.toFixed(2)}</MobilePrice>
              </Row>
            ))}
          </Table>
        )}
      </Card>
    </Page>
  );
}
