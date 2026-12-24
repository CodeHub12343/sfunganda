import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { api } from "@/lib/api";
import { Gallery, type GalleryPhoto } from "./Gallery";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gallery",
  description: "Photographs from our work in Uganda, reviewed by our team before they are published.",
};

export default async function GalleryPage() {
  let photos: GalleryPhoto[] = [];
  try {
    photos = await api<GalleryPhoto[]>("/photos");
  } catch {
    photos = [];
  }
  return (
    <>
      <Navbar />
      <main>
        <Gallery photos={photos} />
      </main>
      <Footer />
    </>
  );
}
