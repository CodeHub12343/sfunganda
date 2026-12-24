import express, { Router, type Request } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler, parseBody, requestCtx, tenantOrgId } from "./_shared.js";
import {
  MAX_DOCUMENT_BYTES,
  applicationDraftBody,
  applicationStartBody,
  applicationSubmitBody,
  documentKind,
  lineupQuery,
  publicListingBody,
} from "@shared/schemas/applications.js";
import {
  findByAccessToken,
  getPublicApplicant,
  lineupFilters,
  listPublicLineup,
  saveDraft,
  setPublicConsent,
  startApplication,
  submissionBlockers,
  submitApplication,
} from "@/services/applications.js";
import {
  captureSource,
  verificationImageKind,
  verificationStartBody,
} from "@shared/schemas/verifications.js";
import {
  getApplicantVerification,
  saveVerificationImage,
  startVerification,
  submitVerification,
} from "@/services/verifications.js";
import { openApplicationLink, requestApplicationLink } from "@/services/accessLinks.js";
import { deliverAccessMail } from "@/services/accessMail.js";
import { emailLinkBody, openApplicationBody } from "@shared/schemas/common.js";
import { programmeImpact } from "@/services/programmeImpact.js";
import { addDocument, removeDocument } from "@/services/applicationDocuments.js";
import { AppError } from "@/util/errors.js";

const router = Router();

// Starting an application creates a record, so it is the tightest limit.
const startLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
});

// Draft saves are frequent by design — an applicant may save every section.
const writeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const impactLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const verifyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const photoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 80,
  standardHeaders: true,
  legacyHeaders: false,
});

const readPhoto = express.raw({ type: "image/jpeg", limit: "6mb" });
const readFile = express.raw({ type: "application/octet-stream", limit: MAX_DOCUMENT_BYTES });

async function readBody(
  parser: express.RequestHandler,
  req: Request,
  res: express.Response,
  what: string
): Promise<Buffer> {
  await new Promise<void>((resolve, reject) => {
    void parser(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
  }).catch((err: { type?: string }) => {
    throw err.type === "entity.too.large" ? new AppError("bad_request", `the ${what} is too large`) : err;
  });
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new AppError("bad_request", `the ${what} is empty or in the wrong format`);
  }
  return req.body;
}

/**
 * The applicant's bearer token. Sent as `Authorization: Bearer <token>`; it is
 * the only credential an applicant has, since they are not platform users.
 */
