import type { Metadata } from "next";
import { cache } from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import type { ShopProduct } from "@/components/marketplace/shop";
import { ApiClientError, api } from "@/lib/api";
import { ProductView } from "./ProductView";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };
const find = cache(async (slug: string): Promise<ShopProduct | "missing" | "failed"> => {
  try {
    return await api<ShopProduct>(`/public/marketplace/products/${encodeURIComponent(slug)}`);
  } catch (e) {
    return e instanceof ApiClientError && (e.code === "not_found" || e.code === "bad_request") ? "missing" : "failed";
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find((await params).slug);
  if (typeof p === "string") return { title: "Marketplace", robots: { index: false } };
  const description = p.summary || p.description.slice(0, 160);
  return {
    title: `${p.name} | Marketplace`,
    description,
    alternates: { canonical: `/marketplace/${p.slug}` },
    openGraph: { title: p.name, description, url: `/marketplace/${p.slug}`, images: p.images.slice(0, 1) },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await find((await params).slug);
  return (
    <>
      <Navbar />
      <ProductView product={product} />
      <Footer />
    </>
  );
}
