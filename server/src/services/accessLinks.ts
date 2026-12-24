import mongoose from "mongoose";
import { env } from "@/config/env.js";
import { hashPassword } from "@/auth/passwords.js";
import { hashToken, newSessionToken } from "@/auth/sessions.js";
import { sendMail } from "@/mail/index.js";
import { OrphanageApplication, Session, User } from "@/models/index.js";
import type { OrphanageApplicationDoc } from "@/models/OrphanageApplication.js";
import { AppError } from "@/util/errors.js";
import { writeAudit } from "./audit.js";
import { enqueue } from "./outbox.js";
import type { RequestCtx } from "./users.js";

// =============================================================================
// One-time links sent by email: choosing a new password, and opening an
// application on another device.
//
// A request only queues the address that was typed. Looking it up happens when
// the mail is sent, so neither the answer nor its timing shows whether an
// account exists. The link is made at that moment too, and only its hash is
// stored, so nobody reading the database can use it.
// =============================================================================

const LINK_TTL_MS = 60 * 60 * 1000;
/** Stops somebody from filling another person's inbox. */
const RESEND_AFTER_MS = 2 * 60 * 1000;
const MAX_APPLICATIONS = 10;
const MAX_DEVICES = 5;

type Id = mongoose.Types.ObjectId;
const expired = () => new AppError("not_found", "this link has expired or was already used, ask for a new one");
// The token follows a "#", so it never reaches a server log or another site.
const link = (path: string, token: string) => `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}${path}#${token}`;
const notJustSent = (field: string) => ({
  $or: [{ [field]: null }, { [field]: { $lt: new Date(Date.now() - RESEND_AFTER_MS) } }],
});

/* ───────────────────────── Passwords ───────────────────────── */

export const requestPasswordReset = (organization_id: Id, email: string) =>
  enqueue({ organization_id, topic: "mail.password_reset", payload: { email } });

export async function sendPasswordReset(email: string): Promise<void> {
  const token = newSessionToken();
  const now = Date.now();
  const user = await User.findOneAndUpdate(
    { email, status: "active", ...notJustSent("reset_sent_at") },
    {
      $set: {
        reset_token_hash: hashToken(token),
        reset_expires_at: new Date(now + LINK_TTL_MS),
        reset_sent_at: new Date(now),
      },
    },
    { new: true }
  ).lean();
  if (!user) return;
  try {
    await sendMail({
      to: user.email,
      subject: "Choose a new password",
      text: [
        `Hi ${user.display_name},`,
        "",
        "Someone asked to change the password of your Sarah's Foundation account. Choose a new one here:",
        link("/reset-password", token),
        "",
        "The link works once, for one hour.",
        "",
        "If this was not you, ignore this email. Your password stays the same.",
        "",
        "Sarah's Foundation",
      ].join("\n"),
    });
  } catch (err) {
    // Let the retry through instead of treating it as "just sent".
    await User.updateOne({ _id: user._id }, { $set: { reset_sent_at: null } });
    throw err;
  }
}

/** Sets the password and signs every device out. Two-step sign-in still applies. */
export async function resetPassword(token: string, password: string, ctx: RequestCtx): Promise<void> {
  const valid = { reset_token_hash: hashToken(token), reset_expires_at: { $gt: new Date() }, status: "active" as const };
  if (!(await User.exists(valid))) throw expired();
  const password_hash = await hashPassword(password);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const user = await User.findOneAndUpdate(
        valid,
        { $set: { password_hash, reset_token_hash: null, reset_expires_at: null }, $inc: { version: 1 } },
        { new: true, session }
      ).lean();
      if (!user) throw expired();
      await Session.updateMany({ user_id: user._id, revoked_at: null }, { $set: { revoked_at: new Date() } }, { session });
      await writeAudit(
        {
          organization_id: user.organization_id,
          actor_id: user._id,
          actor_role: null,
          action: "auth.password_reset",
          entity_type: "user",
          entity_id: user._id,
          ...ctx,
        },
        session
      );
      await enqueue(
        { organization_id: user.organization_id, topic: "mail.password_changed", payload: { to: user.email, name: user.display_name } },
        session
      );
    });
  } finally {
    await session.endSession();
  }
}

export const sendPasswordChanged = (to: string, name: string) =>
  sendMail({
    to,
    subject: "Your password was changed",
    text: [
      `Hi ${name},`,
      "",
      "The password of your Sarah's Foundation account was just changed, and every device was signed out.",
      "",
      "If this was not you, choose a new password now and tell us:",
      `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/forgot-password`,
      "",
      "Sarah's Foundation",
    ].join("\n"),
  });

/* ───────────────────────── Applications ───────────────────────── */

export const requestApplicationLink = (organization_id: Id, email: string) =>
  enqueue({ organization_id, topic: "mail.application_link", payload: { email } });

export async function sendApplicationLinks(organization_id: Id, email: string): Promise<void> {
  const docs = await OrphanageApplication.find({ organization_id, contact_email: email, ...notJustSent("link_sent_at") })
    .select("reference organisation.name")
    .sort({ created_at: -1 })
    .limit(MAX_APPLICATIONS)
    .lean();
  if (docs.length === 0) return;

  const lines: string[] = [];
  for (const d of docs) {
    const token = newSessionToken();
    const now = Date.now();
    await OrphanageApplication.updateOne(
      { _id: d._id },
      { $set: { link_token_hash: hashToken(token), link_expires_at: new Date(now + LINK_TTL_MS), link_sent_at: new Date(now) } }
    );
    lines.push(`${(d.organisation as { name?: string }).name ?? "Your application"} (${d.reference})`, link("/apply/open", token), "");
  }
  try {
    await sendMail({
      to: email,
      subject: docs.length === 1 ? "Open your application" : "Open your applications",
      text: [
        "Hello,",
        "",
        "Open your application to the self-sustainability programme on the device you want to use:",
        "",
        ...lines,
        "Each link works once, for one hour. Do not forward this email: anyone with the link can open the application.",
        "",
        "If you did not ask for this, ignore this email.",
        "",
        "Sarah's Foundation",
      ].join("\n"),
    });
  } catch (err) {
    await OrphanageApplication.updateMany({ _id: { $in: docs.map((d) => d._id) } }, { $set: { link_sent_at: null } });
    throw err;
  }
}

/** Swaps an emailed link for this device's own key to the application. */
export async function openApplicationLink(
  organization_id: Id,
  token: string,
  sign_out_others: boolean,
  ctx: RequestCtx
): Promise<{ reference: string; access_token: string }> {
  const access_token = newSessionToken();
  const mine = hashToken(access_token);
  const used = { link_token_hash: null, link_expires_at: null };
  const session = await mongoose.startSession();
  try {
    let reference = "";
    await session.withTransaction(async () => {
      const doc = await OrphanageApplication.findOneAndUpdate(
        { organization_id, link_token_hash: hashToken(token), link_expires_at: { $gt: new Date() } },
        sign_out_others
          ? { $set: { ...used, access_token_hash: mine, device_token_hashes: [] } }
          : { $set: used, $push: { device_token_hashes: { $each: [mine], $slice: -MAX_DEVICES } } },
        { new: true, session }
      ).lean<OrphanageApplicationDoc | null>();
      if (!doc) throw expired();
      reference = doc.reference;
      await writeAudit(
        {
          organization_id,
          actor_id: null,
          actor_role: null,
          action: "application.opened_by_link",
          entity_type: "orphanage_application",
          entity_id: doc._id,
          after: { sign_out_others },
          ...ctx,
        },
        session
      );
    });
    return { reference, access_token };
  } finally {
    await session.endSession();
  }
}
