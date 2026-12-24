"use client";

import { Card, EmptyState, Icon } from "@/components/admin-mobile";
import { LinkButton } from "@/components/marketplace/admin";
import { Page, Title } from "@/components/partner/kit";

export const dynamic = "force-dynamic";

export default function OrdersPage() {
  return (
    <Page>
      <Title>Orders</Title>
      <Card>
        <EmptyState
          icon={<Icon name="clipboard" size={28} />}
          title="Ordering is not open yet"
          description="Customers can look at approved products, but they cannot pay for them online. Orders will be listed here once payment is set up."
          action={<LinkButton href="/admin/marketplace/products">Go to products</LinkButton>}
        />
      </Card>
    </Page>
  );
}
