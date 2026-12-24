"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input } from "@/components/ui/Field";
import { api, ApiClientError } from "@/lib/api";
import { AccessCard, AccessForm, AccessProblem, problemText, useLinkToken } from "./AccessCard";

const MIN = 12;

export function ResetPassword() {
  const token = useLinkToken();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"form" | "done" | "expired">("form");
  const [problem, setProblem] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < MIN) return setProblem(`Use at least ${MIN} characters.`);
    if (password !== again) return setProblem("The two passwords are not the same.");
    setBusy(true);
    setProblem(null);
    try {
      await api("/auth/password/reset", { json: { token, password } });
      window.history.replaceState(null, "", window.location.pathname);
      setState("done");
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "not_found") setState("expired");
      else setProblem(problemText(err, "We could not save it. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  if (state === "done") {
    return (
      <AccessCard title="Your password is changed">
        <p role="status">For your safety, every device was signed out. Sign in with your new password.</p>
        <Button href="/sign-in">Sign in</Button>
      </AccessCard>
    );
  }
  if (token === null || state === "expired") {
    return (
      <AccessCard title="This link no longer works">
        <p role="status">It may be older than one hour, already used, or copied without its last part.</p>
        <Button href="/forgot-password">Send me a new link</Button>
      </AccessCard>
    );
  }
  const type = show ? "text" : "password";
  return (
    <AccessCard title="Choose a new password">
      <p>Use at least {MIN} characters. A few words together are easier to remember.</p>
      <AccessForm onSubmit={save} noValidate>
        {problem && <AccessProblem>{problem}</AccessProblem>}
        <Field label="New password" required>
          {(p) => <Input {...p} type={type} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Field label="New password again" required>
          {(p) => <Input {...p} type={type} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />}
        </Field>
        <Checkbox checked={show} onChange={setShow}>
          Show the password
        </Checkbox>
        <Button type="submit" loading={busy} disabled={!token} full>
          {busy ? "Saving…" : "Save new password"}
        </Button>
      </AccessForm>
    </AccessCard>
  );
}
