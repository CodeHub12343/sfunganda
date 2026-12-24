import { z } from "zod";
import { email, nonEmpty, objectId } from "./common.js";

// =============================================================================
// Self-sustainability programme — orphanage application.
//
// Every section is optional while the application is a draft, so an applicant
// can save and come back. Submission is checked against `submittableApplication`
// below, which demands the required fields in one pass. This split is
// deliberate: a half-finished draft must never be rejected on save.
// =============================================================================

export const APPLICATION_STATUSES = [
  "draft",
  "submitted",
  "identity_verification_pending",
  "identity_verified",
  "org_verification_pending",
  "under_review",
  "additional_info_required",
  "approved",
  "awaiting_funding",
  "funding_allocated",
  "development_active",
  "completed",
  "rejected",
  "withdrawn",
] as const;
export const applicationStatus = z.enum(APPLICATION_STATUSES);
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const PROJECT_CATEGORIES = [
  "Agriculture",
  "Poultry & livestock",
  "Small business",
  "Food production",
  "Crafts & manufacturing",
  "Other",
] as const;
export const projectCategory = z.enum(PROJECT_CATEGORIES);

export const ID_DOCUMENT_TYPES = ["Passport", "National ID", "Driving licence"] as const;
export const idDocumentType = z.enum(ID_DOCUMENT_TYPES);

export const DOCUMENT_KINDS = [
  "registration",
  "safeguarding",
  "facilities",
  "operations",
  "financials",
  "business_plan",
  "other",
] as const;
export const documentKind = z.enum(DOCUMENT_KINDS);
export type DocumentKind = z.infer<typeof documentKind>;
export const MAX_DOCUMENTS = 30;
/** Hosting proxies commonly refuse request bodies over 4 MB. */
export const MAX_DOCUMENT_BYTES = 4_000_000;

/** What staff confirm before an organisation counts as verified. */
export const ORG_CHECKS = [
  "registration_number",
  "registration_document",
  "address",
  "contact_call",
  "safeguarding",
] as const;
export const orgCheckKey = z.enum(ORG_CHECKS);
export type OrgCheckKey = z.infer<typeof orgCheckKey>;

/** Money is carried in whole USD cents so no float ever reaches the ledger. */
const usdCents = z.number().int().min(0).max(1_000_000_000);
const optText = (max: number) => z.string().max(max).trim().optional().nullable();

export const organisationSection = z.object({
  name: optText(200),
  country: optText(80),
  region: optText(120),
  address: optText(500),
  registration_number: optText(80),
  established_year: z.number().int().min(1800).max(2200).optional().nullable(),
  email: email.or(z.literal("")).optional().nullable(),
  phone: optText(32),
  website: z.string().url().max(300).optional().nullable().or(z.literal("")),
  social: optText(200),
});

export const representativeSection = z.object({
  full_name: optText(160),
  role: optText(120),
  email: email.or(z.literal("")).optional().nullable(),
  phone: optText(32),
  id_document_type: idDocumentType.optional().nullable(),
  // Only the last characters are ever stored; see the model.
  id_document_number: optText(64),
});

export const childrenSection = z.object({
  children_supported: z.number().int().min(0).max(100_000).optional().nullable(),
  age_groups: optText(120),
  living_arrangements: optText(4000),
  education: optText(4000),
  healthcare: optText(4000),
  food_and_nutrition: optText(4000),
  welfare_challenges: optText(4000),
});

export const financeSection = z.object({
  funding_sources: optText(4000),
  monthly_expenses_cents: usdCents.optional().nullable(),
  monthly_income_cents: usdCents.optional().nullable(),
  revenue_activities: optText(4000),
  obligations: optText(4000),
  challenges: optText(4000),
});

export const facilitiesSection = z.object({
  land: optText(4000),
  buildings: optText(4000),
  agricultural_resources: optText(4000),
  equipment: optText(4000),
  existing_business: optText(4000),
});

export const planSection = z.object({
  title: optText(200),
  category: projectCategory.optional().nullable(),
  timeline: optText(200),
  opportunity: optText(6000),
  required_resources: optText(4000),
  startup_cents: usdCents.optional().nullable(),
  operating_cents: usdCents.optional().nullable(),
  projected_revenue_cents: usdCents.optional().nullable(),
  jobs_created: z.number().int().min(0).max(100_000).optional().nullable(),
  child_impact: optText(4000),
  long_term_strategy: optText(4000),
});

export const agreementSection = z.object({
  requested_cents: usdCents.optional().nullable(),
  repayment_period: optText(200),
  use_of_funds: optText(4000),
  milestones: optText(4000),
  repayment_plan: optText(4000),
  commits_to_reports: z.boolean().optional(),
  commits_to_programme: z.boolean().optional(),
  commits_to_pay_it_forward: z.boolean().optional(),
  consents_to_public_listing: z.boolean().optional(),
});

