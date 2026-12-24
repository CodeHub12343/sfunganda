import type { Metadata } from "next";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ShopFront } from "./ShopFront";

export const metadata: Metadata = {
  title: "Marketplace",
  description: "Products from Sarah's Foundation, Ugandan suppliers and trusted partners.",
};

export default function MarketplacePage() {
  return (
    <>
      <Navbar />
      <ShopFront />
      <Footer />
    </>
  );
}
