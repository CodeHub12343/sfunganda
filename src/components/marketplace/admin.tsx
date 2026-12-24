"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { useCallback, useEffect, useState } from "react";
import type { BadgeTone } from "@/components/admin-mobile";
import { ApiClientError, api } from "@/lib/api";

// Shapes, wording and helpers shared by the staff's shop screens.

export type Ownership = "foundation" | "local" | "dropship";
export type ProductStatus = "draft" | "submitted" | "changes" | "approved" | "archived";
export type SupplierStatus = "pending" | "approved" | "rejected" | "suspended";
export type Fulfilment = "manual" | "email" | "api";
export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export type Overview = {
  products: Partial<Record<ProductStatus, number>>;
  suppliers: Partial<Record<SupplierStatus, number>>;
  categories: number;
  in_shop: number;
  out_of_stock: number;
  photos_ready: boolean;
  can_manage: boolean;
  can_approve: boolean;
};
export type Category = {
  id: string; name: string; slug: string; description: string; icon: string; active: boolean; products: number;
};
export type Supplier = {
  id: string; name: string; ownership: "local" | "dropship"; contact_person: string; email: string; phone: string;
  country: string; address: string; website: string; product_types: string; fulfilment: Fulfilment;
  return_policy: string; shipping_terms: string; payment_terms: string; notes: string;
  status: SupplierStatus; status_reason: string; products: number;
};
export type Product = {
  id: string; slug: string; name: string; sku: string; summary: string; description: string;
  category_id: string | null; category_name: string | null; ownership: Ownership;
  supplier_id: string | null; supplier_name: string | null; supplier_ref: string; currency: string;
  price_cents: number | null; sale_price_cents: number | null; sale_starts_at: string | null; sale_ends_at: string | null;
  on_sale: boolean; cost_cents: number | null; supplier_shipping_cents: number | null; estimated_margin_cents: number | null;
  stock_mode: "counted" | "supplier"; stock: number; supplier_available: boolean;
  variant_name: string; variants: { id: string; label: string; stock: number }[];
  units_left: number | null; stock_status: StockStatus;
  weight_g: number | null; length_mm: number | null; width_mm: number | null; height_mm: number | null;
  shipping_origin: string; delivery_min_days: number | null; delivery_max_days: number | null;
  return_policy: string; featured: boolean; images: { id: string }[]; status: ProductStatus; review_note: string;
  missing: string[]; in_shop: boolean; hidden_because: string[]; can_delete: boolean; version: number;
};

type Tag = { label: string; tone: BadgeTone };
export const PRODUCT_LABEL: Record<ProductStatus, Tag> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted: { label: "Waiting for approval", tone: "warning" },
  changes: { label: "Needs a change", tone: "danger" },
  approved: { label: "Approved", tone: "success" },
  archived: { label: "Archived", tone: "neutral" },
};
export const SUPPLIER_LABEL: Record<SupplierStatus, Tag> = {
  pending: { label: "Waiting for approval", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Declined", tone: "neutral" },
  suspended: { label: "Suspended", tone: "danger" },
};
export const STOCK_LABEL: Record<StockStatus, Tag> = {
  in_stock: { label: "In stock", tone: "success" },
  low_stock: { label: "Low stock", tone: "warning" },
  out_of_stock: { label: "Out of stock", tone: "danger" },
};
export const OWNERSHIP_LABEL: Record<Ownership, string> = {
  foundation: "Our own product",
  local: "Local supplier",
  dropship: "Dropshipping supplier",
};
export const FULFILMENT_LABEL: Record<Fulfilment, string> = {
  manual: "We contact them ourselves",
  email: "By email",
  api: "Through their own system",
};

export const errorText = (e: unknown) => {
  const field = e instanceof ApiClientError ? Object.values(e.fields ?? {})[0] : null;
  const text = field ?? (e instanceof Error ? e.message : "Please try again.");
  return text.charAt(0).toUpperCase() + text.slice(1);
};
export const photoUrl = (productId: string, imageId: string) =>
  `/api/v1/admin/marketplace/products/${productId}/images/${imageId}`;

/** Loads one address and keeps the last good answer while it reloads. */
export function useShop<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let current = true; // a slow, older answer must not replace a newer one
    api<T>(`/admin/marketplace${path}`)
      .then((d) => {
        if (!current) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [path, turn]);
  return { data, setData, error, reload: useCallback(() => setTurn((t) => t + 1), []) };
}

export const Fields = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 14px;
  align-items: start;
`;
export const Chips = styled.div`
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: none;
  > * {
    flex: none;
  }
`;
export const Check = styled.label`
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  font-size: 15px;
  color: var(--am-ink);
  input {
    flex: none;
    width: 22px;
    height: 22px;
    accent-color: var(--am-brand-600);
  }
`;
export const Thumb = styled.span`
  flex: none;
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  overflow: hidden;
  border-radius: 14px;
  background: var(--am-bg-soft);
  color: var(--am-ink-subtle);
  font-size: 24px;
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;
/** A link that looks like the kit's button. */
export const LinkButton = styled(NextLink)<{ $quiet?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 18px;
  border-radius: var(--am-radius-pill);
  background: ${({ $quiet }) => ($quiet ? "var(--am-brand-50)" : "var(--am-brand-600)")};
  color: ${({ $quiet }) => ($quiet ? "var(--am-brand-600)" : "#fff")};
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;
