"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Banner, Button, Card, EmptyState, Skeleton, useAdminToast } from "@/components/admin-mobile";
import {
  AGREEMENT_LABEL,
  Balance,
  Contract,
  Plan,
  Signatures,
  toCents,
  todayISO,
  type Agreement,
  type Movement,
} from "@/components/funding/shared";
import { H2, Items, Label, Muted, Page, Row, Stack, Text, Title, day, money } from "@/components/partner/kit";
import { usePartner } from "@/components/partner/PartnerShell";
import { ApiClientError, api } from "@/lib/api";

type Funding = { open: boolean; agreements: Agreement[] };
type Act = (name: string, path: string, json: object, done: string) => Promise<boolean>;

const said = (e: unknown) =>
  e instanceof ApiClientError ? (Object.values(e.fields ?? {})[0] ?? e.message) : "Check your internet connection and try again.";

export default function FundingPage() {
  const toast = useAdminToast();
  const { reload } = usePartner();
  const [data, setData] = useState<Funding | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Funding>("/partner/funding"));
      setError(null);
    } catch (e) {
      setError(said(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const act: Act = async (name, path, json, done) => {
    setBusy(name);
    try {
      setData(await api<Funding>(`/partner/funding/${path}`, { json }));
      toast.push({ message: done, tone: "success" });
      void reload();
      return true;
    } catch (e) {
      toast.push({ message: said(e), tone: "danger" });
      void load();
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page>
      <div>
        <Title>Funding and repayments</Title>
        <Muted>The children always come first. If a payment would put them at risk, ask for a pause.</Muted>
      </div>
      {error ? (
        <EmptyState title="Could not load your funding" description={error} action={<Button onClick={load}>Try again</Button>} />
      ) : !data ? (
        <Skeleton height={240} />
      ) : data.agreements.length === 0 ? (
        <EmptyState
          title="No funding agreement yet"
          description="When the foundation offers one, you can read it here and decide. Nothing is agreed until you sign."
        />
      ) : (
        data.agreements.map((a) => <One key={a.id} a={a} open={data.open} act={act} busy={busy} />)
      )}
    </Page>
  );
}

function One({ a, open, act, busy }: { a: Agreement; open: boolean; act: Act; busy: string | null }) {
  const { data } = usePartner();
  const milestone = (id: string) => data.milestones.find((m) => m.id === id)?.title ?? "the milestone";
  const look = AGREEMENT_LABEL[a.status];
  const running = a.status === "active" || a.status === "completed";
  const asked = a.pauses.find((p) => p.status === "requested");
  const answer = a.pauses.at(-1);
  return (
    <Card padding="md">
      <H2>
        {a.title} <Badge tone={look.tone}>{a.status === "offered" ? "For you to decide" : look.label}</Badge>
      </H2>
      <Stack>
        {a.closing_note && <Text>{a.closing_note}</Text>}
        {!open && (a.status === "offered" || a.status === "active") && (
          <Banner tone="info" title="Funding is not open yet">
            The foundation is finishing its legal review. You can read everything here and ask for a pause.
          </Banner>
        )}
        {running && (
          <>
            <Balance a={a} />
            {a.paused_until && (
              <Banner tone="success" title={`Payments are paused until ${day(a.paused_until)}`}>
                {answer?.note}
              </Banner>
            )}
            {asked && (
              <Banner tone="info" title="You asked for a pause">
                The foundation will answer soon.
              </Banner>
            )}
            {!asked && answer?.status === "declined" && (
              <Banner tone="warning" title="About your request to pause">
                {answer.note}
              </Banner>
            )}
            <Plan a={a} />
            <History a={a} />
          </>
        )}
        {a.status === "offered" ? (
          <Decide a={a} open={open} act={act} busy={busy} milestone={milestone} />
        ) : (
          <details>
            <summary style={{ cursor: "pointer", padding: "8px 0", fontSize: 14 }}>Read the agreement</summary>
            <Contract a={a} milestone={milestone} />
          </details>
        )}
        <Signatures a={a} />
        {a.status === "active" && open && a.balance_cents > 0 && <Pay a={a} act={act} busy={busy} />}
        {a.status === "active" && !asked && a.balance_cents > 0 && <Pause a={a} act={act} busy={busy} />}
      </Stack>
    </Card>
  );
}

const WORD: Record<Movement["status"], string> = {
  reported: "You told us, we are checking",
  requested: "Being checked",
  approved: "Being checked",
  recorded: "",
  rejected: "Not accepted",
  reversed: "Corrected",
};
function History({ a }: { a: Agreement }) {
  const shown = a.movements.filter((m) => m.status === "recorded" || m.status === "reversed" || m.kind === "repayment");
  if (shown.length === 0) return <Muted>No money has moved yet.</Muted>;
  return (
    <Items>
      {shown.map((m) => (
        <li key={m.id}>
          <div>
            <strong>
              {m.kind === "release" ? "Received" : "Paid"} {money(m.amount_cents, a.currency)}
            </strong>
            <small>
              {[m.paid_on && day(m.paid_on), m.reference, m.receipt && `receipt ${m.receipt}`].filter(Boolean).join(" · ")}
            </small>
            {m.reason && <Text>{m.reason}</Text>}
          </div>
          <Badge tone={m.status === "recorded" ? "success" : m.status === "rejected" ? "danger" : "info"}>
            {m.status === "recorded" ? (m.kind === "release" ? "Sent to you" : "Confirmed") : WORD[m.status]}
          </Badge>
        </li>
      ))}
    </Items>
  );
}

function Decide({ a, open, act, busy, milestone }: { a: Agreement; open: boolean; act: Act; busy: string | null; milestone: (id: string) => string }) {
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <Muted>
        Read all of it. Show it to your committee or a lawyer if you can. You do not have to sign, and saying no does not
        close your dashboard.
      </Muted>
      <Contract a={a} milestone={milestone} />
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act("sign", `${a.id}/sign`, { full_name: name, hash: a.hash, agree }, "Signed. The foundation has been told.");
          }}
        >
          <Stack>
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 15, lineHeight: 1.5 }}>
              <input
                type="checkbox"
                required
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
                style={{ width: 22, height: 22, flex: "none" }}
              />
              I have read this agreement and I am allowed to sign it for our home.
            </label>
            <Label>
              Your full name
              <input required maxLength={160} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </Label>
            <div>
              <Button type="submit" loading={busy === "sign"} disabled={!agree || !name.trim()}>
                Sign agreement
              </Button>
            </div>
          </Stack>
        </form>
      )}
      <details>
        <summary style={{ cursor: "pointer", padding: "8px 0", fontSize: 14 }}>I do not want to sign</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act("decline", `${a.id}/decline`, { reason }, "The foundation has been told.");
          }}
        >
          <Stack>
            <Label>
              Tell us why
              <textarea required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Label>
            <div>
              <Button type="submit" variant="secondary" loading={busy === "decline"} disabled={!reason.trim()}>
                Say no to this agreement
              </Button>
            </div>
          </Stack>
        </form>
      </details>
    </>
  );
}

