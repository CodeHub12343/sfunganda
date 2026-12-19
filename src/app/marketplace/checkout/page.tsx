"use client";

import { useState } from "react";
import styled from "styled-components";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { useCart } from "@/components/marketplace/CartContext";
import { media } from "@/styles/theme";

const Page = styled.div`
  padding: clamp(120px, 14vh, 160px) 0 ${({ theme }) => theme.space[12]};
  min-height: 70vh;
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
    grid-template-columns: 1fr 400px;
    gap: 3rem;
    align-items: start;
  }
`;

const FormSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 32px;
`;

const Card = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.card};
  background: #fff;
  padding: 24px;
`;

const CardTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.body};
  font-size: 1.1rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.ink};
  margin: 0 0 20px;
  display: flex;
  align-items: center;
  gap: 10px;
`;

const StepNum = styled.span`
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.trustBlue};
  color: #fff;
  font-size: 0.8rem;
  font-weight: 700;
  display: grid;
  place-items: center;
`;

const FieldGrid = styled.div`
  display: grid;
  gap: 16px;
  grid-template-columns: 1fr;
  ${media.md} {
    grid-template-columns: 1fr 1fr;
  }
`;

const Field = styled.label<{ $full?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 6px;
  ${({ $full }) => $full && `grid-column: 1 / -1;`}
`;

const FieldLabel = styled.span`
  font-size: 0.8rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.inkMuted};
  text-transform: uppercase;
  letter-spacing: 0.04em;
`;

const Input = styled.input`
  padding: 12px 16px;
  border-radius: ${({ theme }) => theme.radius.sm};
  border: 1.5px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  color: ${({ theme }) => theme.colors.ink};
  font-size: 0.95rem;
  font-family: inherit;
  transition: border-color 0.2s;
  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.trustBlue};
    box-shadow: 0 0 0 3px rgba(16, 61, 122, 0.08);
  }
  &::placeholder {
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const Select = styled.select`
  padding: 12px 16px;
  border-radius: ${({ theme }) => theme.radius.sm};
  border: 1.5px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  color: ${({ theme }) => theme.colors.ink};
  font-size: 0.95rem;
  font-family: inherit;
  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.trustBlue};
    box-shadow: 0 0 0 3px rgba(16, 61, 122, 0.08);
  }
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

const SummaryItems = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 280px;
  overflow-y: auto;
`;

const SummaryItem = styled.div`
  display: flex;
  gap: 12px;
  font-size: 0.85rem;
`;

const SummaryThumb = styled.div`
  width: 48px;
  height: 48px;
  border-radius: 8px;
  background: ${({ theme }) => theme.colors.bgSoft};
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: grid;
  place-items: center;
  flex-shrink: 0;
  position: relative;
`;

const QtyBadge = styled.span`
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: ${({ theme }) => theme.colors.trustBlue};
  color: #fff;
  font-size: 0.65rem;
  font-weight: 700;
  display: grid;
  place-items: center;
`;

const SummaryItemInfo = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
`;

const SummaryItemName = styled.span`
  font-weight: 500;
  color: ${({ theme }) => theme.colors.ink};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SummaryItemPrice = styled.span`
  font-weight: 600;
  color: ${({ theme }) => theme.colors.ink};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

const SummaryRow = styled.div<{ $bold?: boolean }>`
  display: flex;
  justify-content: space-between;
  font-size: ${({ $bold }) => ($bold ? "1.1rem" : "0.85rem")};
  font-weight: ${({ $bold }) => ($bold ? 700 : 400)};
  color: ${({ theme, $bold }) => ($bold ? theme.colors.ink : theme.colors.inkSoft)};
`;

const Divider = styled.hr`
  border: none;
  height: 1px;
  background: ${({ theme }) => theme.colors.border};
  margin: 0;
`;

