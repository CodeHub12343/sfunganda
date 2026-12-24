"use client";

import NextLink from "next/link";
import { useState } from "react";
import styled from "styled-components";
import { useCart } from "@/components/marketplace/CartContext";
import { Quantity } from "@/components/marketplace/Quantity";
import { STOCK_TEXT, price, type ShopProduct } from "@/components/marketplace/shop";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { media } from "@/styles/theme";

const Page = styled.main`
  padding: clamp(104px, 13vh, 150px) 0 ${({ theme }) => theme.space[12]};
  color: ${({ theme }) => theme.colors.ink};
`;
const Crumbs = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-bottom: 14px;
  font-size: 0.95rem;
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  span {
    align-self: center;
  }
`;
const Layout = styled.div`
  display: grid;
  gap: 24px;
  > * {
    min-width: 0;
  }
  ${media.lg} {
    grid-template-columns: 1.1fr 1fr;
    gap: 56px;
    align-items: start;
  }
`;
const Main = styled.div`
  aspect-ratio: 1;
  overflow: hidden;
  display: grid;
  place-items: center;
  border-radius: 28px;
  background: ${({ theme }) => theme.colors.bgSoft};
  font-size: 4rem;
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;
const Thumbs = styled.div`
  display: flex;
  gap: 10px;
  margin-top: 12px;
  padding: 3px;
  overflow-x: auto;
  button {
    flex: none;
    width: 68px;
    height: 68px;
    padding: 0;
    overflow: hidden;
    border: 2px solid transparent;
    border-radius: 16px;
    background: ${({ theme }) => theme.colors.bgSoft};
    cursor: pointer;
  }
  button[aria-pressed="true"] {
    border-color: ${({ theme }) => theme.colors.sunriseOrange};
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;
const Info = styled.div`
  display: grid;
  gap: 16px;
  h1 {
    margin: 0;
    font-size: clamp(1.8rem, 4vw, 2.6rem);
    line-height: 1.15;
    overflow-wrap: anywhere;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  p {
    margin: 0;
    line-height: 1.65;
    white-space: pre-line;
    overflow-wrap: anywhere;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;
const Price = styled.div`
  display: flex;
  align-items: baseline;
  gap: 12px;
  font-size: 1.7rem;
  font-weight: 700;
  s {
    font-size: 1.1rem;
    font-weight: 400;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;
const Options = styled.fieldset`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
  legend {
    margin-bottom: 8px;
    font-weight: 600;
  }
  label {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 18px;
    border-radius: 14px;
    border: 1.5px solid ${({ theme }) => theme.colors.borderStrong};
    cursor: pointer;
  }
  label:has(:checked) {
    border-color: ${({ theme }) => theme.colors.trustBlue};
    background: ${({ theme }) => theme.colors.trustBlue};
    color: #fff;
  }
  label:has(:disabled) {
    text-decoration: line-through;
    opacity: 0.55;
    cursor: not-allowed;
  }
  label:has(:focus-visible) {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 2px;
  }
  input {
    position: absolute;
    opacity: 0;
  }
`;
const Buy = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;
const Facts = styled.dl`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px 20px;
  margin: 0;
  padding-top: 18px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  dt {
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  dd {
    margin: 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
`;
const Missing = styled.div`
  max-width: 46ch;
  margin: 0 auto;
  padding: 3rem 0;
  text-align: center;
  p {
    margin: 0.75rem 0 1.5rem;
  }
`;

const SOURCE = {
  foundation: "Sarah's Foundation",
  local: "A local supplier in Uganda",
  dropship: "A partner supplier, who ships it directly",
};

export function ProductView({ product: p }: { product: ShopProduct | "missing" | "failed" }) {
  if (typeof p === "string") {
    return (
      <Page>
        <Container>
          <Missing>
            <h1>{p === "missing" ? "This product is not in the shop" : "This product could not be loaded"}</h1>
            <p>{p === "missing" ? "It may have been sold out or removed." : "Please try again in a moment."}</p>
            <Button href="/marketplace">Go to the shop</Button>
          </Missing>
        </Container>
      </Page>
    );
  }
  return <Details p={p} />;
}

function Details({ p }: { p: ShopProduct }) {
  const cart = useCart();
  const [photo, setPhoto] = useState(0);
  const [option, setOption] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [said, setSaid] = useState<"added" | "choose" | "copied" | null>(null);
  const chosen = p.variants.find((v) => v.id === option);
  const stock = chosen?.stock_status ?? p.stock_status;

  function add() {
    if (p.variants.length > 0 && !chosen) return setSaid("choose");
    cart.add({ product_id: p.id, variant_id: option, quantity, name: p.name });
    setSaid("added");
  }
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: p.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setSaid("copied");
      }
    } catch {
      // The visitor closed the share window.
    }
  }

  const days = p.delivery_min_days === null ? null
    : p.delivery_min_days === p.delivery_max_days ? `About ${p.delivery_min_days} days`
    : `${p.delivery_min_days} to ${p.delivery_max_days} days`;
  const facts = ([
    ["Comes from", SOURCE[p.source]],
    ["Sent from", p.shipping_origin],
    ["Usual delivery time", days],
    ["Weight", p.weight_g && (p.weight_g >= 1000 ? `${p.weight_g / 1000} kg` : `${p.weight_g} g`)],
    ["Returns", p.return_policy],
    ["Product code", p.sku],
  ] as const).filter(([, v]) => v);

  return (
    <Page>
      <Container $wide>
        <Crumbs aria-label="Breadcrumb">
          <NextLink href="/marketplace">Marketplace</NextLink>
          {p.category && (
            <>
              <span aria-hidden>/</span>
              <NextLink href={`/marketplace/category/${p.category.slug}`}>{p.category.name}</NextLink>
            </>
          )}
        </Crumbs>
        <Layout>
          <div>
            <Main>{p.images[photo] ? <img src={p.images[photo]} alt={p.name} /> : <span aria-hidden>📦</span>}</Main>
            {p.images.length > 1 && (
              <Thumbs>
                {p.images.map((src, i) => (
                  <button key={src} type="button" aria-label={`Show photo ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)}>
                    <img src={src} alt="" />
                  </button>
                ))}
              </Thumbs>
            )}
          </div>
          <Info>
            <h1>{p.name}</h1>
            {p.summary && <p>{p.summary}</p>}
            <Price>
              {price(p.price_cents, p.currency)}
              {p.was_cents !== null && <s aria-label={`Was ${price(p.was_cents, p.currency)}`}>{price(p.was_cents, p.currency)}</s>}
            </Price>
            <strong>{STOCK_TEXT[stock]}</strong>
            {p.variants.length > 0 && (
              <Options>
                <legend>{p.variant_name}</legend>
                {p.variants.map((v) => (
                  <label key={v.id}>
                    <input type="radio" name="option" disabled={v.stock_status === "out_of_stock"} checked={option === v.id}
                      onChange={() => { setOption(v.id); setSaid(null); }} />
                    {v.label}
                  </label>
                ))}
              </Options>
            )}
            {stock !== "out_of_stock" && (
              <Buy>
                <Quantity value={quantity} onChange={(n) => setQuantity(Math.max(1, n))} name={p.name} />
                <Button type="button" onClick={add}>Add to cart</Button>
              </Buy>
            )}
            <div role="status">
              {said === "choose" && `Please choose: ${p.variant_name}.`}
              {said === "copied" && "Link copied."}
              {said === "added" && <>Added. <NextLink href="/marketplace/cart">Go to your cart</NextLink></>}
            </div>
            <p>Online ordering is not open yet. You can save this in your cart for later.</p>
            <div><Button type="button" variant="secondary" onClick={() => void share()}>Share this product</Button></div>
            <p>{p.description}</p>
            <Facts>
              {facts.map(([k, v]) => (
                <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </Facts>
          </Info>
        </Layout>
      </Container>
    </Page>
  );
}