/** The body accepted by draft save. Every field is optional. */
export const applicationDraftBody = z.object({
  organisation: organisationSection.partial().optional(),
  representative: representativeSection.partial().optional(),
  children: childrenSection.partial().optional(),
  finance: financeSection.partial().optional(),
  facilities: facilitiesSection.partial().optional(),
  plan: planSection.partial().optional(),
  agreement: agreementSection.partial().optional(),
});
export type ApplicationDraftBody = z.infer<typeof applicationDraftBody>;

/**
 * Checked at submission only. Mirrors the required fields marked in the
 * portal UI; the three programme commitments are mandatory because the
 * agreement is what the review is against. Public-listing consent is not,
 * because it is genuinely optional.
 */
export const submittableApplication = z.object({
  organisation: z.object({
    name: nonEmpty(200),
    country: nonEmpty(80),
    region: nonEmpty(120),
    address: nonEmpty(500),
    registration_number: nonEmpty(80),
    email,
    phone: nonEmpty(32),
  }),
  representative: z.object({
    full_name: nonEmpty(160),
    role: nonEmpty(120),
    email,
    phone: nonEmpty(32),
    id_document_type: idDocumentType,
  }),
  children: z.object({
    children_supported: z.number().int().min(0),
    age_groups: nonEmpty(120),
    living_arrangements: nonEmpty(4000),
    education: nonEmpty(4000),
    healthcare: nonEmpty(4000),
    food_and_nutrition: nonEmpty(4000),
    welfare_challenges: nonEmpty(4000),
  }),
  finance: z.object({
    funding_sources: nonEmpty(4000),
    monthly_expenses_cents: usdCents,
    monthly_income_cents: usdCents,
    challenges: nonEmpty(4000),
  }),
  facilities: z.object({
    land: nonEmpty(4000),
    buildings: nonEmpty(4000),
  }),
  plan: z.object({
    title: nonEmpty(200),
    category: projectCategory,
    timeline: nonEmpty(200),
    opportunity: nonEmpty(6000),
    required_resources: nonEmpty(4000),
    startup_cents: usdCents,
    operating_cents: usdCents,
    projected_revenue_cents: usdCents,
    child_impact: nonEmpty(4000),
    long_term_strategy: nonEmpty(4000),
  }),
  agreement: z.object({
    requested_cents: usdCents,
    use_of_funds: nonEmpty(4000),
    milestones: nonEmpty(4000),
    commits_to_reports: z.literal(true),
    commits_to_programme: z.literal(true),
    commits_to_pay_it_forward: z.literal(true),
  }),
});

/** Start an application — creates the draft and its access claim. */
export const applicationStartBody = z.object({
  organisation_name: nonEmpty(200),
  country: nonEmpty(80),
  representative_email: email,
  representative_name: nonEmpty(160),
  website: z.string().optional(), // honeypot — ignored
});
export type ApplicationStartBody = z.infer<typeof applicationStartBody>;

/** Sent with a submission; on a resubmission it answers the reviewer. */
export const applicationSubmitBody = z.object({
  message: z.string().max(2000).trim().optional(),
});

export const publicListingBody = z.object({ consent: z.boolean() });

/* ───── Admin ───── */

export const ADMIN_DECISIONS = [
  "start_review",
  "request_information",
  "approve",
  "reject",
  "mark_awaiting_funding",
] as const;
export const adminDecision = z.enum(ADMIN_DECISIONS);

export const applicationDecisionBody = z.object({
  decision: adminDecision,
  // Shown to the applicant, so it must be written for them.
  note: z.string().min(1).max(4000).trim(),
  version: z.number().int().min(0),
});
export type ApplicationDecisionBody = z.infer<typeof applicationDecisionBody>;

const version = z.number().int().min(0);

export const orgCheckBody = z.object({
  version,
  passed: z.boolean(),
  note: z.string().max(1000).trim().optional(),
});
export type OrgCheckBody = z.infer<typeof orgCheckBody>;

export const orgVerifiedBody = z.object({ version, verified: z.boolean() });

export const publishBody = z.object({
  version,
  position: z.number().int().min(1).max(10_000).optional(),
});
export const unpublishBody = z.object({ version });
export const staffNoteBody = z.object({ note: z.string().min(1).max(2000).trim() });

export const applicationListQuery = z.object({
  status: applicationStatus.optional(),
  q: z.string().max(120).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const lineupQuery = z.object({
  country: z.string().max(80).optional(),
  category: projectCategory.optional(),
  status: z.enum(["awaiting_funding", "funding_allocated", "development_active"]).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(60).optional(),
});