const SecureBadge = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  padding-top: 8px;
  svg { color: #16A34A; }
`;

export default function CheckoutPage() {
  const { items, count, subtotal, currency } = useCart();
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);
  const shipping = 8.99;
  const total = subtotal + shipping;

  return (
    <>
      <Navbar />
      <main>
        <Page>
          <Container>
            <SectionLabel>Marketplace</SectionLabel>
            <Title>Checkout</Title>

            <Layout>
              <FormSection>
                {/* Contact */}
                <Card>
                  <CardTitle><StepNum>1</StepNum> Contact Information</CardTitle>
                  <FieldGrid>
                    <Field>
                      <FieldLabel>First Name</FieldLabel>
                      <Input placeholder="John" />
                    </Field>
                    <Field>
                      <FieldLabel>Last Name</FieldLabel>
                      <Input placeholder="Doe" />
                    </Field>
                    <Field $full>
                      <FieldLabel>Email Address</FieldLabel>
                      <Input type="email" placeholder="john@example.com" />
                    </Field>
                    <Field $full>
                      <FieldLabel>Phone Number</FieldLabel>
                      <Input type="tel" placeholder="+1 (555) 000-0000" />
                    </Field>
                  </FieldGrid>
                </Card>

                {/* Shipping */}
                <Card>
                  <CardTitle><StepNum>2</StepNum> Shipping Address</CardTitle>
                  <FieldGrid>
                    <Field $full>
                      <FieldLabel>Street Address</FieldLabel>
                      <Input placeholder="123 Main Street" />
                    </Field>
                    <Field $full>
                      <FieldLabel>Apartment, Suite, etc. (Optional)</FieldLabel>
                      <Input placeholder="Apt 4B" />
                    </Field>
                    <Field>
                      <FieldLabel>City</FieldLabel>
                      <Input placeholder="New York" />
                    </Field>
                    <Field>
                      <FieldLabel>State / Province</FieldLabel>
                      <Input placeholder="NY" />
                    </Field>
                    <Field>
                      <FieldLabel>Postal Code</FieldLabel>
                      <Input placeholder="10001" />
                    </Field>
                    <Field>
                      <FieldLabel>Country</FieldLabel>
                      <Select defaultValue="">
                        <option value="" disabled>Select country...</option>
                        <option value="US">United States</option>
                        <option value="GB">United Kingdom</option>
                        <option value="CA">Canada</option>
                        <option value="UG">Uganda</option>
                        <option value="KE">Kenya</option>
                        <option value="NG">Nigeria</option>
                        <option value="ZA">South Africa</option>
                        <option value="DE">Germany</option>
                        <option value="FR">France</option>
                        <option value="AU">Australia</option>
                      </Select>
                    </Field>
                  </FieldGrid>
                </Card>

                {/* Payment */}
                <Card>
                  <CardTitle><StepNum>3</StepNum> Payment</CardTitle>
                  <div style={{ padding: "24px", background: "#F8FAFC", borderRadius: 12, textAlign: "center", color: "#6B7A93" }}>
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: "0 auto 12px" }}>
                      <rect x="1" y="4" width="22" height="16" rx="2" />
                      <line x1="1" y1="10" x2="23" y2="10" />
                    </svg>
                    <p style={{ margin: "0 0 4px", fontWeight: 600, color: "#0B1F3A" }}>Secure Payment via Stripe</p>
                    <p style={{ margin: 0, fontSize: "0.85rem" }}>
                      Payment processing will be handled securely through Stripe.
                      Your card details are never stored on our servers.
                    </p>
                  </div>
                </Card>

                <Button variant="primary" full>
                  Place Order — {fmt(total)}
                </Button>
              </FormSection>

              {/* Summary sidebar */}
              <Summary>
                <SummaryTitle>Order Summary</SummaryTitle>
                <SummaryItems>
                  {items.map((item) => (
                    <SummaryItem key={item.productId}>
                      <SummaryThumb>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="1">
                          <rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a4 4 0 00-8 0v2" />
                        </svg>
                        <QtyBadge>{item.quantity}</QtyBadge>
                      </SummaryThumb>
                      <SummaryItemInfo>
                        <SummaryItemName>{item.name}</SummaryItemName>
                        <SummaryItemPrice>{fmt(item.price * item.quantity)}</SummaryItemPrice>
                      </SummaryItemInfo>
                    </SummaryItem>
                  ))}
                </SummaryItems>
                <Divider />
                <SummaryRow><span>Subtotal</span><span>{fmt(subtotal)}</span></SummaryRow>
                <SummaryRow><span>Shipping</span><span>{fmt(shipping)}</span></SummaryRow>
                <SummaryRow><span>Tax</span><span>Calculated</span></SummaryRow>
                <Divider />
                <SummaryRow $bold><span>Total</span><span>{fmt(total)}</span></SummaryRow>
                <SecureBadge>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1a5 5 0 00-5 5v4H5a2 2 0 00-2 2v8a2 2 0 002 2h14a2 2 0 002-2v-8a2 2 0 00-2-2h-2V6a5 5 0 00-5-5zm-3 5a3 3 0 116 0v4H9V6z" /></svg>
                  SSL Encrypted · Secure Checkout
                </SecureBadge>
              </Summary>
            </Layout>
          </Container>
        </Page>
      </main>
      <Footer />
    </>
  );
}
