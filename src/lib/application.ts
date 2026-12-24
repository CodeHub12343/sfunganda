"use client";

import { api } from "./api";

// =============================================================================
// Applicant-side client for the self-sustainability application portal.
//
// An applicant is not a platform user, so they hold a bearer token instead of
// a session. It is issued once when the application is started and kept in
// localStorage. On another device, or when it is lost, the contact email can get
// a one-time link that gives that device a token of its own.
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

export type ApplicationDocument = {
  id: string;
  kind: string;
  filename: string;
  byte_size: number;
  uploaded_at: string;
};

export type ApplicationView = ApplicationSections & {
  reference: string;
  status: string;
  version: number;
  documents: ApplicationDocument[];
  identity_verified: boolean;
  org_verified: boolean;
  submitted_at: string | null;
  public_slug: string | null;
  updates: Array<{ at: string; action: string; note: string | null }>;
  blockers: { fields: Record<string, string>; identity_outstanding: boolean };
};

export type PhotoKind = "id_front" | "id_back" | "selfie_front" | "selfie_left" | "selfie_right";

export type VerificationView = {
  state:
    | "unconfigured"
    | "not_started"
    | "pending"
    | "processing"
    | "retake"
    | "verified"
    | "failed"
    | "expired";
  inquiry_id?: string;
  checked_at?: string;
  document_type?: string;
  document_country?: string;
  required?: PhotoKind[];
  captured?: PhotoKind[];
  message?: string | null;
  attempts_left?: number;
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

export async function openApplicationLink(token: string, sign_out_others: boolean): Promise<void> {
  const r = await api<{ reference: string; access_token: string }>("/applications/link/open", {
    json: { token, sign_out_others },
  });
  storeCredentials(r.access_token, r.reference);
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

/** `message` answers the reviewer when more information was requested. */
export async function submitApplication(message?: string): Promise<ApplicationView> {
  return api<ApplicationView>("/applications/me/submit", {
    json: { message: message || undefined },
    headers: authed(),
  });
}

export async function uploadDocument(
  kind: string,
  file: Blob,
  filename: string
): Promise<ApplicationView> {
  return api<ApplicationView>(`/applications/me/documents/${kind}`, {
    method: "POST",
    body: file,
    headers: {
      ...authed(),
      "content-type": "application/octet-stream",
      "x-file-name": encodeURIComponent(filename),
    },
  });
}

export async function removeDocument(id: string): Promise<ApplicationView> {
  return api<ApplicationView>(`/applications/me/documents/${id}`, {
    method: "DELETE",
    headers: authed(),
  });
}

export async function setPublicListing(consent: boolean): Promise<ApplicationView> {
  return api<ApplicationView>("/applications/me/public-listing", {
    method: "PUT",
    json: { consent },
    headers: authed(),
  });
}

export async function loadVerification(): Promise<VerificationView> {
  return api<VerificationView>("/applications/me/verification", { headers: authed() });
}

export async function startVerification(input: {
  consent: boolean;
  document_type: string;
  document_country: string;
  date_of_birth: string;
}): Promise<VerificationView> {
  return api<VerificationView>("/applications/me/verification", { json: input, headers: authed() });
}

export async function uploadVerificationPhoto(
  kind: PhotoKind,
  photo: Blob,
  source: "camera" | "upload"
): Promise<VerificationView> {
  return api<VerificationView>(`/applications/me/verification/images/${kind}?source=${source}`, {
    method: "PUT",
    body: photo,
    headers: { ...authed(), "content-type": "image/jpeg" },
  });
}

export async function submitVerification(): Promise<VerificationView> {
  return api<VerificationView>("/applications/me/verification/submit", {
    json: {},
    headers: authed(),
  });
}
