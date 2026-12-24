import type { Metadata } from "next";
import { cache } from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import type { ShopCategory } from "@/components/marketplace/shop";
import { api } from "@/lib/api";
import { CategoryView } from "./CategoryView";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };
const find = cache(async (slug: string) => {
  if (slug === "all") return null;
  const all = await api<ShopCategory[]>("/public/marketplace/categories").catch(() => []);
  return all.find((c) => c.slug === slug) ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await find((await params).slug);
  return { title: `${c?.name ?? "All products"} | Marketplace`, description: c?.description || undefined };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  return (
    <>
      <Navbar />
      <CategoryView slug={slug} category={await find(slug)} />
      <Footer />
    </>
  );
}
