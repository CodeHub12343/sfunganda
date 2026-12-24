import { Router, type Request, type Response } from "express";
import { env } from "@/config/env.js";
import { requireAuth, requireMfa } from "@/middleware/authMiddleware.js";
import {
  achievementDecisionBody,
  milestoneBody,
  milestoneCheckBody,
  partnerCreateBody,
  partnerInviteBody,
  partnerStatusBody,
  replyBody,
  reportReviewBody,
  requestStatusBody,
} from "@shared/schemas/partners.js";
import * as partners from "@/services/partners.js";
import type { Staff } from "@/services/applicationReview.js";
import { asyncHandler, auth, parseBody, requestCtx } from "./_shared.js";

const router = Router();
router.use(requireAuth, requireMfa);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, private");
  next();
});

const param = (req: Request, name: string) => String((req.params as Record<string, unknown>)[name] ?? "");
const staffOf = (req: Request): Staff => {
  const { actor, primary_role } = auth(req);
  return { actor, primary_role, ctx: requestCtx(req) };
};

/** Runs one staff action, then returns the home as it now stands. */
const action = (run: (staff: Staff, id: string, req: Request) => Promise<unknown>) =>
  asyncHandler(async (req: Request, res: Response) => {
    const id = param(req, "id");
    await run(staffOf(req), id, req);
    res.json({ data: await partners.partnerDetail(auth(req).actor, id) });
  });

router.get("/", asyncHandler(async (req, res) => {
  res.json({ data: { items: await partners.listPartners(auth(req).actor) } });
}));
router.post("/", asyncHandler(async (req, res) => {
  const id = await partners.createPartner(staffOf(req), parseBody(partnerCreateBody, req.body));
  res.status(201).json({ data: { id } });
}));
router.get("/:id", action(async () => undefined));
router.put("/:id/status", action((s, id, req) => partners.setPartnerActive(s, id, parseBody(partnerStatusBody, req.body).active)));

// The link is shown once, so staff can pass it on themselves if email is slow.
router.post("/:id/logins", asyncHandler(async (req, res) => {
  const { token } = await partners.inviteManager(staffOf(req), param(req, "id"), parseBody(partnerInviteBody, req.body));
  const site = env.PUBLIC_SITE_URL.replace(/\/$/, "");
  res.status(201).json({ data: { link: token ? `${site}/invite/accept/${token}` : null } });
}));
router.delete("/:id/logins/:login", action((s, id, req) => partners.removeManager(s, id, param(req, "login"))));

router.post("/:id/reports/:period/review", action((s, id, req) =>
  partners.reviewReport(s, id, param(req, "period"), parseBody(reportReviewBody, req.body))));
router.get("/:id/reports/:period/photos/:photoId", asyncHandler(async (req, res) => {
  const photo = await partners.readPhotoAsStaff(staffOf(req), param(req, "id"), param(req, "period"), param(req, "photoId"));
  res.type(photo.mime).send(photo.body);
}));

router.post("/:id/milestones", action((s, id, req) => partners.addMilestone(s, id, parseBody(milestoneBody, req.body))));
router.post("/:id/milestones/:item/check", action((s, id, req) =>
  partners.checkMilestone(s, id, param(req, "item"), parseBody(milestoneCheckBody, req.body))));
router.delete("/:id/milestones/:item", action((s, id, req) => partners.removeMilestone(s, id, param(req, "item"))));

router.post("/:id/requests/:item/replies", action((s, id, req) =>
  partners.replyAsStaff(s, id, param(req, "item"), parseBody(replyBody, req.body).message)));
router.put("/:id/requests/:item", action((s, id, req) =>
  partners.setRequestClosed(s, id, param(req, "item"), parseBody(requestStatusBody, req.body).closed)));

router.post("/:id/achievements/:item/decision", action((s, id, req) =>
  partners.decideAchievement(s, id, param(req, "item"), parseBody(achievementDecisionBody, req.body))));

export default router;
