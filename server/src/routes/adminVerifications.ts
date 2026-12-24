import { Router, type Request } from "express";
import { requireAuth, requireMfa } from "@/middleware/authMiddleware.js";
import { asyncHandler, auth, parseBody, requestCtx } from "./_shared.js";
import {
  verificationDecisionBody,
  verificationImageKind,
  verificationListQuery,
} from "@shared/schemas/verifications.js";
import {
  decideVerification,
  getVerificationForStaff,
  listVerifications,
  readVerificationImage,
  verificationReady,
} from "@/services/verifications.js";

const router = Router();
router.use(requireAuth, requireMfa);

const id = (req: Request) => String(req.params.id ?? "");

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const q = parseBody(verificationListQuery, req.query);
    const data = await listVerifications(auth(req).actor, q);
    res.json({ data: { ready: verificationReady(), ...data } });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ data: await getVerificationForStaff(auth(req).actor, id(req)) });
  })
);

router.get(
  "/:id/images/:kind",
  asyncHandler(async (req, res) => {
    const { actor, primary_role } = auth(req);
    const kind = parseBody(verificationImageKind, req.params.kind);
    const image = await readVerificationImage(actor, primary_role, id(req), kind, requestCtx(req));
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("Content-Disposition", "inline");
    res.type("image/jpeg").send(image);
  })
);

router.post(
  "/:id/decision",
  asyncHandler(async (req, res) => {
    const { actor, primary_role } = auth(req);
    const body = parseBody(verificationDecisionBody, req.body);
    await decideVerification(actor, primary_role, id(req), body, requestCtx(req));
    res.json({ data: await getVerificationForStaff(actor, id(req)) });
  })
);

export default router;
