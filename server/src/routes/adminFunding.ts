import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireMfa } from "@/middleware/authMiddleware.js";
import { nonEmpty } from "@shared/schemas/common.js";
import {
  agreementBody,
  pauseDecisionBody,
  reasonBody,
  recordBody,
  releaseBody,
  repaymentBody,
  takeUpBody,
} from "@shared/schemas/funding.js";
import * as funding from "@/services/funding.js";
import type { Person } from "@/services/partners.js";
import { asyncHandler, auth, parseBody, requestCtx } from "./_shared.js";

const router = Router();
router.use(requireAuth, requireMfa);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, private");
  next();
});

const version = z.object({ version: z.number().int().min(0) });
const offer = version.extend({ full_name: nonEmpty(160) });

type Params = { home: string; id: string; item: string };
/** Runs one staff action, then returns the home's funding as it now stands. */
const action = (run: (who: Person, p: Params, req: Request) => Promise<unknown>) =>
  asyncHandler(async (req: Request, res: Response) => {
    const { actor, primary_role } = auth(req);
    const p = req.params as unknown as Params;
    await run({ actor, primary_role, ctx: requestCtx(req) }, p, req);
    res.json({ data: await funding.staffFunding(actor, p.home) });
  });

router.get("/", asyncHandler(async (req, res) => {
  res.json({ data: await funding.fundingList(auth(req).actor) });
}));
router.get("/:home", action(async () => undefined));
router.post("/:home/agreements", action((w, p, r) => funding.createAgreement(w, p.home, parseBody(agreementBody, r.body))));
router.put("/:home/agreements/:id", action((w, p, r) =>
  funding.editAgreement(w, p.home, p.id, parseBody(version, r.body).version, parseBody(agreementBody, r.body))));
router.post("/:home/agreements/:id/offer", action((w, p, r) => funding.offerAgreement(w, p.home, p.id, parseBody(offer, r.body))));
router.post("/:home/agreements/:id/withdraw", action((w, p, r) =>
  funding.withdrawAgreement(w, p.home, p.id, parseBody(reasonBody, r.body).reason)));
router.post("/:home/agreements/:id/releases", action((w, p, r) => funding.requestRelease(w, p.home, p.id, parseBody(releaseBody, r.body))));
router.post("/:home/agreements/:id/repayments", action((w, p, r) => funding.enterRepayment(w, p.home, p.id, parseBody(repaymentBody, r.body))));
router.post("/:home/agreements/:id/movements/:item/take-up", action((w, p, r) =>
  funding.takeUpPayment(w, p.home, p.id, p.item, parseBody(takeUpBody, r.body))));
router.post("/:home/agreements/:id/movements/:item/approve", action((w, p) => funding.approveMovement(w, p.home, p.id, p.item)));
router.post("/:home/agreements/:id/movements/:item/reject", action((w, p, r) =>
  funding.rejectMovement(w, p.home, p.id, p.item, parseBody(reasonBody, r.body).reason)));
router.post("/:home/agreements/:id/movements/:item/record", action((w, p, r) =>
  funding.recordMovement(w, p.home, p.id, p.item, parseBody(recordBody, r.body))));
router.post("/:home/agreements/:id/movements/:item/reverse", action((w, p, r) =>
  funding.reverseMovement(w, p.home, p.id, p.item, parseBody(reasonBody, r.body).reason)));
router.post("/:home/agreements/:id/pauses/:item", action((w, p, r) =>
  funding.decidePause(w, p.home, p.id, p.item, parseBody(pauseDecisionBody, r.body))));

export default router;
