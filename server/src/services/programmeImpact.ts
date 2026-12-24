import mongoose from "mongoose";
import {
  FundingMovement,
  LedgerEntry,
  OrphanageApplication,
  Partner,
  PartnerAchievement,
  PartnerReport,
  PayForwardContribution,
  SustainabilityAssessment,
} from "@/models/index.js";
import { env } from "@/config/env.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import { findCountry } from "@/util/countries.js";
import { log } from "@/util/log.js";
import { publicFilter, toPublicApplicant } from "./applications.js";
import { PARTNER_LOAN_PREFIX, PAY_FORWARD_PREFIX } from "./fundingGate.js";

// =============================================================================
// The public impact page of the programme.
//
// Every figure is counted from records when it is asked for. Nothing can be
// typed in. The totals include every active partner home, but anything that
// names a home or its country uses the same rule as the lineup, so a home that
// withdraws its consent disappears here too. Money comes from the ledger, and
// only as a total that no single home's figures can be read from.
// =============================================================================

const MAX_STORIES = 6;
const MAX_LINKS = 200;
/** Below this, a total would tell people what one home borrowed or repaid. */
export const MIN_HOMES_IN_MONEY_TOTAL = 3;

type Id = mongoose.Types.ObjectId;
type Part = { partner_id: Id; transaction_id: Id | null };
const distinct = (parts: { partner_id: Id }[]) => new Set(parts.map((p) => p.partner_id.toString())).size;

/** Money totals from the ledger, or null while it disagrees with our records. */
async function moneyTotals(organization_id: Id) {
  const [movements, gifts] = await Promise.all([
    FundingMovement.find({ organization_id, status: "recorded" }).select("partner_id kind transaction_id").lean(),
    PayForwardContribution.find({ organization_id, status: { $in: ["received", "cleared", "passed_on"] } })
      .select("partner_id status received_cents transaction_out")
      .lean(),
  ]);
  const released: Part[] = movements.filter((m) => m.kind === "release");
  const repaid: Part[] = movements.filter((m) => m.kind === "repayment");
  const passed: Part[] = gifts
    .filter((g) => g.status === "passed_on")
    .map((g) => ({ partner_id: g.partner_id, transaction_id: g.transaction_out }));

  const net = async (prefix: string) => {
    const rows = await LedgerEntry.aggregate<{ _id: string; total: number }>([
      { $match: { organization_id, account: { $regex: `^${prefix}` } } },
      { $group: { _id: "$side", total: { $sum: "$amount_cents" } } },
    ]);
    const side = (s: string) => rows.find((r) => r._id === s)?.total ?? 0;
    return side("debit") - side("credit");
  };
  const booked = async (parts: Part[], prefix: string, side: "debit" | "credit") => {
    const [row] = await LedgerEntry.aggregate<{ total: number }>([
      {
        $match: {
          organization_id,
          side,
          account: { $regex: `^${prefix}` },
          transaction_id: { $in: parts.map((p) => p.transaction_id) },
        },
      },
      { $group: { _id: null, total: { $sum: "$amount_cents" } } },
    ]);
    return row?.total ?? 0;
  };
  const [out, back, onward, owed, held] = await Promise.all([
    booked(released, PARTNER_LOAN_PREFIX, "debit"),
    booked(repaid, PARTNER_LOAN_PREFIX, "credit"),
    booked(passed, PAY_FORWARD_PREFIX, "debit"),
    net(PARTNER_LOAN_PREFIX),
    net(PAY_FORWARD_PREFIX),
  ]);
  const waiting = gifts.filter((g) => g.status !== "passed_on").reduce((n, g) => n + (g.received_cents ?? 0), 0);
  const agrees = out - back === owed && waiting === -held;
  if (!agrees) log.error({ organization_id: organization_id.toString() }, "public money totals withheld: ledger and records disagree");

  const shown = (parts: Part[], cents: number) => {
    const homes = distinct(parts);
    return { homes, cents: homes === 0 || homes >= MIN_HOMES_IN_MONEY_TOTAL ? cents : null };
  };
  return {
    supported: distinct(released),
    money: agrees
      ? {
          currency: env.BASE_CURRENCY,
          minimum_homes: MIN_HOMES_IN_MONEY_TOTAL,
          released: shown(released, out),
          repaid: shown(repaid, back),
          passed_on: shown(passed, onward),
        }
      : null,
  };
}

