import express, { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireAuth, requireMfa } from "@/middleware/authMiddleware.js";
import { objectId } from "@shared/schemas/common.js";
import { MAX_DOCUMENT_BYTES } from "@shared/schemas/applications.js";
import {
  MAX_PRODUCT_IMAGES,
  adminProductQuery,
  categoryBody,
  categoryOrderBody,
  productBody,
  productStatusBody,
  stockBody,
  supplierBody,
  supplierStatusBody,
  versionField,
} from "@shared/schemas/marketplace.js";
import type { Staff } from "@/services/applicationReview.js";
import * as market from "@/services/marketplace.js";
import { AppError } from "@/util/errors.js";
import { asyncHandler, auth, parseBody, requestCtx } from "./_shared.js";

const router = Router();
router.use(requireAuth, requireMfa);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, private");
  next();
});

const limiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false });
const who = (req: Request): Staff => {
  const { actor, primary_role } = auth(req);
  return { actor, primary_role, ctx: requestCtx(req) };
};
const id = (req: Request, name = "id") => parseBody(objectId, req.params[name]);
const run = (work: (req: Request) => Promise<unknown>, status = 200) => [
  limiter,
  asyncHandler(async (req: Request, res: Response) => {
    res.status(status).json({ data: await work(req) });
  }),
];

router.get("/", ...run((req) => market.overview(who(req))));

router.get("/categories", ...run((req) => market.listCategories(who(req))));
router.post("/categories", ...run((req) => market.createCategory(who(req), parseBody(categoryBody, req.body)), 201));
router.post("/categories/suggested", ...run((req) => market.addSuggestedCategories(who(req))));
router.put("/categories/order", ...run((req) => market.orderCategories(who(req), parseBody(categoryOrderBody, req.body).ids)));
router.put("/categories/:id", ...run((req) => market.updateCategory(who(req), id(req), parseBody(categoryBody, req.body))));
router.delete("/categories/:id", ...run((req) => market.deleteCategory(who(req), id(req))));

router.get("/suppliers", ...run((req) => market.listSuppliers(who(req))));
router.post("/suppliers", ...run((req) => market.createSupplier(who(req), parseBody(supplierBody, req.body)), 201));
router.put("/suppliers/:id", ...run((req) => market.updateSupplier(who(req), id(req), parseBody(supplierBody, req.body))));
router.post("/suppliers/:id/status", ...run((req) => {
  const b = parseBody(supplierStatusBody, req.body);
  return market.setSupplierStatus(who(req), id(req), b.status, b.reason);
}));

router.get("/products", ...run((req) => market.listProducts(who(req), parseBody(adminProductQuery, req.query))));
router.post("/products", ...run((req) => market.createProduct(who(req), parseBody(productBody, req.body)), 201));
router.get("/products/:id", ...run((req) => market.getProduct(who(req), id(req))));
router.put("/products/:id", ...run((req) =>
  market.updateProduct(who(req), id(req), parseBody(versionField, req.body).version, parseBody(productBody, req.body))
));
router.delete("/products/:id", ...run((req) => market.deleteProduct(who(req), id(req))));
router.put("/products/:id/stock", ...run((req) => market.updateStock(who(req), id(req), parseBody(stockBody, req.body))));
router.post("/products/:id/status", ...run((req) => {
  const b = parseBody(productStatusBody, req.body);
  return market.moveProduct(who(req), id(req), b.version, b.action, b.note);
}));

const readBody = express.raw({ type: "application/octet-stream", limit: MAX_DOCUMENT_BYTES });
router.post("/products/:id/images", limiter, asyncHandler(async (req, res) => {
  await market.assertCanAddImage(who(req), id(req)); // before reading megabytes
  await new Promise<void>((resolve, reject) => {
    void readBody(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
  }).catch((err: { type?: string }) => {
    throw err.type === "entity.too.large" ? new AppError("bad_request", "the photo is too large") : err;
  });
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AppError("bad_request", "the photo is empty");
  res.status(201).json({ data: await market.addImage(who(req), id(req), req.body) });
}));
const imagesBody = versionField.extend({ ids: z.array(objectId).max(MAX_PRODUCT_IMAGES) });
router.put("/products/:id/images", ...run((req) => {
  const b = parseBody(imagesBody, req.body);
  return market.setImages(who(req), id(req), b.version, b.ids);
}));
router.get("/products/:id/images/:imageId", asyncHandler(async (req, res) => {
  const photo = await market.readImage(who(req), id(req), id(req, "imageId"));
  res.type(photo.mime).send(photo.body);
}));

export default router;
