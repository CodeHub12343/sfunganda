import mongoose from "mongoose";
import { OrphanageApplication, Partner, PartnerAchievement, PartnerReport } from "@/models/index.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import { findCountry } from "@/util/countries.js";
import { publicFilter, toPublicApplicant } from "./applications.js";

// =============================================================================
// The public impact page of the programme.
//
// Every figure is counted from records when it is asked for. Nothing can be
// typed in. The totals include every active partner home, but anything that
// names a home or its country uses the same rule as the lineup, so a home that
// withdraws its consent disappears here too. Money is left out until funding
// opens (Phase 4 of docs/SELF_SUSTAINABILITY_PLAN.md).
// =============================================================================

const MAX_STORIES = 6;

export async function programmeImpact(organization_id: mongoose.Types.ObjectId) {
  const [partners, applications] = await Promise.all([
    Partner.find({ organization_id, status: "active" }).select("application_id country").lean(),
    OrphanageApplication.find(publicFilter(organization_id)).sort({ queue_position: 1 }).lean(),
  ]);
  const listed = applications as OrphanageApplicationDoc[];

  // The newest approved report of each active home.
  const latest = await PartnerReport.aggregate<{ children: number | null }>([
    { $match: { organization_id, status: "approved", partner_id: { $in: partners.map((p) => p._id) } } },
    { $sort: { period: -1 } },
    { $group: { _id: "$partner_id", children: { $first: "$data.children_supported" } } },
  ]);

  const countries = new Set(
    partners.filter((p) => p.country.trim()).map((p) => findCountry(p.country)?.code ?? p.country.trim().toLowerCase())
  );

  const places = new Map<
    string,
    { code: string | null; name: string; lat: number | null; lng: number | null; homes: object[] }
  >();
  const active = new Map(partners.map((p) => [p.application_id.toString(), p._id]));
  for (const doc of listed) {
    const { slug, name, country, project_title, status } = toPublicApplicant(doc);
    const c = findCountry(country);
    const id = c?.code ?? country.trim().toLowerCase();
    const place = places.get(id) ?? {
      code: c?.code ?? null, name: c?.name ?? country.trim(), lat: c?.lat ?? null, lng: c?.lng ?? null, homes: [],
    };
    place.homes.push({ slug, name, project_title, status, partner: active.has(doc._id.toString()) });
    places.set(id, place);
  }

  const homeOfPartner = new Map(
    listed.flatMap((doc) => {
      const partner = active.get(doc._id.toString());
      return partner ? [[partner.toString(), toPublicApplicant(doc)] as const] : [];
    })
  );
  const stories = await PartnerAchievement.find({
    organization_id,
    status: "published",
    partner_id: { $in: [...homeOfPartner.keys()].map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .sort({ happened_on: -1, _id: -1 })
    .limit(MAX_STORIES)
    .lean();

  const countryName = (text: string) => findCountry(text)?.name ?? text.trim();

  return {
    totals: {
      homes: partners.length,
      children: latest.reduce((sum, r) => sum + (r.children ?? 0), 0),
      /** How many homes the children figure comes from. */
      homes_reporting: latest.length,
      countries: countries.size,
      awaiting_funding: listed.filter((d) => d.status === "awaiting_funding").length,
    },
    places: [...places.values()].sort((a, b) => b.homes.length - a.homes.length || a.name.localeCompare(b.name)),
    stories: stories.map((s) => {
      const home = homeOfPartner.get(s.partner_id.toString())!;
      return { title: s.title, story: s.story, happened_on: s.happened_on, home: home.name, slug: home.slug, country: countryName(home.country) };
    }),
  };
}
