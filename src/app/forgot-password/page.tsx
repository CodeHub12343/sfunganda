import type { Metadata } from "next";
import Link from "next/link";
import { AccessCard, EmailLinkForm } from "@/components/auth/AccessCard";

export const metadata: Metadata = { title: "Forgot your password?", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AccessCard title="Forgot your password?">
      <p>Enter the email you sign in with. We will send you a link to choose a new password.</p>
      <EmailLinkForm path="/auth/password/forgot" what="Send me a link" sentFor="has an account" />
      <p>
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </AccessCard>
  );
}
