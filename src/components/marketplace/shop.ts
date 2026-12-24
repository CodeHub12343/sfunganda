// What the public shop's API answers with. Amounts are cents.

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export type ShopCategory = { slug: string; name: string; description: string; icon: string; products: number };
export type ShopCard = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  category: { slug: string; name: string } | null;
  currency: string;
  price_cents: number;
  was_cents: number | null;
  stock_status: StockStatus;
  has_options: boolean;
  image: string | null;
};
export type ShopList = { products: ShopCard[]; total: number; page: number; pages: number };
export type ShopProduct = ShopCard & {
  sku: string;
  description: string;
  source: "foundation" | "local" | "dropship";
  images: string[];
  variant_name: string;
  variants: { id: string; label: string; stock_status: StockStatus }[];
  weight_g: number | null;
  shipping_origin: string;
  delivery_min_days: number | null;
  delivery_max_days: number | null;
  return_policy: string;
};
export type CartLine = {
  product_id: string;
  variant_id: string | null;
  available: boolean;
  max_quantity: number;
  quantity: number;
  price_cents: number;
  name: string | null;
  image: string | null;
  variant: string | null;
  slug: string | null;
};

export const price = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
export const STOCK_TEXT: Record<StockStatus, string> = {
  in_stock: "In stock",
  low_stock: "Only a few left",
  out_of_stock: "Out of stock",
};
