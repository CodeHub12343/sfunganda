import { Router, type Request, type Response } from "express";
import { requireAuth, requireMfa } from "@/middleware/authMiddleware.js";
import { reasonBody } from "@shared/schemas/funding.js";
import {
  assessmentBody,
  assessmentDecisionBody,
  contributionBody,
  passedOnBody,
  receivedBody,
  rulesBody,
} from "@shared/schemas/payForward.js";
import type { Person } from "@/services/partners.js";
import * as pay from "@/services/payForward.js";
import { asyncHandler, auth, parseBody, requestCtx } from "./_shared.js";

const router = Router();
router.use(requireAuth, requireMfa);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, private");
  next();
});

type Params = { home: string; id: string };
type Run = (who: Person, p: Params, req: Request) => Promise<unknown>;
const personOf = (req: Request): Person => {
  const { actor, primary_role } = auth(req);
  return { actor, primary_role, ctx: requestCtx(req) };
};
/** Changes the rules, then returns the whole picture. */
const ruling = (run: Run) =>
  asyncHandler(async (req: Request, res: Response) => {
    await run(personOf(req), req.params as unknown as Params, req);
    res.json({ data: await pay.payForwardList(auth(req).actor) });
  });
/** Runs one step for a home, then returns that home as it now stands. */
const action = (run: Run) =>
  asyncHandler(async (req: Request, res: Response) => {
    const p = req.params as unknown as Params;
    await run(personOf(req), p, req);
    res.json({ data: await pay.staffPayForward(auth(req).actor, p.home) });
  });

router.get("/", ruling(async () => undefined));
router.post("/rules", ruling((w, _p, r) => pay.proposeRules(w, parseBody(rulesBody, r.body))));
router.post("/rules/:id/confirm", ruling((w, p) => pay.confirmRules(w, p.id)));

router.get("/homes/:home", action(async () => undefined));
router.post("/homes/:home/reviews", action((w, p, r) => pay.createAssessment(w, p.home, parseBody(assessmentBody, r.body))));
router.post("/homes/:home/reviews/:id/decision", action((w, p, r) =>
  pay.decideAssessment(w, p.home, p.id, parseBody(assessmentDecisionBody, r.body))));
router.post("/homes/:home/gifts", action((w, p, r) => pay.proposeGift(w, p.home, parseBody(contributionBody, r.body))));
router.post("/homes/:home/gifts/:id/approve", action((w, p) => pay.approveGift(w, p.home, p.id)));
router.post("/homes/:home/gifts/:id/refuse", action((w, p, r) => pay.refuseGift(w, p.home, p.id, parseBody(reasonBody, r.body).reason)));
router.post("/homes/:home/gifts/:id/received", action((w, p, r) => pay.recordReceived(w, p.home, p.id, parseBody(receivedBody, r.body))));
router.post("/homes/:home/gifts/:id/clear", action((w, p) => pay.clearGift(w, p.home, p.id)));
router.post("/homes/:home/gifts/:id/passed-on", action((w, p, r) => pay.recordPassedOn(w, p.home, p.id, parseBody(passedOnBody, r.body))));
router.post("/homes/:home/gifts/:id/undo", action((w, p, r) => pay.undoGift(w, p.home, p.id, parseBody(reasonBody, r.body).reason)));

export default router;
