import express, { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "@/middleware/authMiddleware.js";
import { MAX_DOCUMENT_BYTES, publicListingBody } from "@shared/schemas/applications.js";
import {
  achievementBody,
  milestoneProgressBody,
  partnerProfileBody,
  period,
  photoId,
  replyBody,
  reportSaveBody,
  requestBody,
} from "@shared/schemas/partners.js";
import { reasonBody, repaymentBody, signBody } from "@shared/schemas/funding.js";
import { acceptBody } from "@shared/schemas/payForward.js";
import * as pay from "@/services/payForward.js";
import * as funding from "@/services/funding.js";
import * as partners from "@/services/partners.js";
import { AppError } from "@/util/errors.js";
import { asyncHandler, auth, parseBody, requestCtx } from "./_shared.js";

// The orphanage's own dashboard. No route takes a partner id: the home always
// comes from the login.

const router = Router();
router.use(requireAuth);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, private");
  next();
});

const writeLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false });
const readImage = express.raw({ type: "application/octet-stream", limit: MAX_DOCUMENT_BYTES });

const param = (req: Request, name: string) => String((req.params as Record<string, unknown>)[name] ?? "");
const overview = async (req: Request, res: Response) => {
  res.json({ data: await partners.partnerOverview(auth(req).actor) });
};

/** Runs one change, then returns the whole dashboard as it now stands. */
const change = (run: (who: partners.Person, req: Request) => Promise<unknown>) => [
  writeLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { actor, primary_role } = auth(req);
    await run({ actor, primary_role, ctx: requestCtx(req) }, req);
    await overview(req, res);
  }),
];

router.get("/", asyncHandler(overview));
router.put("/profile", ...change((who, req) => partners.saveProfile(who, parseBody(partnerProfileBody, req.body))));
router.put("/public-listing", ...change((who, req) => partners.setListing(who, parseBody(publicListingBody, req.body).consent)));

router.put(
  "/reports/:period",
  writeLimiter,
  asyncHandler(async (req, res) => {
    const { actor, primary_role } = auth(req);
    const { data, submit } = parseBody(reportSaveBody, req.body);
    const who = { actor, primary_role, ctx: requestCtx(req) };
    // A small answer on purpose: drafts are saved often, over weak connections.
    res.json({ data: await partners.saveReport(who, parseBody(period, req.params.period), data, submit) });
  })
);
router.put(
  "/reports/:period/photos/:photoId",
  writeLimiter,
  asyncHandler(async (req, res) => {
    const { actor, primary_role } = auth(req);
    const who = { actor, primary_role, ctx: requestCtx(req) };
    const month = parseBody(period, req.params.period);
    const id = parseBody(photoId, req.params.photoId);
    await partners.homeOf(actor); // before reading megabytes from a stranger
    await new Promise<void>((resolve, reject) => {
      void readImage(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
    }).catch((err: { type?: string }) => {
      throw err.type === "entity.too.large" ? new AppError("bad_request", "the photo is too large") : err;
    });
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AppError("bad_request", "the photo is empty");
    res.json({ data: await partners.addReportPhoto(who, month, id, req.body) });
  })
);
router.get(
  "/reports/:period/photos/:photoId",
  asyncHandler(async (req, res) => {
    const photo = await partners.readOwnPhoto(auth(req).actor, param(req, "period"), param(req, "photoId"));
    res.type(photo.mime).send(photo.body);
  })
);
router.delete(
  "/reports/:period/photos/:photoId",
  ...change((who, req) => partners.removeReportPhoto(who, param(req, "period"), param(req, "photoId")))
);

router.put(
  "/milestones/:id",
  ...change((who, req) => partners.progressMilestone(who, param(req, "id"), parseBody(milestoneProgressBody, req.body)))
);
router.post("/requests", ...change((who, req) => partners.openRequest(who, parseBody(requestBody, req.body))));
router.post(
  "/requests/:id/replies",
  ...change((who, req) => partners.replyAsHome(who, param(req, "id"), parseBody(replyBody, req.body).message))
);
router.post("/achievements", ...change((who, req) => partners.addAchievement(who, parseBody(achievementBody, req.body))));
router.post("/achievements/:id/withdraw", ...change((who, req) => partners.withdrawAchievement(who, param(req, "id"))));

/** Funding has its own screen, so its changes answer with funding only. */
const fundingChange = (run: (who: partners.Person, req: Request) => Promise<unknown>) => [
  writeLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { actor, primary_role } = auth(req);
    await run({ actor, primary_role, ctx: requestCtx(req) }, req);
    res.json({ data: await funding.partnerFunding(actor) });
  }),
];
router.get("/funding", asyncHandler(async (req, res) => {
  res.json({ data: await funding.partnerFunding(auth(req).actor) });
}));
router.post("/funding/:id/sign", ...fundingChange((who, req) => funding.signAgreement(who, param(req, "id"), parseBody(signBody, req.body))));
router.post("/funding/:id/decline", ...fundingChange((who, req) =>
  funding.declineAgreement(who, param(req, "id"), parseBody(reasonBody, req.body).reason)));
router.post("/funding/:id/payments", ...fundingChange((who, req) =>
  funding.reportPayment(who, param(req, "id"), parseBody(repaymentBody, req.body))));
router.post("/funding/:id/pause", ...fundingChange((who, req) =>
  funding.askForPause(who, param(req, "id"), parseBody(reasonBody, req.body).reason)));

const giftChange = (run: (who: partners.Person, req: Request) => Promise<unknown>) => [
  writeLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { actor, primary_role } = auth(req);
    await run({ actor, primary_role, ctx: requestCtx(req) }, req);
    res.json({ data: await pay.partnerPayForward(actor) });
  }),
];
router.get("/give-back", asyncHandler(async (req, res) => {
  res.json({ data: await pay.partnerPayForward(auth(req).actor) });
}));
router.post("/give-back/:id/accept", ...giftChange((who, req) => {
  parseBody(acceptBody, req.body);
  return pay.acceptGift(who, param(req, "id"));
}));
router.post("/give-back/:id/decline", ...giftChange((who, req) =>
  pay.declineGift(who, param(req, "id"), parseBody(reasonBody, req.body).reason)));

export default router;
