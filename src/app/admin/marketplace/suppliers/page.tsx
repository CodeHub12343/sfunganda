"use client";

import { useState } from "react";
import styled from "styled-components";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SearchField,
  Sheet,
  amMedia,
  useAdminToast,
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

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  ${amMedia.md} { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  ${amMedia.lg} { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr); }
`;

const SupplierCard = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const CardHead = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
`;

const SupplierIcon = styled.div<{ $bg: string }>`
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: ${({ $bg }) => $bg};
  display: grid;
  place-items: center;
  font-size: 1.3rem;
  flex-shrink: 0;
`;

const SupplierName = styled.div`
  font-size: 15px;
  font-weight: 600;
  color: var(--am-ink);
`;

const SupplierMeta = styled.div`
  font-size: 12px;
  color: var(--am-ink-muted);
  margin-top: 2px;
`;

const KPIRow = styled.div`
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: var(--am-ink-muted);
`;

const KPIVal = styled.span`
  font-weight: 700;
  color: var(--am-ink);
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--am-ink-muted);
`;

const Input = styled.input`
  min-height: 44px;
  padding: 0 12px;
  border-radius: var(--am-radius-md);
  background: var(--am-surface);
  color: var(--am-ink);
  border: 1px solid var(--am-border-strong);
  font-family: inherit;
  font-size: 15px;
  &:focus {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;

const Select = styled.select`
  min-height: 44px;
  padding: 0 12px;
  border-radius: var(--am-radius-md);
  background: var(--am-surface);
  color: var(--am-ink);
  border: 1px solid var(--am-border-strong);
  font-family: inherit;
  font-size: 15px;
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
`;

function statusTone(s: string): "success" | "warning" | "neutral" | "danger" {
  if (s === "active") return "success";
  if (s === "pending") return "warning";
  if (s === "suspended") return "danger";
  return "neutral";
}

const SUPPLIERS: { id: string; name: string; contact: string; country: string; type: string; products: number; orders: number; status: string; icon: string; bg: string }[] = [];

export default function AdminSuppliers() {
  const toast = useAdminToast();
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);

  const filtered = SUPPLIERS.filter((s) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.contact.toLowerCase().includes(q);
  });

  return (
    <Page>
      <Title>Suppliers</Title>

      <TopRow>
        <SearchField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
          placeholder="Search suppliers..."
        />
        <Button onClick={() => setAddOpen(true)}>+ Add Supplier</Button>
      </TopRow>

      {filtered.length === 0 ? (
        <Card padding="none">
          <EmptyState
            title="No suppliers found"
            description="Add your first supplier to start listing their products."
            action={<Button onClick={() => setAddOpen(true)}>+ Add Supplier</Button>}
          />
        </Card>
      ) : (
        <Grid>
          {filtered.map((s) => (
            <SupplierCard key={s.id} variant="default" interactive>
              <CardHead>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <SupplierIcon $bg={s.bg}>{s.icon}</SupplierIcon>
                  <div>
                    <SupplierName>{s.name}</SupplierName>
                    <SupplierMeta>{s.contact} · {s.country}</SupplierMeta>
                  </div>
                </div>
                <Badge tone={statusTone(s.status)}>{s.status}</Badge>
              </CardHead>
              <KPIRow>
                <span>Products <KPIVal>{s.products}</KPIVal></span>
                <span>Orders <KPIVal>{s.orders}</KPIVal></span>
                <span>Type <KPIVal>{s.type}</KPIVal></span>
              </KPIRow>
            </SupplierCard>
          ))}
        </Grid>
      )}

      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Supplier"
        description="Register a new supplier for the marketplace."
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button fullWidth onClick={() => { setAddOpen(false); toast.push({ tone: "success", message: "Supplier added" }); }}>
              Add Supplier
            </Button>
          </>
        }
      >
        <FormGrid>
          <Field><span>Business Name</span><Input placeholder="e.g. Lira Women's Cooperative" autoFocus /></Field>
          <Field><span>Contact Person</span><Input placeholder="Full name" /></Field>
          <Field><span>Email</span><Input type="email" placeholder="supplier@example.com" /></Field>
          <Field><span>Phone</span><Input type="tel" placeholder="+256..." /></Field>
          <Field><span>Country</span><Input placeholder="Uganda" /></Field>
          <Field>
            <span>Supplier Type</span>
            <Select defaultValue="local">
              <option value="foundation">Foundation</option>
              <option value="local">Local Supplier</option>
              <option value="dropship">Dropship (Third Party)</option>
            </Select>
          </Field>
          <Field>
            <span>Fulfillment Method</span>
            <Select defaultValue="manual">
              <option value="api">API Integration</option>
              <option value="email">Email Orders</option>
              <option value="manual">Manual</option>
            </Select>
          </Field>
        </FormGrid>
      </Sheet>
    </Page>
  );
}
