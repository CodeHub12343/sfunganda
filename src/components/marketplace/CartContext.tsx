"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// The cart remembers only what was chosen. Names, prices and stock are always
// asked from the shop, so a cart kept for weeks never shows an old price.

export type CartItem = { product_id: string; variant_id: string | null; quantity: number; name: string };

type CartCtx = {
  items: CartItem[];
  /** False until the saved cart has been read. */
  ready: boolean;
  count: number;
  add: (item: CartItem) => void;
  /** A quantity of 0 removes the item. */
  update: (product_id: string, variant_id: string | null, quantity: number) => void;
};

const Ctx = createContext<CartCtx | null>(null);
const STORAGE_KEY = "sfu_cart_v2";
export const MAX_LINES = 50;
const MAX_QUANTITY = 999;

function loadCart(): CartItem[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return (saved as CartItem[])
      .filter((i) => i && /^[a-f0-9]{24}$/.test(i.product_id) && Number.isInteger(i.quantity) && i.quantity > 0)
      .slice(0, MAX_LINES);
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setItems(loadCart());
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Private browsing may refuse; the cart then lasts for this visit.
    }
  }, [items, ready]);

  const add = useCallback((item: CartItem) => {
    setItems((prev) => {
      const same = (x: CartItem) => x.product_id === item.product_id && x.variant_id === item.variant_id;
      return prev.some(same)
        ? prev.map((x) => (same(x) ? { ...x, quantity: Math.min(MAX_QUANTITY, x.quantity + item.quantity) } : x))
        : [...prev, item].slice(-MAX_LINES);
    });
  }, []);
  const update = useCallback((product_id: string, variant_id: string | null, quantity: number) => {
    setItems((prev) =>
      prev.flatMap((x) =>
        x.product_id !== product_id || x.variant_id !== variant_id ? [x] : quantity > 0 ? [{ ...x, quantity: Math.min(MAX_QUANTITY, quantity) }] : []
      )
    );
  }, []);

  const count = useMemo(() => items.reduce((n, i) => n + i.quantity, 0), [items]);
  const value = useMemo(() => ({ items, ready, count, add, update }), [items, ready, count, add, update]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
