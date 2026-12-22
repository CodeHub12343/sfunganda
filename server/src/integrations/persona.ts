import crypto from "node:crypto";
import { env } from "@/config/env.js";
import { AppError } from "@/util/errors.js";
import type { VerificationResult } from "@shared/schemas/applications.js";

// =============================================================================
// Persona identity verification.
//
// This module is the only place that talks to Persona. Two rules hold
// throughout:
//   • If credentials are absent the feature is *unconfigured*, not stubbed.
//     `isConfigured()` is false, inquiry creation throws, and callers surface
//     that honestly. There is no development shortcut that marks someone
//     verified, because such a shortcut inevitably reaches production.
//   • Webhook payloads are untrusted until the signature verifies.
// =============================================================================

export function isConfigured(): boolean {
  return Boolean(env.PERSONA_API_KEY && env.PERSONA_TEMPLATE_ID && env.PERSONA_WEBHOOK_SECRET);
}

/** Maps Persona's inquiry status vocabulary onto our own result states. */
export function mapInquiryStatus(status: string): VerificationResult {
  switch (status) {
    case "completed":
    case "approved":
      return "verified";
    case "failed":
    case "declined":
      return "failed";
    case "expired":
      return "expired";
    case "pending":
    case "created":
      return "pending";
    default:
      // "processing", "needs_review" and anything new Persona introduces: we
      // treat as in-flight rather than guessing a terminal state.
      return "processing";
  }
}

export type CreatedInquiry = {
  inquiry_id: string;
  /** One-time URL that hosts the Persona flow for this inquiry. */
  session_url: string;
  template_id: string;
};

/**
 * Creates an inquiry for a named applicant. `reference_id` is our application
 * reference, which Persona echoes back on every webhook so we can correlate
 * without trusting anything else in the payload.
 */
export async function createInquiry(input: {
  reference_id: string;
  name?: string | null;
  email?: string | null;
}): Promise<CreatedInquiry> {
  if (!isConfigured()) {
    throw new AppError(
      "unavailable",
      "identity verification is not configured for this environment"
    );
  }

  const res = await fetch(`${env.PERSONA_API_BASE}/inquiries`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.PERSONA_API_KEY}`,
      "content-type": "application/json",
      "persona-version": "2023-01-05",
    },
    body: JSON.stringify({
      data: {
        attributes: {
          "inquiry-template-id": env.PERSONA_TEMPLATE_ID,
          ...(env.PERSONA_ENVIRONMENT_ID
            ? { "environment-id": env.PERSONA_ENVIRONMENT_ID }
            : {}),
          "reference-id": input.reference_id,
          fields: {
            "name-first": input.name ?? undefined,
            "email-address": input.email ?? undefined,
          },
        },
      },
    }),
  });

  if (!res.ok) {
    // Persona's error body can carry applicant data; it is not forwarded.
    throw new AppError("unavailable", "could not start identity verification");
  }

  const json = (await res.json()) as {
    data?: { id?: string; attributes?: Record<string, unknown> };
  };
  const inquiry_id = json.data?.id;
  if (!inquiry_id) throw new AppError("unavailable", "could not start identity verification");

  const sessionToken = json.data?.attributes?.["session-token"];
  const session_url =
    typeof sessionToken === "string"
      ? `https://withpersona.com/verify?inquiry-id=${encodeURIComponent(inquiry_id)}&session-token=${encodeURIComponent(sessionToken)}`
      : `https://withpersona.com/verify?inquiry-id=${encodeURIComponent(inquiry_id)}`;

  return { inquiry_id, session_url, template_id: env.PERSONA_TEMPLATE_ID! };
}

export type PersonaWebhookEvent = {
  inquiry_id: string;
  reference_id: string | null;
  status: string;
  result: VerificationResult;
  reason: string | null;
  event_at: Date;
};

/**
 * Verifies the `Persona-Signature` header against the raw request body.
 * Persona signs `t=<timestamp>,v1=<hmac>` over `<timestamp>.<raw body>`.
 * Comparison is constant-time, and a stale timestamp is rejected so a captured
 * payload cannot be replayed indefinitely.
 */
export function verifyWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  toleranceSeconds = 300
): boolean {
  if (!env.PERSONA_WEBHOOK_SECRET || !signatureHeader) return false;

  const parts = Object.fromEntries(
    signatureHeader
      .split(",")
      .map((p) => p.trim().split("="))
      .filter((kv): kv is [string, string] => kv.length === 2)
  );
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;

  const ts = Number(t);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) return false;

  const body = typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
  const expected = crypto
    .createHmac("sha256", env.PERSONA_WEBHOOK_SECRET)
    .update(`${t}.${body}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(v1, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Extracts the fields we act on. Anything else in the payload is ignored. */
export function parseWebhookEvent(payload: unknown): PersonaWebhookEvent | null {
  const root = payload as
    | {
        data?: {
          attributes?: {
            name?: string;
            "created-at"?: string;
            payload?: {
              data?: {
                id?: string;
                attributes?: Record<string, unknown>;
              };
            };
          };
        };
      }
    | undefined;

  const inner = root?.data?.attributes?.payload?.data;
  const inquiry_id = inner?.id;
  if (typeof inquiry_id !== "string") return null;

  const attrs = inner?.attributes ?? {};
  const status = typeof attrs.status === "string" ? attrs.status : "";
  if (status === "") return null;

  const createdAt = root?.data?.attributes?.["created-at"];
  const event_at = createdAt ? new Date(createdAt) : new Date();

  return {
    inquiry_id,
    reference_id:
      typeof attrs["reference-id"] === "string" ? (attrs["reference-id"] as string) : null,
    status,
    result: mapInquiryStatus(status),
    reason:
      typeof attrs["decline-reason"] === "string" ? (attrs["decline-reason"] as string) : null,
    event_at: Number.isNaN(event_at.getTime()) ? new Date() : event_at,
  };
}
