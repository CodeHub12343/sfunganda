"use client";

import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { Button } from "@/components/ui/Button";
import { ApiClientError, api } from "@/lib/api";
import { media } from "@/styles/theme";
import { useCart } from "./CartContext";
import { ProductCard } from "./ProductCard";
import type { ShopCategory, ShopList } from "./shop";

// Search, categories, sorting and results. The choices live in the address,
// so a search can be shared and the back button works.

const SORTS = {
  featured: "Featured first",
  newest: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  name: "Name A to Z",
};

const Search = styled.form`
  display: flex;
  gap: 10px;
  input {
    flex: 1;
    min-width: 0;
    min-height: 52px;
    padding: 0 22px;
    border-radius: ${({ theme }) => theme.radius.pill};
    border: 1px solid ${({ theme }) => theme.colors.border};
    background: #fff;
    box-shadow: ${({ theme }) => theme.shadow.soft};
    color: ${({ theme }) => theme.colors.ink};
    font: inherit;
    font-size: 1rem;
    &:focus-visible {
      outline: 2px solid ${({ theme }) => theme.colors.trustBlue};
      outline-offset: 2px;
    }
  }
`;
const Cats = styled.nav`
  display: flex;
  gap: 10px;
  margin: 18px calc(50% - 50vw) 0;
  padding: 4px max(20px, calc(50vw - 50%)) 8px;
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
`;
const Cat = styled(NextLink)`
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 18px;
  border-radius: ${({ theme }) => theme.radius.pill};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  color: ${({ theme }) => theme.colors.ink};
  font-size: 0.95rem;
  font-weight: 600;
  text-decoration: none;
  transition: background 0.2s, color 0.2s;
  &[aria-current="page"] {
    background: ${({ theme }) => theme.colors.trustBlue};
    border-color: ${({ theme }) => theme.colors.trustBlue};
    color: #fff;
  }
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 2px;
  }
`;
const Bar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 18px;
  margin: 18px 0 20px;
  color: ${({ theme }) => theme.colors.inkSoft};
  font-size: 0.95rem;
  p {
    flex: 1 1 140px;
    margin: 0;
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
  }
  input {
    width: 20px;
    height: 20px;
    accent-color: ${({ theme }) => theme.colors.trustBlue};
  }
  select {
    min-height: 44px;
    padding: 0 14px;
    border-radius: 14px;
    border: 1px solid ${({ theme }) => theme.colors.border};
    background: #fff;
    color: ${({ theme }) => theme.colors.ink};
    font: inherit;
    font-size: 1rem;
  }
`;
const Grid = styled.div<{ $busy: boolean }>`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  opacity: ${({ $busy }) => ($busy ? 0.55 : 1)};
  transition: opacity 0.2s;
  ${media.md} {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
  }
  ${media.lg} {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
`;
const Blank = styled.div`
  aspect-ratio: 3 / 4;
  border-radius: ${({ theme }) => theme.radius.card};
  background: ${({ theme }) => theme.colors.bgSoft};
`;
const Notice = styled.div`
  padding: 3rem 1.5rem;
  text-align: center;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.colors.bgSoft};
  color: ${({ theme }) => theme.colors.inkSoft};
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.4rem;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  p {
    max-width: 44ch;
    margin: 0 auto 1.25rem;
    line-height: 1.6;
  }
`;
const Pages = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin-top: 28px;
`;

type Answer = { key: string; list: ShopList | null; problem: "missing" | "failed" | null };

