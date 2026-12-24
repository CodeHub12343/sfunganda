"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { Badge, Banner, Button, Card, EmptyState, Modal, Skeleton, useAdminToast } from "@/components/admin-mobile";
import {
  GIFT_LABEL,
  GiftTrail,
  PayForwardOff,
  ReviewFigures,
  type Gift,
  type Review,
  type Rules,
} from "@/components/funding/payForward";
import { toCents, todayISO } from "@/components/funding/shared";
import { H2, Label, LinkPills, Muted, Page, Row, Stack, Text, Title, day, money } from "@/components/partner/kit";
import { ApiClientError, api } from "@/lib/api";

export const dynamic = "force-dynamic";

type StaffGift = Gift & {
  received_reference: string;
  passed_reference: string;
  approvals: number;
  approvals_needed: number;
  mine: { proposed: boolean; approved: boolean; received: boolean; cleared: boolean; passed: boolean };
};
type StaffReview = Review & { note: string; decision_note: string; created_at: string; mine: boolean; used: boolean; current: boolean };
type Detail = {
  open: boolean;
  base_currency: string;
  home: { id: string; name: string; currency: string };
  rules: Rules | null;
  blocked: string | null;
  reviews: StaffReview[];
  gifts: StaffGift[];
  lineup: { id: string; name: string; country: string }[];
  can: { prepare: boolean; approve: boolean };
};

type Field = "amount" | "date" | "reference" | "note" | "recipient";
type Values = Record<Field, string>;
type Ask = {
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  /** Field, its label, and for amounts the currency. */
  fields: [Field, string][];
  /** Zero is a real answer for a reserve, never for a payment. */
  zero?: boolean;
  start?: Partial<Values>;
  path: string;
  json: (v: Values) => object;
  done: string;
};
const cents = (text: string, zero = false) => (zero && /^0+(\.0{1,2})?$/.test(text.trim()) ? 0 : toCents(text));

