"use client";

import { useState } from "react";
import { Banner, Button } from "@/components/admin-mobile";
import { toCents } from "@/components/funding/shared";
import { H2, Label, Muted, Row, Stack, Two, money } from "@/components/partner/kit";
import type { Detail, StaffAgreement } from "./page";

type Stage = { title: string; amount: string; milestone_id: string };
type Due = { due_on: string; amount: string };
const text = (cents: number) => (cents / 100).toFixed(2);

export function AgreementForm({
  data,
  existing,
  busy,
  cancel,
  save,
}: {
  data: Detail;
  existing: StaffAgreement | null;
  busy: boolean;
  cancel: () => void;
  save: (body: object) => void;
}) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [terms, setTerms] = useState(existing?.terms ?? "");
  const [fund, setFund] = useState(existing?.fund_id ?? "");
  const [amount, setAmount] = useState(existing ? text(existing.amount_cents) : "");
  const [stages, setStages] = useState<Stage[]>(
    existing?.stages.map((s) => ({ title: s.title, amount: text(s.amount_cents), milestone_id: s.milestone_id ?? "" })) ?? [
      { title: "", amount: "", milestone_id: "" },
    ]
  );
  const [dues, setDues] = useState<Due[]>(
    existing?.schedule.map((s) => ({ due_on: s.due_on, amount: text(s.amount_cents) })) ?? [{ due_on: "", amount: "" }]
  );

  const total = toCents(amount);
  const sum = (rows: { amount: string }[]) => rows.reduce((n, r) => n + (toCents(r.amount) ?? 0), 0);
  const gap = (rows: { amount: string }[]) => {
    const d = (total ?? 0) - sum(rows);
    return d === 0 ? null : d > 0 ? `${money(d, data.currency)} still to add` : `${money(-d, data.currency)} too much`;
  };
  const ordered = dues.every((d, i) => i === 0 || !d.due_on || d.due_on > dues[i - 1]!.due_on);
  const complete =
    title.trim() && terms.trim() && fund && total !== null && !gap(stages) && !gap(dues) && ordered &&
    stages.every((s) => s.title.trim() && toCents(s.amount)) && dues.every((d) => d.due_on && toCents(d.amount));

  const put = <T,>(rows: T[], i: number, part: Partial<T>) => rows.map((r, n) => (n === i ? { ...r, ...part } : r));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({
          title,
          terms,
          fund_id: fund,
          amount_cents: total,
          stages: stages.map((s) => ({ title: s.title, amount_cents: toCents(s.amount), milestone_id: s.milestone_id || null })),
          schedule: dues.map((d) => ({ due_on: d.due_on, amount_cents: toCents(d.amount) })),
        });
      }}
    >
      <H2>{existing ? `Edit ${existing.reference}` : "New agreement"}</H2>
      <Stack>
        <Label>
          Title
          <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Label>
        <Two>
          <Label>
            Full amount in {data.currency}
            <input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <small>The home repays exactly what it receives. No interest is added.</small>
          </Label>
          <Label>
            Money comes from
            <select required value={fund} onChange={(e) => setFund(e.target.value)}>
              <option value="">Choose a fund</option>
              {data.funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({money(f.balance_cents, data.currency)})
                </option>
              ))}
            </select>
            <small>{data.funds.find((f) => f.id === fund)?.purpose ?? "Do not use money that donors gave for something else."}</small>
          </Label>
        </Two>
        {data.funds.length === 0 && (
          <Banner tone="warning" title="There is no fund to use">
            Create a general or restricted fund in Finance first.
          </Banner>
        )}
        <Label>
          Agreement text
          <textarea required maxLength={60000} style={{ minHeight: 220 }} value={terms} onChange={(e) => setTerms(e.target.value)} />
          <small>Paste the text your lawyer approved. The amount, stages and dates below are added to it.</small>
        </Label>

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <H2 as="legend">Release in stages</H2>
          <Stack>
            {stages.map((s, i) => (
              <Row key={i} style={{ alignItems: "flex-end" }}>
                <Label style={{ flex: "2 1 180px" }}>
                  Stage {i + 1}
                  <input required maxLength={200} value={s.title} onChange={(e) => setStages(put(stages, i, { title: e.target.value }))} />
                </Label>
                <Label style={{ flex: "1 1 110px" }}>
                  Amount
                  <input required inputMode="decimal" value={s.amount} onChange={(e) => setStages(put(stages, i, { amount: e.target.value }))} />
                </Label>
                <Label style={{ flex: "2 1 180px" }}>
                  Only after
                  <select value={s.milestone_id} onChange={(e) => setStages(put(stages, i, { milestone_id: e.target.value }))}>
                    <option value="">No milestone</option>
                    {data.milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </Label>
                {stages.length > 1 && (
                  <Button type="button" size="sm" variant="ghost" aria-label={`Remove stage ${i + 1}`} onClick={() => setStages(stages.filter((_, n) => n !== i))}>
                    Remove
                  </Button>
                )}
              </Row>
            ))}
            <Row>
              <Button type="button" size="sm" variant="secondary" disabled={stages.length >= 20} onClick={() => setStages([...stages, { title: "", amount: "", milestone_id: "" }])}>
                Add stage
              </Button>
              {total !== null && gap(stages) && <Muted role="status">{gap(stages)}</Muted>}
            </Row>
          </Stack>
        </fieldset>

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <H2 as="legend">Repayments</H2>
          <Stack>
            {dues.map((d, i) => (
              <Row key={i} style={{ alignItems: "flex-end" }}>
                <Label style={{ flex: "1 1 150px" }}>
                  Date {i + 1}
                  <input type="date" required value={d.due_on} onChange={(e) => setDues(put(dues, i, { due_on: e.target.value }))} />
                </Label>
                <Label style={{ flex: "1 1 110px" }}>
                  Amount
                  <input required inputMode="decimal" value={d.amount} onChange={(e) => setDues(put(dues, i, { amount: e.target.value }))} />
                </Label>
                {dues.length > 1 && (
                  <Button type="button" size="sm" variant="ghost" aria-label={`Remove repayment ${i + 1}`} onClick={() => setDues(dues.filter((_, n) => n !== i))}>
                    Remove
                  </Button>
                )}
              </Row>
            ))}
            <Row>
              <Button type="button" size="sm" variant="secondary" disabled={dues.length >= 120} onClick={() => setDues([...dues, { due_on: "", amount: "" }])}>
                Add repayment
              </Button>
              {total !== null && gap(dues) && <Muted role="status">{gap(dues)}</Muted>}
              {!ordered && <Muted role="status">Put the dates in order</Muted>}
            </Row>
          </Stack>
        </fieldset>

        <Row>
          <Button type="submit" loading={busy} disabled={!complete}>
            Save draft
          </Button>
          <Button type="button" variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        </Row>
      </Stack>
    </form>
  );
}
