import { Router, type Request, type Response } from "express";
import { requireAuth, requireMfa } from "@/middleware/authMiddleware.js";
import { asyncHandler, auth, parseBody, requestCtx } from "./_shared.js";
import {
  applicationDecisionBody,
  applicationListQuery,
  orgCheckBody,
  orgCheckKey,
  orgVerifiedBody,
  publishBody,
  staffNoteBody,
  unpublishBody,
} from "@shared/schemas/applications.js";
import { listApplications } from "@/services/applications.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import { readDocument } from "@/services/applicationDocuments.js";
import {
  addStaffNote,
  applicationDetail,
  decideApplication,
  publishApplication,
  recordOrgCheck,
  setOrgVerified,
  unpublishApplication,
  type Staff,
} from "@/services/applicationReview.js";
import { AppError } from "@/util/errors.js";

const router = Router();
router.use(requireAuth, requireMfa);

/** Route params are `string | string[] | undefined` under the strict config. */
function param(req: Request, name: string): string {
  const v = (req.params as Record<string, unknown>)[name];
  if (typeof v !== "string" || v === "") throw new AppError("bad_request", `missing ${name}`);
  return v;
}

/**
 * Staff list view. Deliberately narrower than the stored document: a reviewer
 * browsing the queue has no reason to receive every welfare narrative, so the
 * list carries only what the table renders. The detail route returns the rest.
 */
function listRow(doc: OrphanageApplicationDoc) {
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
  "/:id",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ data: await applicationDetail(auth(req).actor, param(req, "id")) });
  })
);

router.get(
  "/:id/documents/:documentId",
  asyncHandler(async (req, res) => {
    const { actor, primary_role } = auth(req);
    const { body, document } = await readDocument(
      actor,
      primary_role,
      param(req, "id"),
      param(req, "documentId"),
      requestCtx(req)
    );
    res.setHeader("Cache-Control", "no-store, private");
    res.attachment(document.filename);
    res.type(document.mime).send(body);
  })
);

/** Runs one staff action, then returns the application as it now stands. */
const action = (run: (staff: Staff, id: string, req: Request) => Promise<void>) =>
  asyncHandler(async (req: Request, res: Response) => {
    const { actor, primary_role } = auth(req);
    const id = param(req, "id");
    await run({ actor, primary_role, ctx: requestCtx(req) }, id, req);
    res.json({ data: await applicationDetail(actor, id) });
  });

router.post(
  "/:id/decision",
  action((staff, id, req) => decideApplication(staff, id, parseBody(applicationDecisionBody, req.body)))
);
router.put(
  "/:id/org-checks/:key",
  action((staff, id, req) =>
    recordOrgCheck(staff, id, parseBody(orgCheckKey, req.params.key), parseBody(orgCheckBody, req.body))
  )
);
router.post(
  "/:id/org-verified",
  action((staff, id, req) => setOrgVerified(staff, id, parseBody(orgVerifiedBody, req.body)))
);
router.post(
  "/:id/publish",
  action((staff, id, req) => publishApplication(staff, id, parseBody(publishBody, req.body)))
);
router.post(
  "/:id/unpublish",
  action((staff, id, req) => unpublishApplication(staff, id, parseBody(unpublishBody, req.body)))
);
router.post(
  "/:id/notes",
  action((staff, id, req) => addStaffNote(staff, id, parseBody(staffNoteBody, req.body).note))
);

export default router;