function Browser({ category }: { category?: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const { count } = useCart();
  const top = useRef<HTMLDivElement>(null);
  const [categories, setCategories] = useState<ShopCategory[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [turn, setTurn] = useState(0);
  const typed = params.get("q") ?? "";
  const [text, setText] = useState(typed);
  useEffect(() => setText(typed), [typed]);

  const asked = params.get("sort") ?? "";
  const sort = asked in SORTS ? asked : "featured";
  const available = params.get("available") === "1";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const key = new URLSearchParams({
    sort,
    page: String(page),
    ...(typed ? { q: typed.slice(0, 100) } : {}),
    ...(category ? { category } : {}),
    ...(available ? { available: "1" } : {}),
  }).toString();

  useEffect(() => {
    api<ShopCategory[]>("/public/marketplace/categories").then(setCategories).catch(() => undefined);
  }, []);
  useEffect(() => {
    let current = true;
    api<ShopList>(`/public/marketplace/products?${key}`)
      .then((list) => current && setAnswer({ key, list, problem: null }))
      .catch((e: unknown) => {
        const missing = e instanceof ApiClientError && e.code === "not_found";
        if (current) setAnswer({ key, list: null, problem: missing ? "missing" : "failed" });
      });
    return () => {
      current = false;
    };
  }, [key, turn]);

  function choose(change: Record<string, string>) {
    const next = new URLSearchParams(params);
    if (!("page" in change)) next.delete("page");
    for (const [k, v] of Object.entries(change)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    router.push(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
    if ("page" in change) top.current?.scrollIntoView();
  }

  const list = answer?.list;
  const filtered = Boolean(typed || available || page > 1);
  return (
    <div ref={top} id="products" style={{ scrollMarginTop: 110 }}>
      <Search role="search" onSubmit={(e) => { e.preventDefault(); choose({ q: text.trim() }); }}>
        <input type="search" aria-label="Search products" placeholder="Search products" maxLength={100} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="secondary">Search</Button>
      </Search>
      {count > 0 && (
        <div style={{ marginTop: 14 }}>
          <Cat href="/marketplace/cart"><span aria-hidden>🛒</span> Your cart ({count})</Cat>
        </div>
      )}
      {categories.length > 0 && (
        <Cats aria-label="Categories">
          <Cat href="/marketplace/category/all" scroll={false} aria-current={category ? undefined : "page"}>All</Cat>
          {categories.map((c) => (
            <Cat key={c.slug} href={`/marketplace/category/${c.slug}`} scroll={false} aria-current={c.slug === category ? "page" : undefined}>
              {c.icon && <span aria-hidden>{c.icon}</span>}
              {c.name}
            </Cat>
          ))}
        </Cats>
      )}
      {list && (list.total > 0 || filtered) && (
        <Bar>
          <p role="status">{list.total === 1 ? "1 product" : `${list.total} products`}</p>
          <label>
            <input type="checkbox" checked={available} onChange={(e) => choose({ available: e.target.checked ? "1" : "" })} />
            In stock only
          </label>
          <select aria-label="Sort products" value={sort} onChange={(e) => choose({ sort: e.target.value === "featured" ? "" : e.target.value })}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Bar>
      )}
      <div style={{ marginTop: list?.total || filtered ? 0 : 20 }}>
        {!answer && <Grid $busy={false} aria-hidden>{[0, 1, 2, 3].map((i) => <Blank key={i} />)}</Grid>}
        {answer?.problem === "failed" && (
          <Notice role="alert">
            <h2>The shop could not be loaded</h2>
            <p>Please check your connection and try again.</p>
            <Button type="button" variant="secondary" onClick={() => setTurn((t) => t + 1)}>Try again</Button>
          </Notice>
        )}
        {answer?.problem === "missing" && (
          <Notice>
            <h2>This category is not open yet</h2>
            <p>Have a look at the rest of the shop.</p>
            <Button href="/marketplace/category/all" variant="secondary">See all products</Button>
          </Notice>
        )}
        {list && list.products.length === 0 && (
          <Notice>
            <h2>{filtered ? "Nothing matches" : "No products here yet"}</h2>
            <p>{filtered ? "Try another word or clear your choices." : "New products appear here as soon as they are ready."}</p>
            {filtered && <Button type="button" variant="secondary" onClick={() => router.push(path, { scroll: false })}>Clear</Button>}
          </Notice>
        )}
        {list && list.products.length > 0 && (
          <Grid $busy={answer.key !== key}>
            {list.products.map((p) => <ProductCard key={p.id} product={p} />)}
          </Grid>
        )}
        {list && list.pages > 1 && (
          <Pages>
            {page > 1 && <Button type="button" variant="secondary" onClick={() => choose({ page: String(page - 1) })}>Previous</Button>}
            <span>Page {list.page} of {list.pages}</span>
            {page < list.pages && <Button type="button" variant="secondary" onClick={() => choose({ page: String(page + 1) })}>Next</Button>}
          </Pages>
        )}
      </div>
    </div>
  );
}

export function ShopBrowser({ category }: { category?: string }) {
  return (
    <Suspense>
      <Browser category={category} />
    </Suspense>
  );
}
