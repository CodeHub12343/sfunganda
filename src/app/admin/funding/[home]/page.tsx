"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { Badge, Banner, Button, Card, EmptyState, Modal, Skeleton, useAdminToast } from "@/components/admin-mobile";
import {
  AGREEMENT_LABEL,
  Balance,
  Contract,
  Plan,
  Signatures,
  SwitchedOff,
  toCents,
  todayISO,
  type Agreement,
  type Movement,
} from "@/components/funding/shared";
import { H2, Items, Label, LinkPills, Muted, Page, Row, Stack, Text, Title, day, money } from "@/components/partner/kit";
import { ApiClientError, api } from "@/lib/api";
import { AgreementForm } from "./AgreementForm";

export const dynamic = "force-dynamic";

type StaffMovement = Movement & {
  note: string;
  approvals: number;
  approvals_needed: number;
  i_requested: boolean;
  i_approved: boolean;
  i_recorded: boolean;
};
export type StaffAgreement = Agreement<StaffMovement> & { fund_id: string; version: number; mine: boolean };
export type Detail = {
  open: boolean;
  currency: string;
  home: { id: string; name: string; status: "active" | "closed" };
  agreements: StaffAgreement[];
  milestones: { id: string; title: string; done: boolean }[];
  funds: { id: string; name: string; balance_cents: number; purpose: string | null }[];
  can: { prepare: boolean; approve: boolean };
};

type Field = "amount" | "paid_on" | "reference" | "reason" | "until" | "full_name";
type Values = Record<Field, string>;
const FIELD: Record<Field, { label: string; type?: string; max: number }> = {
  amount: { label: "Amount that arrived", max: 14 },
  paid_on: { label: "Date the money moved", type: "date", max: 10 },
  reference: { label: "Bank reference", max: 120 },
  reason: { label: "Message", max: 1000 },
  until: { label: "Pause payments until", type: "date", max: 10 },
  full_name: { label: "Your full name, as your signature", max: 160 },
};
type Ask = {
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  fields: Field[];
  start?: Partial<Values>;
  path: string;
  json: (v: Values) => object;
  done: string;
};

const STATE: Record<Movement["status"], string> = {
  reported: "The home says it paid",
  requested: "Waiting for approval",
  approved: "Approved, not in the books yet",
  recorded: "In the books",
  rejected: "Refused",
  reversed: "Reversed",
};

