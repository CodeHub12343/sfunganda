import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PublicPageHero } from "@/components/layout/PublicPageHero";
import { ActivitiesView } from "./ActivitiesView";

export const metadata: Metadata = {
  title: "Activities — Sarah's Foundation",
  description:
    "The weekly rhythms at Sarah's Foundation Uganda — meals, schooling, healthcare, counseling, worship, farming, play and life-skills — the routines that make a home.",
};

export default function ActivitiesPage() {
  return (
    <>
      <Navbar />
      <main>
        <PublicPageHero
          eyebrow="Daily care"
          title="What the children actually do each week"
          description="Not promises — the real routines that fill a child's week here. Each activity is on the calendar because it works, and your giving keeps it there."
        />
        <ActivitiesView />
      </main>
      <Footer />
    </>
  );
}
