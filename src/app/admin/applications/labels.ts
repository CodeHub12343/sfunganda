import type { BadgeTone } from "@/components/admin-mobile";

export const STATUS_LABEL: Record<string, { label: string; tone: BadgeTone }> = {
  submitted: { label: "New", tone: "warning" },
  identity_verification_pending: { label: "Identity check pending", tone: "warning" },
  identity_verified: { label: "Identity verified", tone: "info" },
  org_verification_pending: { label: "Organisation check pending", tone: "warning" },
  under_review: { label: "Under review", tone: "info" },
  additional_info_required: { label: "Waiting for applicant", tone: "neutral" },
  approved: { label: "Approved", tone: "success" },
  awaiting_funding: { label: "Awaiting funding", tone: "success" },
  funding_allocated: { label: "Funding allocated", tone: "success" },
  development_active: { label: "Active", tone: "success" },
  completed: { label: "Completed", tone: "success" },
  rejected: { label: "Declined", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};

type Decision = { label: string; title: string; hint: string; message: string; danger?: boolean };

export const DECISIONS: Record<string, Decision> = {
  start_review: {
    label: "Start review",
    title: "Start reviewing this application?",
    hint: "Once you start, another founder or director must make the final decision.",
    message: "Our team has started reviewing your application.",
  },
  request_information: {
    label: "Ask for more information",
    title: "What do you need from the applicant?",
    hint: "The application opens again so they can change it and send it back.",
    message: "",
  },
  approve: {
    label: "Approve application",
    title: "Approve this application?",
    hint: "This accepts the home into the programme. It does not release any money.",
    message: "Your application has been approved. We will contact you about the next step.",
  },
  mark_awaiting_funding: {
    label: "Move to awaiting funding",
    title: "Move to awaiting funding?",
    hint: "The home can be shown in the public lineup after this.",
    message: "Your home is now in line for funding.",
  },
  reject: {
    label: "Decline application",
    title: "Decline this application?",
    hint: "This closes the application and cannot be undone.",
    message: "",
    danger: true,
  },
};

export const ORG_CHECKS: [key: string, label: string, help: string][] = [
  ["registration_number", "Registration number is real", "Look it up in the official register of that country."],
  ["registration_document", "Registration document matches", "Name, number and dates agree with the application."],
  ["address", "Address exists", "Confirm on a map, by photos or by a local contact."],
  ["contact_call", "We spoke to them", "Call a number you found yourself, not only the one they gave."],
  ["safeguarding", "Children are kept safe", "They have a safeguarding policy and people responsible for it."],
];

export const DOCUMENT_LABEL: Record<string, string> = {
  registration: "Registration",
  safeguarding: "Child safeguarding policy",
  facilities: "Photos of the home",
  operations: "Photos of current work",
  financials: "Financial records",
  business_plan: "Business plan",
  other: "Other",
};

export const EVENT_LABEL: Record<string, string> = {
  created: "Application started",
  submitted: "Application sent",
  resubmitted: "Applicant replied and sent it again",
  start_review: "Review started",
  request_information: "More information requested",
  approve: "Approved",
  reject: "Declined",
  mark_awaiting_funding: "Moved to awaiting funding",
  identity_verified: "Identity verified",
  identity_retake: "New identity photos requested",
  identity_failed: "Identity check declined",
  org_check_passed: "Organisation check passed",
  org_check_failed: "Organisation check not passed",
  org_verified: "Organisation verified",
  org_unverified: "Organisation verification removed",
  published: "Added to the public lineup",
  lineup_moved: "Lineup position changed",
  unpublished: "Removed from the public lineup",
  listing_allowed: "Applicant allowed public listing",
  listing_withdrawn: "Applicant withdrew public listing",
  staff_note: "Staff note",
};

export const SECTIONS: [key: string, title: string, fields: [key: string, label: string][]][] = [
  ["organisation", "Organisation", [
    ["name", "Name"], ["country", "Country"], ["region", "Region"], ["address", "Address"],
    ["registration_number", "Registration number"], ["established_year", "Established"],
    ["email", "Email"], ["phone", "Phone"], ["website", "Website"], ["social", "Social media"],
  ]],
  ["representative", "Representative", [
    ["full_name", "Full name"], ["role", "Role"], ["email", "Email"], ["phone", "Phone"],
    ["id_document_type", "ID type"], ["id_document_number", "ID number"],
  ]],
  ["children", "Children and welfare", [
    ["children_supported", "Children supported"], ["age_groups", "Age groups"],
    ["living_arrangements", "Living arrangements"], ["education", "Education"],
    ["healthcare", "Healthcare"], ["food_and_nutrition", "Food"], ["welfare_challenges", "Challenges"],
  ]],
  ["finance", "Finances", [
    ["funding_sources", "Funding sources"], ["monthly_income_cents", "Monthly income"],
    ["monthly_expenses_cents", "Monthly expenses"], ["revenue_activities", "Income activities"],
    ["obligations", "Debts and obligations"], ["challenges", "Challenges"],
  ]],
  ["facilities", "Facilities", [
    ["land", "Land"], ["buildings", "Buildings"], ["agricultural_resources", "Farm resources"],
    ["equipment", "Equipment"], ["existing_business", "Existing business"],
  ]],
  ["plan", "Development plan", [
    ["title", "Project"], ["category", "Category"], ["timeline", "Timeline"],
    ["opportunity", "Opportunity"], ["required_resources", "Resources needed"],
    ["startup_cents", "Start-up cost"], ["operating_cents", "Running cost"],
    ["projected_revenue_cents", "Expected income"], ["jobs_created", "Jobs created"],
    ["child_impact", "Impact on children"], ["long_term_strategy", "Long-term strategy"],
  ]],
  ["agreement", "Funding request", [
    ["requested_cents", "Amount requested"], ["use_of_funds", "Use of funds"],
    ["milestones", "Milestones"], ["repayment_period", "Repayment period proposed"],
    ["repayment_plan", "Repayment proposed"], ["commits_to_reports", "Agrees to report"],
    ["commits_to_programme", "Agrees to the programme"],
    ["commits_to_pay_it_forward", "Agrees to pay it forward"],
    ["consents_to_public_listing", "Agrees to be shown publicly"],
  ]],
];