/** Who helped whom, only where both homes are public now. No amounts. */
async function publicLinks(organization_id: Id, listed: OrphanageApplicationDoc[]) {
  const homes = new Map(listed.map((d) => [d._id.toString(), toPublicApplicant(d)]));
  const gifts = await PayForwardContribution.find({ organization_id, status: "passed_on", recipient_id: { $in: listed.map((d) => d._id) } })
    .select("partner_id recipient_id passed_on")
    .sort({ passed_on: -1, _id: -1 })
    .lean();
  const givers = await Partner.find({ _id: { $in: gifts.map((g) => g.partner_id) } }).select("application_id").lean();
  const giver = new Map(givers.map((p) => [p._id.toString(), p.application_id.toString()]));
  const place = (country: string) => findCountry(country)?.code ?? country.trim();
  const links = new Map<string, object>();
  for (const g of gifts) {
    const from = homes.get(giver.get(g.partner_id.toString()) ?? "");
    const to = homes.get(g.recipient_id.toString());
    if (!from || !to || links.has(`${from.slug}>${to.slug}`)) continue;
    links.set(`${from.slug}>${to.slug}`, {
      from: { slug: from.slug, name: from.name, place: place(from.country) },
      to: { slug: to.slug, name: to.name, place: place(to.country) },
      passed_on: g.passed_on,
    });
  }
  return [...links.values()].slice(0, MAX_LINKS);
}

export async function programmeImpact(organization_id: mongoose.Types.ObjectId) {
  const [partners, applications] = await Promise.all([
    Partner.find({ organization_id, status: "active" }).select("application_id country").lean(),
    OrphanageApplication.find(publicFilter(organization_id)).sort({ queue_position: 1 }).lean(),
  ]);
  const listed = applications as OrphanageApplicationDoc[];

  // The newest approved report of each active home.
  const latest = await PartnerReport.aggregate<{ children: number | null; earned: number | null }>([
    { $match: { organization_id, status: "approved", partner_id: { $in: partners.map((p) => p._id) } } },
    { $sort: { period: -1 } },
    { $group: { _id: "$partner_id", children: { $first: "$data.children_supported" }, earned: { $first: "$data.income_project_cents" } } },
  ]);
  // The newest decided review of each active home.
  const reviews = await SustainabilityAssessment.aggregate<{ status: string }>([
    { $match: { organization_id, status: { $in: ["approved", "declined"] }, partner_id: { $in: partners.map((p) => p._id) } } },
    { $sort: { created_at: -1, _id: -1 } },
    { $group: { _id: "$partner_id", status: { $first: "$status" } } },
  ]);
  const [{ supported, money }, links] = await Promise.all([moneyTotals(organization_id), publicLinks(organization_id, listed)]);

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
      /** Homes that received at least one payment. */
      supported,
      /** Homes whose newest approved report shows income from their project. */
      earning: latest.filter((r) => (r.earned ?? 0) > 0).length,
      self_sustaining: reviews.filter((r) => r.status === "approved").length,
    },
    money,
    links,
    places: [...places.values()].sort((a, b) => b.homes.length - a.homes.length || a.name.localeCompare(b.name)),
    stories: stories.map((s) => {
      const home = homeOfPartner.get(s.partner_id.toString())!;
      return { title: s.title, story: s.story, happened_on: s.happened_on, home: home.name, slug: home.slug, country: countryName(home.country) };
    }),
  };
}