function accessToken(req: import("express").Request): string {
  const header = req.header("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = m?.[1]?.trim();
  if (!token) throw new AppError("unauthorized", "an application access token is required");
  return token;
}

/** Route params are `string | string[] | undefined` under the strict config. */
function param(req: import("express").Request, name: string): string {
  const v = (req.params as Record<string, unknown>)[name];
  if (typeof v !== "string" || v === "") throw new AppError("bad_request", `missing ${name}`);
  return v;
}

/** What the applicant is allowed to see of their own application. */
function applicantView(doc: Awaited<ReturnType<typeof findByAccessToken>>) {
  const { fields, identity_outstanding } = submissionBlockers(doc);
  return {
    reference: doc.reference,
    status: doc.status,
    version: doc.version,
    organisation: doc.organisation,
    representative: doc.representative,
    children: doc.children,
    finance: doc.finance,
    facilities: doc.facilities,
    plan: doc.plan,
    agreement: doc.agreement,
    documents: doc.documents.map((d) => ({
      id: d.id,
      kind: d.kind,
      filename: d.filename,
      byte_size: d.byte_size,
      uploaded_at: d.uploaded_at,
    })),
    identity_verified: doc.identity_verified,
    org_verified: doc.org_verified,
    submitted_at: doc.submitted_at,
    public_slug: doc.public_listing ? doc.public_slug : null,
    // Only applicant-visible events; internal review notes stay internal.
    updates: doc.events
      .filter((e) => e.visible_to_applicant)
      .map((e) => ({ at: e.at, action: e.action, note: e.note })),
    blockers: { fields, identity_outstanding },
  };
}

/* ───── Public lineup ───── */

router.get(
  "/lineup",
  asyncHandler(async (req, res) => {
    const organization_id = tenantOrgId(req);
    const q = lineupQuery.parse(req.query);
    const [items, filters] = await Promise.all([
      listPublicLineup(organization_id, q),
      lineupFilters(organization_id),
    ]);
    res.json({ data: { items, filters } });
  })
);

router.get(
  "/lineup/:slug",
  asyncHandler(async (req, res) => {
    const organization_id = tenantOrgId(req);
    const item = await getPublicApplicant(organization_id, param(req, "slug"));
    res.json({ data: item });
  })
);

// Not cached, for the same reason as the lineup: consent can be withdrawn.
router.get(
  "/impact",
  impactLimiter,
  asyncHandler(async (req, res) => {
    res.json({ data: await programmeImpact(tenantOrgId(req)) });
  })
);

/* ───── Applicant portal ───── */

router.post(
  "/",
  startLimiter,
  asyncHandler(async (req, res) => {
    const body = parseBody(applicationStartBody, req.body);
    // Honeypot — bots fill the hidden field. Report success without writing.
    if (body.website && body.website.trim() !== "") {
      res.status(201).json({ data: { reference: "SSP-0000-0000", access_token: "" } });
      return;
    }
    const organization_id = tenantOrgId(req);
    const result = await startApplication({
      organization_id,
      organisation_name: body.organisation_name,
      country: body.country,
      representative_email: body.representative_email,
      representative_name: body.representative_name,
    });
    res.status(201).json({ data: result });
  })
);

const linkLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const openLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

// Emails a link to open the application on another device. The answer is the
// same whether or not the address has an application.
router.post(
  "/link",
  linkLimiter,
  asyncHandler(async (req, res) => {
    const body = parseBody(emailLinkBody, req.body);
    await requestApplicationLink(tenantOrgId(req), body.email);
    res.status(202).json({ data: { ok: true } });
    void deliverAccessMail();
  })
);

router.post(
  "/link/open",
  openLimiter,
  asyncHandler(async (req, res) => {
    const body = parseBody(openApplicationBody, req.body);
    res.json({ data: await openApplicationLink(tenantOrgId(req), body.token, body.sign_out_others, requestCtx(req)) });
  })
);

router.get(
  "/me",
  asyncHandler(async (req, res) => {
    const organization_id = tenantOrgId(req);
    const doc = await findByAccessToken(organization_id, accessToken(req));
    res.json({ data: applicantView(doc) });
  })
);

router.patch(
  "/me",
  writeLimiter,
  asyncHandler(async (req, res) => {
    const organization_id = tenantOrgId(req);
    const body = parseBody(applicationDraftBody, req.body);
    const doc = await saveDraft(organization_id, accessToken(req), body);
    res.json({ data: applicantView(doc) });
  })
);

router.post(
  "/me/submit",
  writeLimiter,
  asyncHandler(async (req, res) => {
    const organization_id = tenantOrgId(req);
    const { message } = parseBody(applicationSubmitBody, req.body);
    const doc = await submitApplication(organization_id, accessToken(req), message);
    res.json({ data: applicantView(doc) });
  })
);

router.put(
  "/me/public-listing",
  writeLimiter,
  asyncHandler(async (req, res) => {
    const { consent } = parseBody(publicListingBody, req.body);
    const doc = await setPublicConsent(await findByAccessToken(tenantOrgId(req), accessToken(req)), consent);
    res.json({ data: applicantView(doc) });
  })
);

/* ───── Documents ───── */

// The file name travels in a header because request URLs are logged.
router.post(
  "/me/documents/:kind",
  photoLimiter,
  asyncHandler(async (req, res) => {
    const app = await currentApplication(req);
    const kind = parseBody(documentKind, req.params.kind);
    let filename = "document";
    try {
      filename = decodeURIComponent(req.header("x-file-name") ?? filename);
    } catch {
      /* keep the default */
    }
    const body = await readBody(readFile, req, res, "file");
    res.status(201).json({ data: applicantView(await addDocument(app, { kind, filename, body })) });
  })
);

router.delete(
  "/me/documents/:id",
  writeLimiter,
  asyncHandler(async (req, res) => {
    const app = await currentApplication(req);
    res.json({ data: applicantView(await removeDocument(app, param(req, "id"))) });
  })
);

/* ───── Identity verification ───── */

async function currentApplication(req: Request) {
  return findByAccessToken(tenantOrgId(req), accessToken(req));
}

router.get(
  "/me/verification",
  asyncHandler(async (req, res) => {
    res.json({ data: await getApplicantVerification(await currentApplication(req)) });
  })
);

router.post(
  "/me/verification",
  verifyLimiter,
  asyncHandler(async (req, res) => {
    const app = await currentApplication(req);
    const body = parseBody(verificationStartBody, req.body);
    res.status(201).json({ data: await startVerification(app, body) });
  })
);

// Raw JPEG bytes. The photo passes through this API instead of a presigned
// upload so that it is checked and encrypted before anything is stored.
router.put(
  "/me/verification/images/:kind",
  photoLimiter,
  asyncHandler(async (req, res) => {
    // Resolve the applicant before reading a multi-megabyte body.
    const app = await currentApplication(req);
    const kind = parseBody(verificationImageKind, req.params.kind);
    const source = parseBody(captureSource, req.query.source);
    const photo = await readBody(readPhoto, req, res, "photo");
    res.json({ data: await saveVerificationImage(app, kind, source, photo) });
  })
);

router.post(
  "/me/verification/submit",
  verifyLimiter,
  asyncHandler(async (req, res) => {
    res.json({ data: await submitVerification(await currentApplication(req)) });
  })
);

export default router;
