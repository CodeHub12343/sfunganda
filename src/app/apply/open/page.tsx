import type { Metadata } from "next";
import { OpenApplication } from "@/components/auth/OpenApplication";

export const metadata: Metadata = { title: "Open your application", robots: { index: false } };

export default function OpenApplicationPage() {
  return <OpenApplication />;
}
