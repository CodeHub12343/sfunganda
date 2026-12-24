import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { env } from "@/config/env.js";
import { AppError } from "@/util/errors.js";

// =============================================================================
// AES-256-GCM for identity photos, dates of birth and application documents,
// under a key used for nothing else. To rotate: move the old key to _PREV and set a new one.
// =============================================================================

type Key = { kid: string; key: Buffer };
type Envelope = { kid: string; iv: string; tag: string };
export type EncryptedIdentityField = Envelope & { v: 1; ct: string };

function parseKey(raw: string | undefined): Key | null {
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? { kid: key.subarray(0, 4).toString("hex"), key } : null;
}

const current = parseKey(env.IDENTITY_ENCRYPTION_KEY);
const previous = parseKey(env.IDENTITY_ENCRYPTION_KEY_PREV);

export function identityKeyReady(): boolean {
  return current !== null;
}

function encrypt(plain: Buffer, aad: string): Envelope & { ciphertext: Buffer } {
  if (!current) throw new AppError("unavailable", "identity verification is not available yet");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", current.key, iv);
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return {
    ciphertext,
    kid: current.kid,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

function decrypt(ciphertext: Buffer, env_: Envelope, aad: string): Buffer {
  const k = [current, previous].find((c) => c?.kid === env_.kid);
  if (!k) throw new AppError("unavailable", "the key for this identity record is not loaded");
  try {
    const d = createDecipheriv("aes-256-gcm", k.key, Buffer.from(env_.iv, "base64"));
    d.setAAD(Buffer.from(aad));
    d.setAuthTag(Buffer.from(env_.tag, "base64"));
    return Buffer.concat([d.update(ciphertext), d.final()]);
  } catch {
    throw new AppError("internal_error", "identity record could not be decrypted");
  }
}

/** `context` ties a photo to its record and slot, so files cannot be swapped. */
export const encryptImage = (image: Buffer, context: string) => encrypt(image, context);
export const decryptImage = (ct: Buffer, e: Envelope, context: string) => decrypt(ct, e, context);

const FIELD_AAD = "identity-field";
export function encryptField(plain: string): EncryptedIdentityField {
  const { ciphertext, ...e } = encrypt(Buffer.from(plain, "utf8"), FIELD_AAD);
  return { v: 1, ...e, ct: ciphertext.toString("base64") };
}
export function decryptField(blob: EncryptedIdentityField): string {
  return decrypt(Buffer.from(blob.ct, "base64"), blob, FIELD_AAD).toString("utf8");
}

export function imageFingerprint(image: Buffer): string {
  if (!current) throw new AppError("unavailable", "identity verification is not available yet");
  return createHmac("sha256", current.key).update(image).digest("hex");
}
