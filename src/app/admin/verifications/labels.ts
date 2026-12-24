import type { BadgeTone } from "@/components/admin-mobile";

export const RESULT_LABEL: Record<string, { label: string; tone: BadgeTone }> = {
  processing: { label: "Needs review", tone: "warning" },
  verified: { label: "Verified", tone: "success" },
  retake: { label: "New photos asked", tone: "info" },
  failed: { label: "Declined", tone: "danger" },
  pending: { label: "Not sent yet", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
};
