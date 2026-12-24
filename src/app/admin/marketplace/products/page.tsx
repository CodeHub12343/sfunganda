"use client";

import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import styled from "styled-components";
import { Badge, Banner, Button, Card, EmptyState, FilterChip, SearchField, Skeleton } from "@/components/admin-mobile";
import {
  Chips, LinkButton, PRODUCT_LABEL, STOCK_LABEL, Thumb, photoUrl, useShop,
  type Overview, type Product, type ProductStatus,
} from "@/components/marketplace/admin";
import { Muted, Page, Row, Title, money } from "@/components/partner/kit";

export const dynamic = "force-dynamic";

type List = { products: Product[]; total: number; page: number; pages: number; counts: Partial<Record<ProductStatus, number>> };

const Line = styled(NextLink)`
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 76px;
  padding: 10px 0;
  border-top: 1px solid var(--am-border);
  color: var(--am-ink);
  text-decoration: none;
  &:first-child {
    border-top: 0;
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
  }
  > div {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 4px;
  }
  strong {
    font-size: 15px;
    overflow-wrap: anywhere;
  }
  small {
    font-size: 13px;
    color: var(--am-ink-muted);
  }
  > b {
    font-size: 15px;
    font-variant-numeric: tabular-nums;
  }
`;

function Products() {
  const asked = useSearchParams().get("status");
  const [status, setStatus] = useState<ProductStatus | null>(asked && asked in PRODUCT_LABEL ? (asked as ProductStatus) : null);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [text]);

  const query = new URLSearchParams({ q, page: String(page), ...(status ? { status } : {}) });
  const { data, error, reload } = useShop<List>(`/products?${query}`);
  const rights = useShop<Overview>("").data;
  const choose = (s: ProductStatus | null) => {
    setStatus(s);
    setPage(1);
  };
  const nothing = data && data.total === 0 && !q && !status && !data.counts.archived;
  const add = rights?.can_manage && <LinkButton href="/admin/marketplace/products/new">Add product</LinkButton>;

  return (
    <Page>
      <Row style={{ justifyContent: "space-between" }}>
        <Title>Products</Title>
        {data && !nothing && add}
      </Row>
      {error && (
        <Banner tone="danger" title="Products could not be loaded" action={<Button size="sm" onClick={reload}>Try again</Button>}>
          {error}
        </Banner>
      )}
      {!data && !error && <Skeleton height={260} />}
      {nothing && (
        <Card>
          <EmptyState title="No products yet" description="Add your first product. Nothing appears in the shop until it is approved." action={add} />
        </Card>
      )}
      {data && !nothing && (
        <>
          <SearchField value={text} onChange={(e) => setText(e.target.value)} onClear={() => setText("")} placeholder="Search by name or SKU" />
          <Chips>
            <FilterChip active={status === null} onClick={() => choose(null)}>All</FilterChip>
            {(Object.keys(PRODUCT_LABEL) as ProductStatus[]).map((s) => (
              <FilterChip key={s} active={status === s} onClick={() => choose(s)}>
                {PRODUCT_LABEL[s].label} {data.counts[s] ?? 0}
              </FilterChip>
            ))}
          </Chips>
          <Card>
            {data.products.length === 0 && <Muted>No products match.</Muted>}
            {data.products.map((p) => (
              <Line key={p.id} href={`/admin/marketplace/products/${p.id}`}>
                <Thumb>{p.images[0] ? <img src={photoUrl(p.id, p.images[0].id)} alt="" loading="lazy" /> : <span aria-hidden>📦</span>}</Thumb>
                <div>
                  <strong>{p.name}</strong>
                  <small>{p.sku}{p.category_name ? ` · ${p.category_name}` : ""}</small>
                  <Row>
                    <Badge tone={PRODUCT_LABEL[p.status].tone}>{PRODUCT_LABEL[p.status].label}</Badge>
                    {p.status === "approved" && p.stock_status !== "in_stock" && (
                      <Badge tone={STOCK_LABEL[p.stock_status].tone}>{STOCK_LABEL[p.stock_status].label}</Badge>
                    )}
                    {p.hidden_because.length > 0 && <Badge tone="warning">Hidden</Badge>}
                  </Row>
                </div>
                <b>{p.price_cents ? money(p.on_sale ? p.sale_price_cents! : p.price_cents, p.currency) : "No price"}</b>
              </Line>
            ))}
          </Card>
          {data.pages > 1 && (
            <Row style={{ justifyContent: "center" }}>
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Muted>Page {data.page} of {data.pages}</Muted>
              <Button variant="secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button>
            </Row>
          )}
        </>
      )}
    </Page>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<Skeleton height={260} />}>
      <Products />
    </Suspense>
  );
}
