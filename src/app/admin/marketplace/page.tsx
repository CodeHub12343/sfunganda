"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { Banner, Button, Card, Icon, Skeleton, amMedia, type NavIcon } from "@/components/admin-mobile";
import { LinkButton, useShop, type Overview } from "@/components/marketplace/admin";
import { H2, Items, Muted, Page, Title } from "@/components/partner/kit";

export const dynamic = "force-dynamic";

const Tiles = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  ${amMedia.lg} {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
`;
const Tile = styled(NextLink)`
  display: grid;
  gap: 10px;
  align-content: start;
  padding: 16px;
  border-radius: 24px;
  background: var(--am-surface);
  border: 1px solid var(--am-border);
  color: var(--am-ink);
  text-decoration: none;
  transition: transform 0.15s ease;
  &:active {
    transform: scale(0.98);
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
  > span {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 14px;
    background: var(--am-accent-50);
    color: var(--am-accent-ink);
  }
  strong {
    font-size: 16px;
  }
  small {
    font-size: 13px;
    line-height: 1.4;
    color: var(--am-ink-muted);
  }
`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function MarketplaceOverview() {
  const { data, error, reload } = useShop<Overview>("");
  if (!data) {
    return (
      <Page>
        <Title>Marketplace</Title>
        {error ? (
          <Banner tone="danger" title="The shop could not be loaded" action={<Button size="sm" onClick={reload}>Try again</Button>}>
            {error}
          </Banner>
        ) : (
          <Skeleton height={220} />
        )}
      </Page>
    );
  }

  const products = Object.entries(data.products).reduce((n, [k, v]) => (k === "archived" ? n : n + v), 0);
  const suppliers = Object.values(data.suppliers).reduce((n, v) => n + v, 0);
  const tiles: { href: string; icon: NavIcon; title: string; text: string }[] = [
    { href: "/admin/marketplace/products", icon: "shopping-bag", title: "Products", text: `${data.in_shop} in the shop, ${products} in total` },
    { href: "/admin/marketplace/categories", icon: "grid", title: "Categories", text: plural(data.categories, "category", "categories") },
    { href: "/admin/marketplace/suppliers", icon: "users", title: "Suppliers", text: plural(suppliers, "supplier") },
    { href: "/admin/marketplace/orders", icon: "clipboard", title: "Orders", text: "Not open yet" },
  ];
  const todo = [
    data.categories === 0 && { text: "Add categories, so products have a place", href: "/admin/marketplace/categories" },
    data.suppliers.pending && { text: `${plural(data.suppliers.pending, "supplier")} waiting for approval`, href: "/admin/marketplace/suppliers" },
    data.products.submitted && { text: `${plural(data.products.submitted, "product")} waiting for approval`, href: "/admin/marketplace/products?status=submitted" },
    data.products.changes && { text: `${plural(data.products.changes, "product")} needing a change`, href: "/admin/marketplace/products?status=changes" },
    data.out_of_stock > 0 && { text: `${plural(data.out_of_stock, "approved product")} out of stock`, href: "/admin/marketplace/products?status=approved" },
    products === 0 && data.categories > 0 && { text: "Add your first product", href: "/admin/marketplace/products/new" },
  ].filter((x): x is { text: string; href: string } => Boolean(x));

  return (
    <Page>
      <Title>Marketplace</Title>
      {!data.photos_ready && (
        <Banner tone="warning" title="Photos cannot be added yet">
          File storage is not set up on the server. Products need a photo before they can go in the shop.
        </Banner>
      )}
      <Tiles>
        {tiles.map((t) => (
          <Tile key={t.href} href={t.href}>
            <span><Icon name={t.icon} size={22} /></span>
            <strong>{t.title}</strong>
            <small>{t.text}</small>
          </Tile>
        ))}
      </Tiles>
      <Card>
        <H2>To do</H2>
        {todo.length === 0 ? (
          <Muted>Nothing is waiting for you.</Muted>
        ) : (
          <Items>
            {todo.map((t) => (
              <li key={t.text}>
                <div>{t.text}</div>
                <LinkButton $quiet href={t.href} aria-label={`Open: ${t.text}`}>Open</LinkButton>
              </li>
            ))}
          </Items>
        )}
      </Card>
      <Banner tone="info" title="Customers cannot buy yet">
        Approved products appear in the shop, but online ordering and payment are not open.
      </Banner>
    </Page>
  );
}
