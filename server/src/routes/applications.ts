import { Router } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler, parseBody, tenantOrgId } from "./_shared.js";
import {
  applicationDraftBody,
  applicationStartBody,
  lineupQuery,
} from "@shared/schemas/applications.js";
import {
  findByAccessToken,
  getPublicApplicant,
  lineupFilters,
  listPublicLineup,
  saveDraft,
  startApplication,
  submissionBlockers,
  submitApplication,
} from "@/services/applications.js";
import { VerificationRecord } from "@/models/index.js";
import { createInquiry, isConfigured } from "@/integrations/persona.js";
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

const verifyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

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
      kind: d.kind,
      filename: d.filename,
      byte_size: d.byte_size,
      uploaded_at: d.uploaded_at,
    })),
    identity_verified: doc.identity_verified,
    org_verified: doc.org_verified,
    submitted_at: doc.submitted_at,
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
    const doc = await submitApplication(organization_id, accessToken(req));
    res.json({ data: applicantView(doc) });
  })
);

/* ───── Identity verification ───── */

router.get(
  "/me/verification",
  asyncHandler(async (req, res) => {
    const organization_id = tenantOrgId(req);
    const doc = await findByAccessToken(organization_id, accessToken(req));

    if (!isConfigured()) {
      res.json({ data: { state: "unconfigured" } });
      return;
    }
    if (doc.identity_verified) {
      res.json({
        data: { state: "verified", checked_at: doc.identity_verified_at },
      });
      return;
    }
    const latest = await VerificationRecord.findOne({ application_id: doc._id })
      .sort({ started_at: -1 })
      .lean();
    res.json({
      data: latest
        ? {
            state: latest.result,
            inquiry_id: latest.inquiry_id,
            checked_at: latest.updated_at,
          }
        : { state: "not_started" },
    });
  })
);

router.post(
  "/me/verification",
  verifyLimiter,
  asyncHandler(async (req, res) => {
    const organization_id = tenantOrgId(req);
    const doc = await findByAccessToken(organization_id, accessToken(req));
    if (doc.identity_verified) {
      throw new AppError("conflict", "this representative is already verified");
    }

    const rep = doc.representative as Record<string, unknown>;
    const inquiry = await createInquiry({
      reference_id: doc.reference,
      name: typeof rep.full_name === "string" ? rep.full_name : null,
      email: typeof rep.email === "string" ? rep.email : null,
    });

    await VerificationRecord.create({
      organization_id,
      application_id: doc._id,
      inquiry_id: inquiry.inquiry_id,
      template_id: inquiry.template_id,
      result: "pending",
      person_name: typeof rep.full_name === "string" ? rep.full_name : null,
      started_at: new Date(),
    });

    res.status(201).json({
      data: { state: "pending", inquiry_id: inquiry.inquiry_id, session_url: inquiry.session_url },
    });
  })
);

export default router;
