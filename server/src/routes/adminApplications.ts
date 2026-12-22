import { Router } from "express";
import { requireAuth, requireMfa } from "@/middleware/authMiddleware.js";
import { asyncHandler, auth, parseBody } from "./_shared.js";
import {
  applicationDecisionBody,
  applicationListQuery,
} from "@shared/schemas/applications.js";
import {
  decideApplication,
  getApplicationForStaff,
  listApplications,
  listVerifications,
} from "@/services/applications.js";
import { isConfigured } from "@/integrations/persona.js";
import { AppError } from "@/util/errors.js";

const router = Router();
router.use(requireAuth, requireMfa);

/** Route params are `string | string[] | undefined` under the strict config. */
function param(req: import("express").Request, name: string): string {
  const v = (req.params as Record<string, unknown>)[name];
  if (typeof v !== "string" || v === "") throw new AppError("bad_request", `missing ${name}`);
  return v;
}

/**
 * Staff list view. Deliberately narrower than the stored document: a reviewer
 * browsing the queue has no reason to receive every welfare narrative, so the
 * list carries only what the table renders. The detail route returns the rest.
 */
function listRow(doc: Awaited<ReturnType<typeof getApplicationForStaff>>) {
  const org = doc.organisation as Record<string, unknown>;
  const plan = doc.plan as Record<string, unknown>;
  const agreement = doc.agreement as Record<string, unknown>;
  return {
    id: doc._id.toString(),
    reference: doc.reference,
    status: doc.status,
    organisation_name: typeof org.name === "string" ? org.name : "",
    country: typeof org.country === "string" ? org.country : "",
    project_title: typeof plan.title === "string" ? plan.title : "",
    project_category: typeof plan.category === "string" ? plan.category : "",
    requested_cents:
      typeof agreement.requested_cents === "number" ? agreement.requested_cents : null,
    identity_verified: doc.identity_verified,
    org_verified: doc.org_verified,
    public_listing: doc.public_listing,
    submitted_at: doc.submitted_at,
    version: doc.version,
  };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { actor } = auth(req);
    const q = applicationListQuery.parse(req.query);
    const { items, total } = await listApplications(actor, q);
    res.json({ data: { items: items.map(listRow), total } });
  })
);

router.get(
  "/verifications",
  asyncHandler(async (req, res) => {
    const { actor } = auth(req);
    const q = applicationListQuery.parse(req.query);
    const items = await listVerifications(actor, {
      result: q.status,
      q: q.q,
      limit: q.limit,
    });
    res.json({
      data: {
        persona_configured: isConfigured(),
        items: items.map((v) => ({
          inquiry_id: v.inquiry_id,
          application_id: v.application_id.toString(),
          person_name: v.person_name,
          result: v.result,
          provider_status: v.provider_status,
          provider_reason: v.provider_reason,
          started_at: v.started_at,
          updated_at: v.updated_at,
        })),
      },
    });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { actor } = auth(req);
    const doc = await getApplicationForStaff(actor, param(req, "id"));
    res.json({
      data: {
        ...listRow(doc),
        organisation: doc.organisation,
        representative: doc.representative,
        children: doc.children,
        finance: doc.finance,
        facilities: doc.facilities,
        plan: doc.plan,
        agreement: doc.agreement,
        documents: doc.documents,
        events: doc.events,
      },
    });
  })
);

router.post(
  "/:id/decision",
  asyncHandler(async (req, res) => {
    const { actor } = auth(req);
    const body = parseBody(applicationDecisionBody, req.body);
    const doc = await decideApplication(actor, param(req, "id"), body);
    res.json({ data: listRow(doc) });
  })
);

export default router;
