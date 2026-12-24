"use client";

import NextLink from "next/link";
import { useEffect, useState } from "react";
import styled from "styled-components";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { useCart } from "@/components/marketplace/CartContext";
import { Quantity } from "@/components/marketplace/Quantity";
import { price, type CartLine } from "@/components/marketplace/shop";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { api } from "@/lib/api";
import { media } from "@/styles/theme";

const Page = styled.main`
  min-height: 60vh;
  padding: clamp(110px, 14vh, 160px) 0 ${({ theme }) => theme.space[12]};
  color: ${({ theme }) => theme.colors.ink};
  h1 {
    margin: 0.4rem 0 1.5rem;
    font-size: ${({ theme }) => theme.type.h3};
    color: ${({ theme }) => theme.colors.trustBlue};
  }
`;
const Layout = styled.div`
  display: grid;
  gap: 24px;
  ${media.lg} {
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 48px;
    align-items: start;
  }
`;
const Lines = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    gap: 16px;
    padding: 18px 0;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  }
  img,
  li > span {
    display: grid;
    place-items: center;
    width: 84px;
    height: 84px;
    object-fit: cover;
    border-radius: 18px;
    background: ${({ theme }) => theme.colors.bgSoft};
    font-size: 1.8rem;
  }
  li > div {
    display: grid;
    gap: 8px;
  }
  a {
    font-weight: 600;
    overflow-wrap: anywhere;
    color: ${({ theme }) => theme.colors.ink};
  }
  small {
    font-size: 0.9rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;
const Bottom = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  b {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
  }
  > button {
    min-height: 44px;
    padding: 0 6px;
    border: 0;
    background: none;
    color: #b91c1c;
    font: inherit;
    font-size: 0.95rem;
    cursor: pointer;
  }
`;
const Summary = styled.aside`
  display: grid;
  gap: 14px;
  padding: 22px;
  border-radius: 24px;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  line-height: 1.55;
  > div {
    display: flex;
    justify-content: space-between;
    font-size: 1.15rem;
    font-weight: 700;
  }
  p {
    margin: 0;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

type Checked = { currency: string; lines: CartLine[]; subtotal_cents: number };

export default function CartPage() {
  const { items, ready, update } = useCart();
  const [checked, setChecked] = useState<Checked | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (!ready || items.length === 0) return;
    let current = true;
    const t = setTimeout(() => {
      api<Checked>("/public/marketplace/cart", {
        json: { items: items.map(({ product_id, variant_id, quantity }) => ({ product_id, variant_id, quantity })) },
      })
        .then((c) => {
          if (!current) return;
          setChecked(c);
          setFailed(false);
        })
        .catch(() => current && setFailed(true));
    }, 150); // several quick taps make one question
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [items, ready, turn]);

  const lineOf = (product_id: string, variant_id: string | null) =>
    checked?.lines.find((l) => l.product_id === product_id && l.variant_id === variant_id);

  return (
    <>
      <Navbar />
      <Page>
        <Container $wide>
          <SectionLabel>Marketplace</SectionLabel>
          <h1>Your cart</h1>
          {ready && items.length === 0 && (
            <>
              <p>Your cart is empty.</p>
              <Button href="/marketplace">Go to the shop</Button>
            </>
          )}
          {items.length > 0 && (
            <Layout>
              <Lines>
                {items.map((i) => {
                  const l = lineOf(i.product_id, i.variant_id);
                  const name = l?.name ?? i.name;
                  return (
                    <li key={`${i.product_id}:${i.variant_id}`}>
                      {l?.image ? <img src={l.image} alt="" /> : <span aria-hidden>📦</span>}
                      <div>
                        {l?.slug ? <NextLink href={`/marketplace/${l.slug}`}>{name}</NextLink> : <strong>{name}</strong>}
                        {l?.variant && <small>{l.variant}</small>}
                        {l && !l.available && <small role="status">This is no longer available.</small>}
                        {l?.available && i.quantity > l.max_quantity && (
                          <small role="status">Only {l.max_quantity} left, so the total counts {l.max_quantity}.</small>
                        )}
                        <Bottom>
                          {l?.available && (
                            <Quantity
                              name={name}
                              value={Math.min(i.quantity, l.max_quantity)}
                              max={l.max_quantity}
                              onChange={(n) => update(i.product_id, i.variant_id, n)}
                            />
                          )}
                          <button type="button" aria-label={`Remove ${name}`} onClick={() => update(i.product_id, i.variant_id, 0)}>Remove</button>
                          {l?.available && <b>{price(l.price_cents * Math.min(i.quantity, l.max_quantity), checked!.currency)}</b>}
                        </Bottom>
                      </div>
                    </li>
                  );
                })}
              </Lines>
              <Summary>
                {failed ? (
                  <>
                    <p role="alert">Today&rsquo;s prices could not be loaded.</p>
                    <Button type="button" variant="secondary" onClick={() => setTurn((t) => t + 1)}>Try again</Button>
                  </>
                ) : (
                  <div>
                    <span>Total for products</span>
                    <span>{checked ? price(checked.subtotal_cents, checked.currency) : "…"}</span>
                  </div>
                )}
                <p>Delivery is not included.</p>
                <p><strong>Online ordering is not open yet.</strong> Your cart is saved on this device, and nothing has been ordered or paid for.</p>
                <Button href="/marketplace" variant="secondary" full>Keep looking</Button>
              </Summary>
            </Layout>
          )}
        </Container>
      </Page>
      <Footer />
    </>
  );
}
