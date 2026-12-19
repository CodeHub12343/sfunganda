"use client";

import styled from "styled-components";
import NextLink from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { useCart } from "@/components/marketplace/CartContext";
import { media } from "@/styles/theme";

const Page = styled.div`
  padding: clamp(120px, 14vh, 160px) 0 ${({ theme }) => theme.space[12]};
  min-height: 60vh;
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.4rem 0 2rem;
`;

const Layout = styled.div`
  display: grid;
  gap: 2rem;
  ${media.lg} {
    grid-template-columns: 1fr 380px;
    gap: 3rem;
    align-items: start;
  }
`;

const Items = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0;
`;

const ItemRow = styled.div`
  display: flex;
  gap: 16px;
  padding: 20px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  &:first-child { padding-top: 0; }
`;

const ItemImage = styled.div`
  width: 88px;
  height: 88px;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.colors.bgSoft};
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const ItemInfo = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const ItemName = styled(NextLink)`
  font-weight: 600;
  color: ${({ theme }) => theme.colors.ink};
  text-decoration: none;
  font-size: 0.95rem;
  &:hover { color: ${({ theme }) => theme.colors.trustBlue}; }
`;

const ItemVariant = styled.span`
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const ItemBottom = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  gap: 12px;
`;

const QtyControl = styled.div`
  display: inline-flex;
  align-items: center;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.sm};
  overflow: hidden;
`;

const QtyBtn = styled.button`
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border: none;
  background: ${({ theme }) => theme.colors.bgSoft};
  cursor: pointer;
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.ink};
  &:hover { background: ${({ theme }) => theme.colors.border}; }
`;

const QtyVal = styled.span`
  width: 36px;
  text-align: center;
  font-weight: 600;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
`;

const RemoveBtn = styled.button`
  font-size: 0.8rem;
  color: #DC2626;
  background: none;
  border: none;
  cursor: pointer;
  font-weight: 500;
  &:hover { text-decoration: underline; }
`;

const ItemPrice = styled.span`
  font-size: 1.05rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.ink};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

const Summary = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.card};
  background: #fff;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  position: sticky;
  top: 120px;
`;

const SummaryTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.body};
  font-size: 1.1rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.ink};
  margin: 0;
`;

const SummaryRow = styled.div<{ $bold?: boolean }>`
  display: flex;
  justify-content: space-between;
  font-size: ${({ $bold }) => ($bold ? "1.1rem" : "0.9rem")};
  font-weight: ${({ $bold }) => ($bold ? 700 : 400)};
  color: ${({ theme, $bold }) => ($bold ? theme.colors.ink : theme.colors.inkSoft)};
`;

const SummaryDivider = styled.hr`
  border: none;
  height: 1px;
  background: ${({ theme }) => theme.colors.border};
  margin: 0;
`;

const ImpactNote = styled.div`
  font-size: 0.8rem;
  color: #166534;
  background: #F0FDF4;
  border: 1px solid #BBF7D0;
  border-radius: ${({ theme }) => theme.radius.sm};
  padding: 12px;
  line-height: 1.5;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const EmptyWrap = styled.div`
  text-align: center;
  padding: ${({ theme }) => theme.space[8]} 0;
`;

const EmptyTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: 1.5rem;
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 1rem 0 0.5rem;
`;

const EmptySub = styled.p`
  color: ${({ theme }) => theme.colors.inkMuted};
  margin: 0 0 2rem;
`;

export default function CartPage() {
  const { items, count, subtotal, currency, update, remove, clear } = useCart();
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);

  return (
    <>
      <Navbar />
      <main>
        <Page>
          <Container>
            <SectionLabel>Marketplace</SectionLabel>
            <Title>Your Cart {count > 0 && `(${count})`}</Title>

            {items.length === 0 ? (
              <EmptyWrap>
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="1" strokeLinecap="round">
                  <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6" />
                </svg>
                <EmptyTitle>Your cart is empty</EmptyTitle>
                <EmptySub>Browse the marketplace and find products that make a difference.</EmptySub>
                <Button href="/marketplace" variant="primary">Browse Marketplace →</Button>
              </EmptyWrap>
            ) : (
              <Layout>
                <Items>
                  {items.map((item) => (
                    <ItemRow key={item.productId}>
                      <ItemImage>
                        {item.image ? (
                          <img src={item.image} alt={item.name} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }} />
                        ) : (
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                            <rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a4 4 0 00-8 0v2" />
                          </svg>
                        )}
                      </ItemImage>
                      <ItemInfo>
                        <ItemName href={`/marketplace/${item.slug}`}>{item.name}</ItemName>
                        {item.variant && <ItemVariant>Size: {item.variant}</ItemVariant>}
                        <ItemBottom>
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <QtyControl>
                              <QtyBtn onClick={() => update(item.productId, item.quantity - 1)}>−</QtyBtn>
                              <QtyVal>{item.quantity}</QtyVal>
                              <QtyBtn onClick={() => update(item.productId, item.quantity + 1)}>+</QtyBtn>
                            </QtyControl>
                            <RemoveBtn onClick={() => remove(item.productId)}>Remove</RemoveBtn>
                          </div>
                          <ItemPrice>{fmt(item.price * item.quantity)}</ItemPrice>
                        </ItemBottom>
                      </ItemInfo>
                    </ItemRow>
                  ))}
                </Items>

                <Summary>
                  <SummaryTitle>Order Summary</SummaryTitle>
                  <SummaryRow>
                    <span>Subtotal ({count} {count === 1 ? "item" : "items"})</span>
                    <span>{fmt(subtotal)}</span>
                  </SummaryRow>
                  <SummaryRow>
                    <span>Shipping</span>
                    <span>Calculated at checkout</span>
                  </SummaryRow>
                  <SummaryDivider />
                  <SummaryRow $bold>
                    <span>Total</span>
                    <span>{fmt(subtotal)}</span>
                  </SummaryRow>
                  <Button href="/marketplace/checkout" variant="primary" full>
                    Proceed to Checkout →
                  </Button>
                  <Button href="/marketplace" variant="ghost" full>
                    Continue Shopping
                  </Button>
                  <ImpactNote>
                    <svg width="16" height="16" viewBox="0 0 20 20" fill="#16A34A"><path d="M10 2l6 2.4v4.2c0 4-2.6 7-6 8.4-3.4-1.4-6-4.4-6-8.4V4.4L10 2Z" opacity="0.2" /><path d="M10 2l6 2.4v4.2c0 4-2.6 7-6 8.4-3.4-1.4-6-4.4-6-8.4V4.4L10 2Z" fill="none" stroke="#16A34A" strokeWidth="1.2" /></svg>
                    Part of your purchase supports children in Uganda
                  </ImpactNote>
                </Summary>
              </Layout>
            )}
          </Container>
        </Page>
      </main>
      <Footer />
    </>
  );
}
