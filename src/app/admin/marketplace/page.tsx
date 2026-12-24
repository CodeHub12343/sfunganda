"use client";

import styled from "styled-components";
import NextLink from "next/link";
import {
  Card,
  Icon,
  amMedia,
  type NavIcon,
} from "@/components/admin-mobile";

export const dynamic = "force-dynamic";

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--am-ink);
`;

const Sub = styled.p`
  margin: 6px 0 0;
  font-size: 14px;
  color: var(--am-ink-muted);
`;

const StatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  ${amMedia.md} {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const StatCard = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px;
`;

const StatLabel = styled.span`
  font-size: 12px;
  font-weight: 500;
  color: var(--am-ink-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
`;

const StatValue = styled.span`
  font-size: 24px;
  font-weight: 700;
  color: var(--am-ink);
  font-variant-numeric: tabular-nums;
`;

const QuickLinks = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  ${amMedia.md} {
    grid-template-columns: repeat(2, 1fr);
  }
  ${amMedia.lg} {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const QuickCard = styled(NextLink)`
  text-decoration: none;
  color: inherit;
`;

const QuickInner = styled(Card)`
  display: flex;
  align-items: center;
  gap: 16px;
  transition: box-shadow 0.2s, border-color 0.2s;
  &:hover {
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
    border-color: var(--am-brand-500);
  }
`;

const QuickIcon = styled.div`
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: var(--am-accent-50);
  color: var(--am-accent-ink);
  display: grid;
  place-items: center;
  font-size: 1.3rem;
  flex-shrink: 0;
`;

const QuickBody = styled.div`
  flex: 1;
  min-width: 0;
`;

const QuickTitle = styled.div`
  font-size: 15px;
  font-weight: 600;
  color: var(--am-ink);
`;

const QuickDesc = styled.div`
  font-size: 12px;
  color: var(--am-ink-muted);
  margin-top: 2px;
`;

const SectionTitle = styled.h2`
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--am-ink);
`;


const STATS = [
  { label: "Total Sales", value: "$0.00", trend: null },
  { label: "Orders", value: "0", trend: null },
  { label: "Products", value: "0", trend: null },
  { label: "Suppliers", value: "0", trend: null },
];

const LINKS: { href: string; icon: NavIcon; title: string; desc: string }[] = [
  { href: "/admin/marketplace/products", icon: "shopping-bag", title: "Products", desc: "See and manage what is listed" },
  { href: "/admin/marketplace/orders", icon: "clipboard", title: "Orders", desc: "Follow customer orders" },
  { href: "/admin/marketplace/suppliers", icon: "users", title: "Suppliers", desc: "The businesses you work with" },
  { href: "/admin/finance", icon: "wallet", title: "Finance", desc: "Money in and out" },
];

const EmptyOrders = styled.div`
  text-align: center;
  padding: 24px 16px;
  color: var(--am-ink-muted);
  font-size: 14px;
`;

export default function AdminMarketplaceDashboard() {
  return (
    <Page>
      <div>
        <Title>Marketplace</Title>
        <Sub>Manage products, orders, suppliers, and marketplace performance.</Sub>
      </div>

      <StatGrid>
        {STATS.map((s) => (
          <StatCard key={s.label}>
            <StatLabel>{s.label}</StatLabel>
            <StatValue>{s.value}</StatValue>
          </StatCard>
        ))}
      </StatGrid>

      <QuickLinks>
        {LINKS.map((l) => (
          <QuickCard key={l.href} href={l.href}>
            <QuickInner>
              <QuickIcon><Icon name={l.icon} size={24} /></QuickIcon>
              <QuickBody>
                <QuickTitle>{l.title}</QuickTitle>
                <QuickDesc>{l.desc}</QuickDesc>
              </QuickBody>
            </QuickInner>
          </QuickCard>
        ))}
      </QuickLinks>

      <Card>
        <SectionTitle>Recent Orders</SectionTitle>
        <EmptyOrders>No orders yet. Orders will appear here when customers make purchases.</EmptyOrders>
      </Card>
    </Page>
  );
}
