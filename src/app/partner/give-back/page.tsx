"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Banner, Button, Card, EmptyState, Skeleton, useAdminToast } from "@/components/admin-mobile";
import { GIFT_LABEL, GiftTrail, ReviewFigures, type Gift, type Review } from "@/components/funding/payForward";
import { H2, Label, Muted, Page, Stack, Text, Title, money } from "@/components/partner/kit";
import { usePartner } from "@/components/partner/PartnerShell";
import { ApiClientError, api } from "@/lib/api";

type HomeGift = Gift & { review: Review | null };
type GiveBack = { open: boolean; base_currency: string; gifts: HomeGift[] };
type Act = (path: string, json: object, done: string) => Promise<void>;

const said = (e: unknown) =>
  e instanceof ApiClientError ? (Object.values(e.fields ?? {})[0] ?? e.message) : "Check your internet connection and try again.";

export default function GiveBackPage() {
  const toast = useAdminToast();
  const { data: dash, reload } = usePartner();
  const [data, setData] = useState<GiveBack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<GiveBack>("/partner/give-back"));
      setError(null);
    } catch (e) {
      setError(said(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const act: Act = async (path, json, done) => {
    setBusy(true);
    try {
      setData(await api<GiveBack>(`/partner/give-back/${path}`, { json }));
      toast.push({ message: done, tone: "success" });
      void reload();
    } catch (e) {
      toast.push({ message: said(e), tone: "danger" });
      void load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <div>
        <Title>Helping the next home</Title>
        <Muted>Your children come first. You are only asked when your reserve is safe, and you can always say no.</Muted>
      </div>
      {error && !data ? (
        <EmptyState title="Could not load this page" description={error} action={<Button onClick={load}>Try again</Button>} />
      ) : !data ? (
        <Skeleton height={240} />
      ) : data.gifts.length === 0 ? (
        <EmptyState
          title="Nothing to decide yet"
          description="When your home earns more than it needs and has a safe reserve, the foundation may suggest a gift to another home."
        />
      ) : (
        data.gifts.map((g) => (
          <Card key={g.id} padding="md">
            <H2>
              {money(g.amount_cents, g.currency)} for {g.recipient}{" "}
              <Badge tone={GIFT_LABEL[g.status].tone}>
                {g.status === "approved" ? "For you to decide" : g.status === "declined" ? "You said no" : GIFT_LABEL[g.status].label}
              </Badge>
            </H2>
            <Stack>
              {g.reason && <Text>{g.reason}</Text>}
              {!data.open && (g.status === "approved" || g.status === "accepted") && (
                <Banner tone="info" title="This is not open yet">
                  The foundation is finishing its legal review. Please do not send any money.
                </Banner>
              )}
              {g.status !== "approved" && <GiftTrail g={g} home={dash.home.name} base={data.base_currency} />}
              {g.review && (
                <details open={g.status === "approved"}>
                  <summary style={{ cursor: "pointer", padding: "8px 0", fontSize: 14 }}>How the amount was worked out</summary>
                  <ReviewFigures r={g.review} />
                </details>
              )}
              {(g.status === "approved" || g.status === "accepted") && <Decide g={g} open={data.open} act={act} busy={busy} />}
            </Stack>
          </Card>
        ))
      )}
    </Page>
  );
}

function Decide({ g, open, act, busy }: { g: HomeGift; open: boolean; act: Act; busy: boolean }) {
  const [agree, setAgree] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      {open && g.status === "accepted" && <Muted>Send the money to the foundation’s bank account. We will confirm when it arrives.</Muted>}
      {open && g.status === "approved" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(`${g.id}/accept`, { agree }, "Thank you. The foundation has been told.");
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
              The numbers are right, our children have what they need, and our home wants to give this.
            </label>
            <div>
              <Button type="submit" loading={busy} disabled={!agree}>
                Yes, help {g.recipient}
              </Button>
            </div>
          </Stack>
        </form>
      )}
      <details>
        <summary style={{ cursor: "pointer", padding: "8px 0", fontSize: 14 }}>
          {g.status === "accepted" ? "We changed our mind" : "Not this time"}
        </summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(`${g.id}/decline`, { reason }, "That is fine. The foundation has been told.");
          }}
        >
          <Stack>
            <Label>
              Tell us why
              <textarea required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Label>
            <div>
              <Button type="submit" variant="secondary" loading={busy} disabled={!reason.trim()}>
                Say no to this gift
              </Button>
            </div>
          </Stack>
        </form>
      </details>
    </>
  );
}
