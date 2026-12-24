"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { api, ApiClientError } from "@/lib/api";
import { media } from "@/styles/theme";

const Main = styled.main`
  display: grid;
  place-items: center;
  min-height: 80vh;
  padding: 8rem 1.25rem 4rem;
  background: ${({ theme }) => theme.gradients.dawn};
`;
const Card = styled.section`
  display: grid;
  gap: 1rem;
  width: min(480px, 100%);
  padding: 1.75rem 1.5rem;
  border-radius: 24px;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  box-shadow: ${({ theme }) => theme.shadow.lift};
  ${media.md} {
    padding: 2.5rem;
  }
  h1 {
    margin: 0;
    font-size: clamp(1.6rem, 5vw, 2.1rem);
    line-height: 1.15;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  p {
    margin: 0;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  a:not([class]) {
    font-weight: 600;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
`;
const Form = styled.form`
  display: grid;
  gap: 1rem;
`;
const Problem = styled.p`
  && {
    padding: 0.75rem 1rem;
    border-radius: 12px;
    background: #fef2f2;
    color: #991b1b;
  }
`;
const Sent = styled.div`
  display: grid;
  gap: 0.5rem;
  padding: 1rem 1.25rem;
  border-radius: 14px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  line-height: 1.55;
  overflow-wrap: anywhere;
  color: ${({ theme }) => theme.colors.ink};
`;

export function AccessCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <Main>
        <Card>
          <h1>{title}</h1>
          {children}
        </Card>
      </Main>
      <Footer />
    </>
  );
}

export const problemText = (e: unknown, fallback: string) => {
  if (!(e instanceof ApiClientError) || e.code === "internal_error") return fallback;
  return e.message.charAt(0).toUpperCase() + e.message.slice(1) + (/[.!?]$/.test(e.message) ? "" : ".");
};
export const AccessProblem = ({ children }: { children: React.ReactNode }) => <Problem role="alert">{children}</Problem>;
export const AccessForm = Form;

/** The one-time key after the "#" of an emailed link. Undefined until read. */
export function useLinkToken(): string | null | undefined {
  const [token, setToken] = useState<string | null>();
  useEffect(() => {
    const read = () => setToken(window.location.hash.slice(1) || null);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return token;
}

/** Asks for an email address and requests a link to it. */
export function EmailLinkForm({ path, what, sentFor }: { path: string; what: string; sentFor: string }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const to = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(to)) return setProblem("Enter your full email address.");
    setBusy(true);
    setProblem(null);
    try {
      await api(path, { json: { email: to } });
      setSentTo(to);
    } catch (err) {
      setProblem(
        err instanceof ApiClientError && err.code === "internal_error"
          ? "We could not send it just now. You may have asked too often. Please try again later."
          : problemText(err, "We could not reach the server. Check your connection and try again.")
      );
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <>
        <Sent role="status">
          <strong>Check your email</strong>
          <span>
            If {sentTo} {sentFor}, a link is on its way. It works for one hour.
          </span>
        </Sent>
        <p>Nothing after a few minutes? Look in your spam folder, or check the address and try again.</p>
        <Button type="button" variant="secondary" onClick={() => setSentTo(null)}>
          Try again
        </Button>
      </>
    );
  }
  return (
    <Form onSubmit={send} noValidate>
      {problem && <AccessProblem>{problem}</AccessProblem>}
      <Field label="Email" required>
        {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Button type="submit" loading={busy} full>
        {busy ? "Sending…" : what}
      </Button>
    </Form>
  );
}
