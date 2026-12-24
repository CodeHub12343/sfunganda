import crypto from "node:crypto";
import mongoose from "mongoose";
import { OrphanageApplication } from "@/models/index.js";
import type {
  ApplicationDocumentRef,
  OrphanageApplicationDoc,
} from "@/models/OrphanageApplication.js";
import { MAX_DOCUMENTS, type DocumentKind } from "@shared/schemas/applications.js";
import type { Actor } from "@/policy/index.js";
import { AppError } from "@/util/errors.js";
import { log } from "@/util/log.js";
import { APPLICANT_EDITABLE, getApplicationForStaff } from "./applications.js";
import { writeAudit } from "./audit.js";
import { decryptImage, encryptImage } from "./identityCrypto.js";
import { scanBuffer, sniffBuffer, stripMetadata } from "./mediaProcessing.js";
import { bucketName, deleteObject, getObject, putObject } from "./storage.js";
import type { RequestCtx } from "./users.js";
import { verificationReady } from "./verifications.js";

// =============================================================================
// Supporting documents. Encrypted before storage, never given a public URL,
// and every time staff open one it is written to the audit log.
// =============================================================================

const ALLOWED = ["pdf", "jpeg", "png", "docx"];
const context = (app: OrphanageApplicationDoc, id: string) => `application:${app._id}:${id}`;

/** Removing a document that a check relied on means the check must be redone. */
const CHECK_FOR_KIND: Partial<Record<DocumentKind, string>> = {
  registration: "registration_document",
  safeguarding: "safeguarding",
};

function assertEditable(app: OrphanageApplicationDoc): void {
  if (!APPLICANT_EDITABLE.includes(app.status)) {
    throw new AppError("conflict", "documents cannot be changed while the application is in review");
  }
}

function cleanName(raw: string): string {
  const name = raw.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069"\\/]/g, " ").trim();
  return name.slice(-200) || "document";
}

export async function addDocument(
  app: OrphanageApplicationDoc,
  input: { kind: DocumentKind; filename: string; body: Buffer }
): Promise<OrphanageApplicationDoc> {
  if (!verificationReady()) throw new AppError("unavailable", "document upload is not available yet");
  assertEditable(app);

  const sniffed = sniffBuffer(input.body);
  // Every zip file looks like a Word document until its contents are checked.
  const realDocx = sniffed.kind !== "docx" || input.body.includes("word/document.xml");
  if (!ALLOWED.includes(sniffed.kind) || !realDocx) {
    throw new AppError("bad_request", "please upload a PDF, Word (.docx), JPG or PNG file");
  }
  const scan = await scanBuffer(input.body);
  if (!scan.ok) throw new AppError("bad_request", "this file could not be accepted");

  // Photos can carry the GPS position of a children's home.
  const { buf } = stripMetadata(input.body, sniffed.mime);
  const id = crypto.randomUUID();
  const { ciphertext, ...envelope } = encryptImage(buf, context(app, id));
  const document: ApplicationDocumentRef = {
    id,
    kind: input.kind,
    filename: cleanName(input.filename),
    mime: sniffed.mime,
    byte_size: buf.length,
    bucket: bucketName("documents"),
    key: `applications/${app._id}/${id}.bin`,
    ...envelope,
    uploaded_at: new Date(),
  };
  await putObject(document.bucket, document.key, ciphertext, "application/octet-stream");

  const updated = await OrphanageApplication.findOneAndUpdate(
    {
      _id: app._id,
      status: { $in: APPLICANT_EDITABLE },
      [`documents.${MAX_DOCUMENTS - 1}`]: { $exists: false },
    },
    { $push: { documents: document }, $inc: { version: 1 } },
    { new: true }
  ).lean<OrphanageApplicationDoc | null>();
  if (!updated) {
    await remove(document);
    throw new AppError("conflict", `no more files can be added (the limit is ${MAX_DOCUMENTS})`);
  }
  return updated;
}

export async function removeDocument(
  app: OrphanageApplicationDoc,
  id: string
): Promise<OrphanageApplicationDoc> {
  assertEditable(app);
  const document = app.documents.find((d) => d.id === id);
  if (!document) throw new AppError("not_found", "document not found");
  const check = CHECK_FOR_KIND[document.kind as DocumentKind];
  const updated = await OrphanageApplication.findOneAndUpdate(
    { _id: app._id, status: { $in: APPLICANT_EDITABLE } },
    {
      $pull: { documents: { id } },
      $inc: { version: 1 },
      ...(check
        ? { $unset: { [`org_checks.${check}`]: 1 }, $set: { org_verified: false, org_verified_at: null } }
        : {}),
    },
    { new: true }
  ).lean<OrphanageApplicationDoc | null>();
  if (!updated) throw new AppError("conflict", "this application can no longer be edited");
  await remove(document);
  return updated;
}

async function remove(d: ApplicationDocumentRef): Promise<void> {
  await deleteObject(d.bucket, d.key).catch((err: unknown) => {
    log.warn({ key: d.key, err: (err as Error).message }, "application_document.delete_failed");
  });
}

export async function readDocument(
  actor: Actor,
  primary_role: string | null,
  application_id: string,
  document_id: string,
  ctx: RequestCtx
): Promise<{ body: Buffer; document: ApplicationDocumentRef }> {
  const app = await getApplicationForStaff(actor, application_id);
  const document = app.documents.find((d) => d.id === document_id);
  if (!document) throw new AppError("not_found", "document not found");
  // Written first: a view that cannot be recorded does not happen.
  await writeAudit({
    organization_id: app.organization_id,
    actor_id: new mongoose.Types.ObjectId(actor.user_id),
    actor_role: primary_role,
    action: "application.document_viewed",
    entity_type: "orphanage_application",
    entity_id: app._id,
    after: { document_id, kind: document.kind },
    ...ctx,
  });
  const ciphertext = await getObject(document.bucket, document.key);
  if (!ciphertext) throw new AppError("not_found", "document not found");
  return { body: decryptImage(ciphertext, document, context(app, document_id)), document };
}
