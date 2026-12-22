"use client";

import { api } from "./api";

// =============================================================================
// Applicant-side client for the self-sustainability application portal.
//
// An applicant is not a platform user, so they hold a bearer token instead of
// a session. It is issued once when the application is started and kept in
// localStorage — losing it means the application has to be recovered through
// the contact email, which is why the portal shows the reference prominently.
// =============================================================================

const TOKEN_KEY = "sfu_application_token";
const REF_KEY = "sfu_application_ref";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getReference(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REF_KEY);
}

export function storeCredentials(token: string, reference: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(REF_KEY, reference);
}

export function clearCredentials(): void {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(REF_KEY);
}

function authed(): Record<string, string> {
  const token = getToken();
  if (!token) throw new Error("no application in progress");
  return { authorization: `Bearer ${token}` };
}

export type ApplicationSections = {
  organisation: Record<string, unknown>;
  representative: Record<string, unknown>;
  children: Record<string, unknown>;
  finance: Record<string, unknown>;
  facilities: Record<string, unknown>;
  plan: Record<string, unknown>;
  agreement: Record<string, unknown>;
};

export type ApplicationView = ApplicationSections & {
  reference: string;
  status: string;
  version: number;
  documents: Array<{ kind: string; filename: string; byte_size: number; uploaded_at: string }>;
  identity_verified: boolean;
  org_verified: boolean;
  submitted_at: string | null;
  updates: Array<{ at: string; action: string; note: string | null }>;
  blockers: { fields: Record<string, string>; identity_outstanding: boolean };
};

export type VerificationView = {
  state:
    | "unconfigured"
    | "not_started"
    | "pending"
    | "processing"
    | "verified"
    | "failed"
    | "expired";
  inquiry_id?: string;
  checked_at?: string;
  session_url?: string;
};

export async function startApplication(input: {
  organisation_name: string;
  country: string;
  representative_name: string;
  representative_email: string;
}): Promise<{ reference: string; access_token: string }> {
  const result = await api<{ reference: string; access_token: string }>("/applications", {
    json: input,
  });
  storeCredentials(result.access_token, result.reference);
  return result;
}

export async function loadApplication(): Promise<ApplicationView> {
  return api<ApplicationView>("/applications/me", { headers: authed() });
}

export async function saveSections(
  patch: Partial<ApplicationSections>
): Promise<ApplicationView> {
  return api<ApplicationView>("/applications/me", {
    method: "PATCH",
    json: patch,
    headers: authed(),
  });
}

export async function submitApplication(): Promise<ApplicationView> {
  return api<ApplicationView>("/applications/me/submit", {
    method: "POST",
    json: {},
    headers: authed(),
  });
}

export async function loadVerification(): Promise<VerificationView> {
  return api<VerificationView>("/applications/me/verification", { headers: authed() });
}

export async function startVerification(): Promise<VerificationView> {
  return api<VerificationView>("/applications/me/verification", {
    method: "POST",
    json: {},
    headers: authed(),
  });
}
