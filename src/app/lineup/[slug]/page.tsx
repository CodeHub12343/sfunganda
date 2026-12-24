import type { Metadata } from "next";
import { api } from "@/lib/api";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ApplicantProfile, type PublicApplicant } from "./ApplicantProfile";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Applicant profile — Sarah's Foundation",
  description: "A verified orphanage awaiting development funding.",
};

/**
 * Applicant profile. Served from the public projection, which is allow-listed
 * on the API — a profile that is not consented to and published simply does
 * not resolve.
 */
export default async function ApplicantProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let applicant: PublicApplicant | null = null;
  try {
    applicant = await api<PublicApplicant>(
      // Not cached: a home that withdraws its consent disappears at once.
      `/applications/lineup/${encodeURIComponent(slug)}`
    );
  } catch {
    applicant = null;
  }

  return (
    <>
      <Navbar />
      <ApplicantProfile applicant={applicant} />
      <Footer />
    </>
  );
}
