import "@/styles/admin-tokens.css";
import type { Metadata } from "next";
import { PartnerShell } from "@/components/partner/PartnerShell";

export const metadata: Metadata = {
  title: "Partner dashboard",
  robots: { index: false, follow: false },
};

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return <PartnerShell>{children}</PartnerShell>;
}
