"use client";

import styled from "styled-components";
import {
  Button,
  Card,
  amMedia,
  useAdminToast,
} from "@/components/admin-mobile";

export const dynamic = "force-dynamic";

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 900px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--am-ink);
`;

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const SectionTitle = styled.h2`
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--am-ink);
`;

const FieldGrid = styled.div`
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(0, 1fr);
  ${amMedia.md} {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
`;

const Field = styled.label<{ $full?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--am-ink-muted);
  ${({ $full }) => $full && `grid-column: 1 / -1;`}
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
    border-color: var(--am-brand-500);
  }
`;

const Textarea = styled.textarea`
  min-height: 100px;
  padding: 10px 12px;
  border-radius: var(--am-radius-md);
  background: var(--am-surface);
  color: var(--am-ink);
  border: 1px solid var(--am-border-strong);
  font-family: inherit;
  font-size: 15px;
  resize: vertical;
  &:focus {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
    border-color: var(--am-brand-500);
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

const UploadZone = styled.div`
  border: 2px dashed var(--am-border-strong);
  border-radius: var(--am-radius-md);
  padding: 32px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--am-ink-muted);
  font-size: 14px;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
  &:hover {
    border-color: var(--am-brand-500);
    background: var(--am-bg-soft);
  }
`;

const PriceRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
`;

const ActionBar = styled.div`
  display: flex;
  gap: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--am-border);
`;

const CATEGORIES = [
  "Agriculture & Farming",
  "Food & Natural Products",
  "Clothing & Accessories",
  "Home & Living",
  "Health & Personal Care",
  "Tech Accessories",
  "Local Business Products",
  "Handmade",
];

export default function NewProductPage() {
  const toast = useAdminToast();

  return (
    <Page>
      <Title>Add New Product</Title>

      <Card>
        <Section>
          <SectionTitle>Basic Information</SectionTitle>
          <FieldGrid>
            <Field $full>
              <span>Product Name</span>
              <Input placeholder="e.g. Uganda Robusta Coffee — 500g" autoFocus />
            </Field>
            <Field>
              <span>SKU</span>
              <Input placeholder="SFU-RC-500" />
            </Field>
            <Field>
              <span>Category</span>
              <Select defaultValue="">
                <option value="" disabled>Select category...</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field $full>
              <span>Summary (short description)</span>
              <Input placeholder="One-liner for product cards" />
            </Field>
            <Field $full>
              <span>Full Description</span>
              <Textarea placeholder="Detailed product description — supports markdown" />
            </Field>
          </FieldGrid>
        </Section>
      </Card>

      <Card>
        <Section>
          <SectionTitle>Images</SectionTitle>
          <UploadZone>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
            <span style={{ fontWeight: 600 }}>Drag images here or click to upload</span>
            <span style={{ fontSize: 12 }}>PNG, JPG, WebP — max 5MB each</span>
          </UploadZone>
        </Section>
      </Card>

      <Card>
        <Section>
          <SectionTitle>Pricing</SectionTitle>
          <PriceRow>
            <Field>
              <span>Selling Price ($)</span>
              <Input type="number" step="0.01" min="0" placeholder="0.00" />
            </Field>
            <Field>
              <span>Compare-at Price ($)</span>
              <Input type="number" step="0.01" min="0" placeholder="0.00" />
            </Field>
            <Field>
              <span>Cost Price ($)</span>
              <Input type="number" step="0.01" min="0" placeholder="0.00" />
            </Field>
          </PriceRow>
        </Section>
      </Card>

      <Card>
        <Section>
          <SectionTitle>Inventory & Shipping</SectionTitle>
          <FieldGrid>
            <Field>
              <span>Stock Quantity</span>
              <Input type="number" min="0" placeholder="0" />
            </Field>
            <Field>
              <span>Weight (g)</span>
              <Input type="number" min="0" placeholder="250" />
            </Field>
            <Field>
              <span>Shipping Origin</span>
              <Input placeholder="e.g. Kampala, Uganda" />
            </Field>
            <Field>
              <span>Estimated Delivery (days)</span>
              <Input placeholder="e.g. 7-14" />
            </Field>
          </FieldGrid>
        </Section>
      </Card>

      <Card>
        <Section>
          <SectionTitle>Supplier</SectionTitle>
          <FieldGrid>
            <Field>
              <span>Product Type</span>
              <Select defaultValue="foundation">
                <option value="foundation">Foundation Product</option>
                <option value="local">Local Supplier</option>
                <option value="dropship">Dropship (Third Party)</option>
              </Select>
            </Field>
            <Field>
              <span>Supplier</span>
              <Select defaultValue="">
                <option value="" disabled>Select supplier...</option>
                <option value="foundation">Sarah&apos;s Foundation</option>
                <option value="new">+ Add new supplier</option>
              </Select>
            </Field>
            <Field $full>
              <span>Supplier Product ID (if applicable)</span>
              <Input placeholder="External product reference" />
            </Field>
          </FieldGrid>
        </Section>
      </Card>

      <Card>
        <Section>
          <SectionTitle>Visibility</SectionTitle>
          <FieldGrid>
            <Field>
              <span>Status</span>
              <Select defaultValue="draft">
                <option value="draft">Draft</option>
                <option value="active">Active (visible)</option>
                <option value="archived">Archived</option>
              </Select>
            </Field>
            <Field>
              <span>Featured</span>
              <Select defaultValue="no">
                <option value="no">No</option>
                <option value="yes">Yes — show on homepage</option>
              </Select>
            </Field>
          </FieldGrid>
        </Section>
      </Card>

      <ActionBar>
        <Button variant="secondary" onClick={() => history.back()}>Cancel</Button>
        <Button onClick={() => toast.push({ tone: "success", message: "Product saved as draft" })}>
          Save as Draft
        </Button>
        <Button onClick={() => toast.push({ tone: "success", message: "Product published" })}>
          Publish
        </Button>
      </ActionBar>
    </Page>
  );
}