export default function HomeFunding({ params }: { params: Promise<{ home: string }> }) {
  const { home: homeId } = use(params);
  const toast = useAdminToast();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [v, setV] = useState<Values>({} as Values);
  const [form, setForm] = useState<StaffAgreement | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Detail>(`/admin/funding/${homeId}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, [homeId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function send(path: string, json: object, done: string, method = "POST"): Promise<boolean> {
    setBusy(true);
    try {
      setData(await api<Detail>(`/admin/funding/${homeId}/agreements${path}`, { method, json }));
      toast.push({ message: done, tone: "success" });
      return true;
    } catch (e) {
      const field = e instanceof ApiClientError ? Object.values(e.fields ?? {})[0] : null;
      toast.push({ message: field ?? (e instanceof Error ? e.message : "This could not be saved."), tone: "danger" });
      // Someone else may have acted, which is the usual cause.
      void load();
      return false;
    } finally {
      setBusy(false);
    }
  }
  const question = (a: Ask) => {
    setV({ amount: "", paid_on: todayISO(), reference: "", reason: "", until: "", full_name: "", ...a.start });
    setAsk(a);
  };

  if (!data) {
    return (
      <Page>
        {error ? (
          <EmptyState title="Could not open funding" description={error} action={<Button onClick={load}>Try again</Button>} />
        ) : (
          <Skeleton height={260} />
        )}
      </Page>
    );
  }
  const { can, open } = data;
  const milestone = (id: string) => data.milestones.find((m) => m.id === id)?.title ?? "the milestone";
  const filled = ask?.fields.every((f) => (f === "amount" ? toCents(v.amount) !== null : v[f]?.trim()));

  return (
    <Page>
      <Muted data-am-back>
        <Link href="/admin/funding">← Funding</Link>
      </Muted>
      <Row style={{ justifyContent: "space-between" }}>
        <div>
          <Title>Funding: {data.home.name}</Title>
          <LinkPills>
            <Link href={`/admin/partners/${data.home.id}`}>Open the home</Link>
          </LinkPills>
        </div>
        {can.prepare && !form && data.home.status === "active" && <Button onClick={() => setForm("new")}>New agreement</Button>}
      </Row>
      {!open && <SwitchedOff />}

      {form && (
        <Card padding="md">
          <AgreementForm
            data={data}
            existing={form === "new" ? null : form}
            busy={busy}
            cancel={() => setForm(null)}
            save={async (body) => {
              const ok =
                form === "new"
                  ? await send("", body, "Draft saved")
                  : await send(`/${form.id}`, { ...body, version: form.version }, "Draft saved", "PUT");
              if (ok) setForm(null);
            }}
          />
        </Card>
      )}
      {!form && data.agreements.length === 0 && (
        <EmptyState title="No agreement yet" description="Prepare a draft. The home sees nothing until a founder or director signs it." />
      )}

      {data.agreements
        .filter((a) => form === null || form === "new" || form.id !== a.id)
        .map((a) => (
          <Card key={a.id} padding="md">
            <H2>
              {a.title} · {money(a.amount_cents, a.currency)} <Badge tone={AGREEMENT_LABEL[a.status].tone}>{AGREEMENT_LABEL[a.status].label}</Badge>
            </H2>
            <Stack>
              {!a.intact && (
                <Banner tone="danger" title="The signed text has changed">
                  This record no longer matches what was signed. Money is stopped. Ask your developer to investigate.
                </Banner>
              )}
              {!a.reconciled && (
                <Banner tone="danger" title="The payments and the ledger disagree">
                  Money is stopped for this agreement. Ask your developer to investigate.
                </Banner>
              )}
              {a.closing_note && <Text>{a.closing_note}</Text>}

              {a.pauses.filter((p) => p.status === "requested").map((p) => (
                <Banner key={p.id} tone="warning" title="The home asked for a pause">
                  <Text>{p.reason}</Text>
                  {can.prepare && (
                    <Row style={{ marginTop: 10 }}>
                      <Button
                        size="sm"
                        onClick={() =>
                          question({
                            title: "Pause payments?",
                            text: "Payments due before this date move to it. There is no charge or penalty.",
                            confirm: "Pause payments",
                            fields: ["until", "reason"],
                            path: `/${a.id}/pauses/${p.id}`,
                            json: (x) => ({ grant: true, until: x.until, note: x.reason }),
                            done: "Payments paused",
                          })
                        }
                      >
                        Give a pause
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          question({
                            title: "Say no to a pause?",
                            text: "Check that the children’s food, school, health care and housing are safe first. The home sees your message.",
                            confirm: "Say no",
                            fields: ["reason"],
                            path: `/${a.id}/pauses/${p.id}`,
                            json: (x) => ({ grant: false, note: x.reason }),
                            done: "The home has been told",
                          })
                        }
                      >
                        Say no
                      </Button>
                    </Row>
                  )}
                </Banner>
              ))}

              {(a.status === "active" || a.status === "completed") && (
                <>
                  <Balance a={a} />
                  {a.paused_until && <Muted>Payments are paused until {day(a.paused_until)}.</Muted>}
                  <Items>
                    {a.stages.map((s, i) => {
                      const waits = s.milestone_id && !data.milestones.find((m) => m.id === s.milestone_id)?.done;
                      return (
                        <li key={s.id}>
                          <div>
                            <strong>
                              Stage {i + 1}: {s.title}
                            </strong>
                            <small>
                              {money(s.amount_cents, a.currency)}
                              {s.milestone_id && `, after “${milestone(s.milestone_id)}”`}
                            </small>
                          </div>
                          {s.state ? (
                            <Badge tone={s.state === "recorded" ? "success" : "info"}>{s.state === "recorded" ? "Sent" : STATE[s.state]}</Badge>
                          ) : waits ? (
                            <Badge>Milestone not confirmed</Badge>
                          ) : (
                            can.prepare &&
                            open && (
                              <Button size="sm" loading={busy} onClick={() => send(`/${a.id}/releases`, { stage_id: s.id }, "Sent for approval")}>
                                Ask to release
                              </Button>
                            )
                          )}
                        </li>
                      );
                    })}
                  </Items>
                  <Plan a={a} />
                </>
              )}

              {a.movements.length > 0 && (
                <Items>
                  {a.movements.map((m) => (
                    <li key={m.id}>
                      <div>
                        <strong>
                          {m.kind === "release" ? "Release" : "Repayment"} of {money(m.amount_cents, a.currency)}
                        </strong>
                        <small>
                          {[
                            STATE[m.status],
                            m.status === "requested" && m.approvals_needed > 1 && `${m.approvals} of ${m.approvals_needed} approvals`,
                            m.paid_on && day(m.paid_on),
                            m.reference,
                            m.receipt && `receipt ${m.receipt}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        {(m.note || m.reason) && <Text>{m.reason || m.note}</Text>}
                      </div>
                      <MovementActions a={a} m={m} can={can} open={open} question={question} />
                    </li>
                  ))}
                </Items>
              )}

              <details open={a.status === "draft"}>
                <summary style={{ cursor: "pointer", padding: "6px 0", fontSize: 14 }}>
                  Agreement {a.reference}
                </summary>
                <Contract a={a} milestone={milestone} />
              </details>
              <Signatures a={a} />

              <Row>
                {a.status === "draft" && can.prepare && (
                  <Button variant="secondary" onClick={() => setForm(a)}>
                    Edit draft
                  </Button>
                )}
                {a.status === "draft" && can.approve && open && !a.mine && (
                  <Button
                    onClick={() =>
                      question({
                        title: "Sign and offer this agreement?",
                        text: `You sign for Sarah’s Foundation: ${money(a.amount_cents, a.currency)} to ${data.home.name}. The text cannot be changed after this.`,
                        confirm: "Sign and offer",
                        fields: ["full_name"],
                        path: `/${a.id}/offer`,
                        json: (x) => ({ version: a.version, full_name: x.full_name }),
                        done: "Offered to the home",
                      })
                    }
                  >
                    Sign and offer
                  </Button>
                )}
                {(a.status === "draft" || a.status === "offered") && can.prepare && (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      question({
                        title: "Withdraw this agreement?",
                        text: "It stays in the records but can no longer be signed.",
                        confirm: "Withdraw",
                        danger: true,
                        fields: ["reason"],
                        path: `/${a.id}/withdraw`,
                        json: (x) => ({ reason: x.reason }),
                        done: "Agreement withdrawn",
                      })
                    }
                  >
                    Withdraw
                  </Button>
                )}
                {a.status === "active" && can.prepare && open && a.balance_cents > 0 && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      question({
                        title: "Add a repayment",
                        text: "Only for money you can see in the foundation’s bank account. Another person approves it.",
                        confirm: "Send for approval",
                        fields: ["amount", "paid_on", "reference"],
                        path: `/${a.id}/repayments`,
                        json: (x) => ({ amount_cents: toCents(x.amount), paid_on: x.paid_on, reference: x.reference }),
                        done: "Sent for approval",
                      })
                    }
                  >
                    Add a repayment
                  </Button>
                )}
              </Row>
              {a.status === "draft" && a.mine && <Muted>You wrote this, so another founder or director must sign it.</Muted>}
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
            <Button
              variant={ask?.danger ? "danger" : "primary"}
              loading={busy}
              disabled={!filled}
              onClick={async () => {
                if (ask && (await send(ask.path, ask.json(v), ask.done))) setAsk(null);
              }}
            >
              {ask?.confirm}
            </Button>
          </>
        }
      >
        <Stack>
          <Text>{ask?.text}</Text>
          {ask?.fields.map((f) => (
            <Label key={f}>
              {FIELD[f].label}
              {f === "amount" && ` in ${data.currency}`}
              {f === "reason" ? (
                <textarea maxLength={1000} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />
              ) : (
                <input
                  type={FIELD[f].type ?? "text"}
                  inputMode={f === "amount" ? "decimal" : undefined}
                  maxLength={FIELD[f].max}
                  max={f === "paid_on" ? todayISO() : undefined}
                  value={v[f]}
                  onChange={(e) => setV({ ...v, [f]: e.target.value })}
                />
              )}
            </Label>
          ))}
        </Stack>
      </Modal>
    </Page>
  );
}