export default function HomePayForward({ params }: { params: Promise<{ home: string }> }) {
  const { home: homeId } = use(params);
  const toast = useAdminToast();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [v, setV] = useState<Values>({} as Values);

  const load = useCallback(async () => {
    try {
      setData(await api<Detail>(`/admin/pay-forward/homes/${homeId}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, [homeId]);
  useEffect(() => {
    void load();
  }, [load]);

  const question = (a: Ask) => {
    setV({ amount: "", date: todayISO(), reference: "", note: "", recipient: "", ...a.start });
    setAsk(a);
  };
  async function send(a: Ask) {
    setBusy(true);
    try {
      setData(await api<Detail>(`/admin/pay-forward/homes/${homeId}${a.path}`, { json: a.json(v) }));
      toast.push({ message: a.done, tone: "success" });
      setAsk(null);
    } catch (e) {
      const field = e instanceof ApiClientError ? Object.values(e.fields ?? {})[0] : null;
      toast.push({ message: field ?? (e instanceof Error ? e.message : "This could not be saved."), tone: "danger" });
      void load();
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <Page>
        {error ? (
          <EmptyState title="Could not open this home" description={error} action={<Button onClick={load}>Try again</Button>} />
        ) : (
          <Skeleton height={260} />
        )}
      </Page>
    );
  }
  const { home, can, open } = data;
  const filled = ask?.fields.every(([f]) => (f === "amount" ? cents(v.amount, ask.zero) !== null : v[f]?.trim()));

  return (
    <Page>
      <Muted data-am-back>
        <Link href="/admin/pay-forward">← Pay it forward</Link>
      </Muted>
      <Row style={{ justifyContent: "space-between" }}>
        <div>
          <Title>{home.name}</Title>
          <LinkPills>
            <Link href={`/admin/partners/${home.id}`}>Open the home</Link>
          </LinkPills>
        </div>
        {can.prepare && !data.blocked && (
          <Button
            onClick={() =>
              question({
                title: "Review this home",
                text: "The income and costs come from its approved reports. Enter the reserve you can see on a bank statement today.",
                confirm: "Work it out",
                fields: [
                  ["amount", `Reserve in ${home.currency}`],
                  ["date", "Date you saw it"],
                  ["note", "How you checked it"],
                ],
                zero: true,
                path: "/reviews",
                json: (x) => ({ reserve_cents: cents(x.amount, true), reserve_seen_on: x.date, note: x.note }),
                done: "Review saved",
              })
            }
          >
            New review
          </Button>
        )}
      </Row>
      {!open && <PayForwardOff />}
      {data.blocked && (
        <Banner tone="info" title="This home cannot be reviewed now">
          {data.blocked.charAt(0).toUpperCase() + data.blocked.slice(1)}.
        </Banner>
      )}

      {data.gifts.map((g) => (
        <Card key={g.id} padding="md">
          <H2>
            {money(g.amount_cents, g.currency)} for {g.recipient} <Badge tone={GIFT_LABEL[g.status].tone}>{GIFT_LABEL[g.status].label}</Badge>
          </H2>
          <Stack>
            <Muted>{[g.reference, g.received_reference, g.passed_reference].filter(Boolean).join(" · ")}</Muted>
            {g.reason && <Text>{g.reason}</Text>}
            <GiftTrail g={g} home={home.name} base={data.base_currency} />
            <GiftActions g={g} data={data} question={question} />
          </Stack>
        </Card>
      ))}

      {data.reviews.length === 0 && !data.blocked && (
        <EmptyState title="No review yet" description="A review checks the surplus and the reserve before any gift is suggested." />
      )}
      {data.reviews.map((r) => (
        <Card key={r.id} padding="md">
          <H2>
            Review of {day(r.created_at)}{" "}
            <Badge tone={r.status === "approved" ? "success" : r.status === "submitted" ? "warning" : "neutral"}>
              {r.status === "approved" ? "Approved" : r.status === "submitted" ? "Waiting for a second person" : "Not approved"}
            </Badge>
          </H2>
          <Stack>
            <ReviewFigures r={r} />
            <Text>{r.note}</Text>
            {r.decision_note && <Text>{r.decision_note}</Text>}
            {!r.current && <Muted>The rules changed after this review, so it can no longer be used.</Muted>}
            {r.status === "submitted" && can.approve && !r.mine && (
              <Row>
                {[true, false].map((approve) =>
                  approve && (r.result.limit_cents === 0 || !r.current) ? null : (
                    <Button
                      key={String(approve)}
                      variant={approve ? "primary" : "ghost"}
                      onClick={() =>
                        question({
                          title: approve ? "Approve this review?" : "Turn this review down?",
                          text: approve
                            ? "You confirm that the children are safe and the numbers are right. This does not move any money."
                            : "It stays in the records.",
                          confirm: approve ? "Approve review" : "Turn down",
                          danger: !approve,
                          fields: [["note", "What you checked"]],
                          path: `/reviews/${r.id}/decision`,
                          json: (x) => ({ approve, note: x.note }),
                          done: approve ? "Review approved" : "Review turned down",
                        })
                      }
                    >
                      {approve ? "Approve" : "Turn down"}
                    </Button>
                  )
                )}
              </Row>
            )}
            {r.status === "submitted" && r.mine && <Muted>You made this review, so another founder or director must decide.</Muted>}
            {r.status === "approved" && r.current && !r.used && can.prepare && (
              data.lineup.length === 0 ? (
                <Muted>No other home is on the public lineup yet, so there is nobody to help.</Muted>
              ) : (
                <div>
                  <Button
                    onClick={() =>
                      question({
                        title: "Suggest a gift",
                        text: `Up to ${money(r.result.limit_cents, r.currency)}. A founder or director approves it, then the home decides for itself.`,
                        confirm: "Send for approval",
                        fields: [
                          ["recipient", "Home to help"],
                          ["amount", `Amount in ${r.currency}`],
                        ],
                        path: "/gifts",
                        json: (x) => ({ assessment_id: r.id, recipient_id: x.recipient, amount_cents: cents(x.amount) }),
                        done: "Sent for approval",
                      })
                    }
                  >
                    Suggest a gift
                  </Button>
                </div>
              )
            )}
          </Stack>
        </Card>
      ))}

      <Modal
        open={ask !== null}
        onClose={() => setAsk(null)}
        title={ask?.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsk(null)}>
              Cancel
            </Button>
            <Button variant={ask?.danger ? "danger" : "primary"} loading={busy} disabled={!filled} onClick={() => ask && send(ask)}>
              {ask?.confirm}
            </Button>
          </>
        }
      >
        <Stack>
          <Text>{ask?.text}</Text>
          {ask?.fields.map(([f, label]) => {
            const set = (e: { target: { value: string } }) => setV({ ...v, [f]: e.target.value });
            return (
              <Label key={f}>
                {label}
                {f === "note" ? (
                  <textarea maxLength={1000} value={v.note} onChange={set} />
                ) : f === "recipient" ? (
                  <select value={v.recipient} onChange={set}>
                    <option value="">Choose</option>
                    {data.lineup.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}, {l.country}
                      </option>
                    ))}
                  </select>
                ) : f === "date" ? (
                  <input type="date" max={todayISO()} value={v.date} onChange={set} />
                ) : (
                  <input inputMode={f === "amount" ? "decimal" : undefined} maxLength={f === "amount" ? 16 : 120} value={v[f]} onChange={set} />
                )}
              </Label>
            );
          })}
        </Stack>
      </Modal>
    </Page>
  );
}

function GiftActions({ g, data, question }: { g: StaffGift; data: Detail; question: (a: Ask) => void }) {
  const { can, open, base_currency: base, home } = data;
  const at = `/gifts/${g.id}`;
  const held = money(g.received_cents ?? 0, base);
  const early = g.status === "proposed" || g.status === "approved" || g.status === "accepted";
  const booked = g.status === "received" || g.status === "cleared" || g.status === "passed_on";
  const note =
    (g.status === "proposed" && g.mine.proposed && "Another person must approve") ||
    (g.status === "accepted" && g.mine.approved && "Another person must record the money") ||
    (g.status === "received" && (g.mine.received || g.mine.cleared) && "Another person must approve passing it on") ||
    (g.status === "cleared" && g.mine.cleared && "Another person must record it");
  const payment: Ask["fields"] = [
    ["date", "Date the money moved"],
    ["reference", "Bank reference"],
  ];
  return (
    <>
      {g.status === "received" && g.approvals_needed > 1 && (
        <Muted>
          {g.approvals} of {g.approvals_needed} approvals to pass it on
        </Muted>
      )}
      <Row>
        {note && <Badge>{note}</Badge>}
        {open && g.status === "proposed" && can.approve && !g.mine.proposed && (
          <Button
            onClick={() =>
              question({
                title: "Approve this gift?",
                text: `${home.name} will be asked whether it wants to help ${g.recipient}. Nothing moves unless the home agrees.`,
                confirm: "Approve gift",
                fields: [],
                path: `${at}/approve`,
                json: () => ({}),
                done: "The home has been asked",
              })
            }
          >
            Approve
          </Button>
        )}
        {open && g.status === "accepted" && can.prepare && !g.mine.approved && (
          <Button
            onClick={() =>
              question({
                title: "Has the money arrived?",
                text: `The home gives ${money(g.amount_cents, g.currency)}. Enter what reached the foundation’s account, in ${base}.`,
                confirm: "Record it",
                fields: [["amount", `Amount that arrived, in ${base}`], ...payment],
                path: `${at}/received`,
                json: (x) => ({ received_cents: cents(x.amount), paid_on: x.date, reference: x.reference }),
                done: "Recorded in the books",
              })
            }
          >
            It arrived
          </Button>
        )}
        {open && g.status === "received" && can.approve && !g.mine.received && !g.mine.cleared && (
          <Button
            onClick={() =>
              question({
                title: "Approve passing it on?",
                text: `${held} will go to ${g.recipient}.`,
                confirm: "Approve payment",
                fields: [],
                path: `${at}/clear`,
                json: () => ({}),
                done: "Approved",
              })
            }
          >
            Approve passing it on
          </Button>
        )}
        {open && g.status === "cleared" && can.prepare && !g.mine.cleared && (
          <Button
            onClick={() =>
              question({
                title: "Has the money been sent?",
                text: `This page does not send money. Send ${held} to ${g.recipient} from the bank first, then record it here.`,
                confirm: "Record it",
                fields: payment,
                path: `${at}/passed-on`,
                json: (x) => ({ paid_on: x.date, reference: x.reference }),
                done: "Recorded in the books",
              })
            }
          >
            Record as sent
          </Button>
        )}
        {early && can.prepare && (
          <Button
            variant="ghost"
            onClick={() =>
              question({
                title: "Stop this gift?",
                text: "It stays in the records. If the home already knows about it, it sees your message.",
                confirm: "Stop gift",
                danger: true,
                fields: [["note", "Message"]],
                path: `${at}/refuse`,
                json: (x) => ({ reason: x.note }),
                done: "Gift stopped",
              })
            }
          >
            Stop
          </Button>
        )}
        {open && booked && can.approve && !(g.status === "passed_on" ? g.mine.passed : g.mine.received) && (
          <Button
            variant="ghost"
            onClick={() =>
              question({
                title: "Correct the last entry?",
                text: "Only for a mistake in the books. It adds an opposite entry and goes back one step. It does not move any money.",
                confirm: "Correct it",
                danger: true,
                fields: [["note", "What was wrong"]],
                path: `${at}/undo`,
                json: (x) => ({ reason: x.note }),
                done: "Entry corrected",
              })
            }
          >
            Correct a mistake
          </Button>
        )}
      </Row>
    </>
  );
}
