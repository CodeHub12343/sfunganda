"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { ApiClientError } from "@/lib/api";
import { getReference, getToken, openApplicationLink } from "@/lib/application";
import { AccessCard, AccessForm, AccessProblem, EmailLinkForm, problemText, useLinkToken } from "./AccessCard";

/** Waits for a click, because some mail programs open links by themselves. */
export function OpenApplication() {
  const token = useLinkToken();
  const router = useRouter();
  const [others, setOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [here, setHere] = useState<string | null>(null);
  useEffect(() => setHere(getToken() ? getReference() : null), []);

  async function open(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setProblem(null);
    try {
      await openApplicationLink(token, others);
      router.replace("/apply");
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "not_found") setExpired(true);
      else setProblem(problemText(err, "We could not open it. Check your connection and try again."));
      setBusy(false);
    }
  }

  if (token === null || expired) {
    return (
      <AccessCard title="This link no longer works">
        <p role="status">It may be older than one hour or already used. Enter your email to get a new one.</p>
        <EmailLinkForm path="/applications/link" what="Send me a link" sentFor="has an application" />
      </AccessCard>
    );
  }
  return (
    <AccessCard title="Open your application">
      <p>You can continue on this device. Everything you saved is there.</p>
      <AccessForm onSubmit={open}>
        {problem && <AccessProblem>{problem}</AccessProblem>}
        <Checkbox checked={others} onChange={setOthers}>
          Close it on my other devices, for example because I lost one
        </Checkbox>
        {here && <p>This device last had application {here} open. If this is a different one, it will take its place here.</p>}
        <Button type="submit" loading={busy} disabled={!token} full>
          {busy ? "Opening…" : "Open on this device"}
        </Button>
      </AccessForm>
      <p>On a shared computer, only do this if you trust the people who use it.</p>
    </AccessCard>
  );
}
