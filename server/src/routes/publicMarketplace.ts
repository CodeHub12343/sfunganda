import { Router } from "express";
import rateLimit from "express-rate-limit";
import { objectId, slug } from "@shared/schemas/common.js";
import { cartCheckBody, shopQuery } from "@shared/schemas/marketplace.js";
import * as market from "@/services/marketplace.js";
import { asyncHandler, parseBody, tenantOrgId } from "./_shared.js";

// The shop as visitors see it. No sign-in, and never a cost or a supplier name.

const router = Router();
const limit = (n: number) => rateLimit({ windowMs: 60_000, limit: n, standardHeaders: true, legacyHeaders: false });
// Pages load many photos at once, so they are counted apart from the rest.
const reads = limit(240);
const photos = limit(1200);

router.get("/categories", reads, asyncHandler(async (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.json({ data: await market.shopCategories(tenantOrgId(req)) });
}));
router.get("/products", reads, asyncHandler(async (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.json({ data: await market.shopProducts(tenantOrgId(req), parseBody(shopQuery, req.query)) });
}));
router.get("/products/:slug", reads, asyncHandler(async (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.json({ data: await market.shopProduct(tenantOrgId(req), parseBody(slug, req.params.slug)) });
}));
router.get("/products/:slug/images/:id", photos, asyncHandler(async (req, res) => {
  const photo = await market.shopImage(tenantOrgId(req), parseBody(slug, req.params.slug), parseBody(objectId, req.params.id));
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.type(photo.mime).send(photo.body);
}));
router.post("/cart", reads, asyncHandler(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ data: await market.checkCart(tenantOrgId(req), parseBody(cartCheckBody, req.body)) });
}));

export default router;
