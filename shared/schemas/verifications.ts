import { z } from "zod";
import { idDocumentType } from "./applications.js";
import { nonEmpty } from "./common.js";

// =============================================================================
// Identity verification of an authorised representative. The applicant captures
// the evidence; a founder or director reviews it and decides.
// =============================================================================

export const VERIFICATION_RESULTS = [
  "pending", // started, photos not all submitted
  "processing", // submitted, waiting for a reviewer
  "retake", // reviewer asked for new photos
  "verified",
  "failed", // declined by a reviewer
  "expired", // abandoned before submission
] as const;
export const verificationResult = z.enum(VERIFICATION_RESULTS);
export type VerificationResult = (typeof VERIFICATION_RESULTS)[number];

export const VERIFICATION_IMAGE_KINDS = [
  "id_front",
  "id_back",
  "selfie_front",
  "selfie_left",
  "selfie_right",
] as const;
export const verificationImageKind = z.enum(VERIFICATION_IMAGE_KINDS);
export type VerificationImageKind = (typeof VERIFICATION_IMAGE_KINDS)[number];

/** A passport's identity page is one-sided; cards need both sides. */
export function requiredImages(documentType: string): VerificationImageKind[] {
  return VERIFICATION_IMAGE_KINDS.filter((k) => k !== "id_back" || documentType !== "Passport");
}

export const captureSource = z.enum(["camera", "upload"]);
export type CaptureSource = z.infer<typeof captureSource>;

export const verificationStartBody = z.object({
  consent: z.literal(true, { errorMap: () => ({ message: "consent is required" }) }),
  document_type: idDocumentType,
  document_country: nonEmpty(80),
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "enter a valid date")
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return (
        !Number.isNaN(d.getTime()) &&
        d.toISOString().slice(0, 10) === v &&
        d.getUTCFullYear() >= 1900 &&
        d.getTime() < Date.now()
      );
    }, "enter a valid date"),
});
export type VerificationStartBody = z.infer<typeof verificationStartBody>;

/** Every point must be confirmed before a reviewer can approve. */
export const VERIFICATION_CHECKS = [
  "document_genuine",
  "document_in_date",
  "name_matches",
  "birth_date_matches",
  "face_matches",
  "selfies_live",
] as const;
export type VerificationCheck = (typeof VERIFICATION_CHECKS)[number];
export type VerificationChecklist = Record<VerificationCheck, true>;

export const VERIFICATION_REASONS = [
  "photo_unclear",
  "document_cropped",
  "document_expired",
  "document_unsupported",
  "details_mismatch",
  "face_mismatch",
  "selfie_unclear",
  "document_suspect",
  "other",
] as const;
export const verificationReason = z.enum(VERIFICATION_REASONS);

const checklist = z.object(
  Object.fromEntries(VERIFICATION_CHECKS.map((c) => [c, z.literal(true)])) as Record<
    VerificationCheck,
    z.ZodLiteral<true>
  >
);

const decisionBase = {
  version: z.number().int().min(0),
  note: z.string().trim().max(2000).optional(),
};
export const verificationDecisionBody = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approve"), checklist, ...decisionBase }),
  z.object({
    decision: z.literal("retake"),
    reason: verificationReason,
    message: nonEmpty(1000),
    ...decisionBase,
  }),
  z.object({
    decision: z.literal("decline"),
    reason: verificationReason,
    message: nonEmpty(1000),
    ...decisionBase,
  }),
]);
export type VerificationDecisionBody = z.infer<typeof verificationDecisionBody>;

export const verificationListQuery = z.object({
  result: verificationResult.optional(),
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