function MovementActions({
  a,
  m,
  can,
  open,
  question,
}: {
  a: StaffAgreement;
  m: StaffMovement;
  can: Detail["can"];
  open: boolean;
  question: (a: Ask) => void;
}) {
  const at = `/${a.id}/movements/${m.id}`;
  const amount = money(m.amount_cents, a.currency);
  const release = m.kind === "release";
  const live = m.status === "reported" || m.status === "requested" || m.status === "approved";
  const waitingNote =
    m.status === "requested" && can.approve && (m.i_requested || m.i_approved)
      ? "Another person must approve"
      : m.status === "approved" && m.i_approved
        ? "Another person must record it"
        : null;
  return (
    <Row>
      {waitingNote && <Badge>{waitingNote}</Badge>}
      {open && m.status === "reported" && can.prepare && (
        <Button
          size="sm"
          onClick={() =>
            question({
              title: "Has this money arrived?",
              text: `The home says it paid ${amount}. Check the bank account, then correct anything that differs.`,
              confirm: "Send for approval",
              fields: ["amount", "paid_on", "reference"],
              start: { amount: (m.amount_cents / 100).toFixed(2), paid_on: m.paid_on ?? "", reference: m.reference },
              path: `${at}/take-up`,
              json: (x) => ({ amount_cents: toCents(x.amount), paid_on: x.paid_on, reference: x.reference }),
              done: "Sent for approval",
            })
          }
        >
          It arrived
        </Button>
      )}
      {open && m.status === "requested" && can.approve && !m.i_requested && !m.i_approved && (
        <Button
          size="sm"
          onClick={() =>
            question({
              title: `Approve this ${release ? "release" : "repayment"}?`,
              text: release ? `${amount} will leave the foundation’s account.` : `You confirm that ${amount} arrived in the bank.`,
              confirm: "Approve",
              fields: [],
              path: `${at}/approve`,
              json: () => ({}),
              done: "Approved",
            })
          }
        >
          Approve
        </Button>
      )}
      {open && m.status === "approved" && can.prepare && !m.i_approved && (
        <Button
          size="sm"
          onClick={() =>
            question({
              title: release ? "Has the money been sent?" : "Add this to the books?",
              text: release
                ? `This page does not send money. Send ${amount} from the bank first, then record it here.`
                : `${amount} will be taken off what the home owes.`,
              confirm: "Record it",
              fields: release ? ["paid_on", "reference"] : [],
              path: `${at}/record`,
              json: (x) => (release ? { paid_on: x.paid_on, reference: x.reference } : {}),
              done: "Recorded in the books",
            })
          }
        >
          {release ? "Record as sent" : "Record"}
        </Button>
      )}
      {live && can.prepare && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            question({
              title: "Refuse this?",
              text: m.from_home ? "The home sees your message." : "It stays in the history as refused.",
              confirm: "Refuse",
              danger: true,
              fields: ["reason"],
              path: `${at}/reject`,
              json: (x) => ({ reason: x.reason }),
              done: "Refused",
            })
          }
        >
          Refuse
        </Button>
      )}
      {open && m.status === "recorded" && can.approve && !m.i_recorded && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            question({
              title: "Reverse this entry?",
              text: "Only to correct a mistake in the books. It adds an opposite entry and does not move any money. The home sees your message.",
              confirm: "Reverse",
              danger: true,
              fields: ["reason"],
              path: `${at}/reverse`,
              json: (x) => ({ reason: x.reason }),
              done: "Entry reversed",
            })
          }
        >
          Reverse
        </Button>
      )}
    </Row>
  );
}