function Pay({ a, act, busy }: { a: Agreement; act: Act; busy: string | null }) {
  const empty = { amount: "", paid_on: todayISO(), reference: "" };
  const [f, setF] = useState(empty);
  const cents = toCents(f.amount);
  const wrong = f.amount !== "" && (cents === null ? "Write a number, for example 150.00" : cents > a.balance_cents ? "This is more than you owe" : "");
  return (
    <details>
      <summary style={{ cursor: "pointer", padding: "8px 0", fontSize: 15, fontWeight: 600 }}>Tell us about a payment you made</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const json = { amount_cents: cents, paid_on: f.paid_on, reference: f.reference };
          if (await act("pay", `${a.id}/payments`, json, "Thank you. We will check that it arrived.")) setF(empty);
        }}
      >
        <Stack>
          <Muted>This does not send any money. Pay by bank first, then fill this in.</Muted>
          <Label>
            Amount in {a.currency}
            <input required inputMode="decimal" value={f.amount} aria-invalid={!!wrong} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            {wrong && <em role="alert">{wrong}</em>}
          </Label>
          <Label>
            Date you paid
            <input type="date" required max={todayISO()} value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} />
          </Label>
          <Label>
            Bank or mobile money reference
            <input required maxLength={120} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
          </Label>
          <div>
            <Button type="submit" loading={busy === "pay"} disabled={cents === null || !!wrong || !f.reference.trim()}>
              Send to the foundation
            </Button>
          </div>
        </Stack>
      </form>
    </details>
  );
}

function Pause({ a, act, busy }: { a: Agreement; act: Act; busy: string | null }) {
  const [reason, setReason] = useState("");
  return (
    <details>
      <summary style={{ cursor: "pointer", padding: "8px 0", fontSize: 15, fontWeight: 600 }}>Ask for a pause in payments</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act("pause", `${a.id}/pause`, { reason }, "Your request was sent.")) setReason("");
        }}
      >
        <Stack>
          <Muted>Ask as early as you can. There is no extra charge for asking.</Muted>
          <Label>
            What has happened?
            <textarea required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Label>
          <Row>
            <Button type="submit" variant="secondary" loading={busy === "pause"} disabled={!reason.trim()}>
              Ask for a pause
            </Button>
          </Row>
        </Stack>
      </form>
    </details>
  );
}
