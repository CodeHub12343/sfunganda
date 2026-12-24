"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge, Banner, Button, Card, EmptyState, Skeleton, useAdminToast } from "@/components/admin-mobile";
import {
  BASIS_LABEL,
  GIFT_LABEL,
  PayForwardOff,
  Unseen,
  type Gift,
  type Rules,
  type SurplusBasis,
} from "@/components/funding/payForward";
import { Figures, H2, Items, Label, Muted, Page, Row, Stack, Text, Title, day, money } from "@/components/partner/kit";
import { ApiClientError, api } from "@/lib/api";

export const dynamic = "force-dynamic";

type List = {
  open: boolean;
  base_currency: string;
  rules: Rules | null;
  waiting_rules: Rules | null;
  funds: { id: string; name: string }[];
  homes: { id: string; name: string }[];
  gifts: (Gift & { home_id: string; home: string })[];
  can: { approve: boolean };
};

export default function PayForwardPage() {
  const toast = useAdminToast();
  const [data, setData] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<List>("/admin/pay-forward"));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function send(path: string, json: object, done: string) {
    setBusy(true);
    try {
      setData(await api<List>(`/admin/pay-forward${path}`, { json }));
      toast.push({ message: done, tone: "success" });
      setEditing(false);
    } catch (e) {
      const field = e instanceof ApiClientError ? Object.values(e.fields ?? {})[0] : null;
      toast.push({ message: field ?? (e instanceof Error ? e.message : "This could not be saved."), tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <div>
        <Title>Pay it forward</Title>
        <Muted>When a home is safely self-sustaining, it can help the next one.</Muted>
      </div>
      {error && !data ? (
        <EmptyState title="Could not load pay it forward" description={error} action={<Button onClick={load}>Try again</Button>} />
      ) : !data ? (
        <Skeleton height={260} />
      ) : (
        <>
          {!data.open && <PayForwardOff />}
          <Card padding="md">
            <H2>The rules</H2>
            <Stack>
              {data.rules ? (
                <RulesTable r={data.rules} funds={data.funds} />
              ) : (
                <Text>
                  No rules are in use, so no home can be reviewed. The founder decides how big the reserve must be, what
                  counts as surplus and what share is passed on.
                </Text>
              )}
              {data.waiting_rules && (
                <Banner tone="warning" title="New rules are waiting for a second person">
                  <RulesTable r={data.waiting_rules} funds={data.funds} />
                  {data.can.approve && !data.waiting_rules.mine && (
                    <Button
                      size="sm"
                      loading={busy}
                      onClick={() => send(`/rules/${data.waiting_rules!.id}/confirm`, {}, "The rules are now in use")}
                    >
                      Confirm these rules
                    </Button>
                  )}
                  {data.waiting_rules.mine && <Text>You entered these, so another founder or director must confirm them.</Text>}
                </Banner>
              )}
              {data.can.approve &&
                (editing ? (
                  <RulesForm
                    funds={data.funds}
                    busy={busy}
                    cancel={() => setEditing(false)}
                    save={(body) => send("/rules", body, "Saved. Another person must confirm them.")}
                  />
                ) : (
                  <div>
                    <Button variant="secondary" onClick={() => setEditing(true)}>
                      {data.rules ? "Change the rules" : "Enter the rules"}
                    </Button>
                  </div>
                ))}
            </Stack>
          </Card>

          <Card padding="md">
            <H2>Homes</H2>
            {data.homes.length === 0 ? (
              <Muted>There are no partner homes yet.</Muted>
            ) : (
              <Items>
                {data.homes.map((h) => (
                  <li key={h.id}>
                    <strong>{h.name}</strong>
                    <Link href={`/admin/pay-forward/${h.id}`} style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 14, fontWeight: 600, color: "var(--am-brand-600)" }}>
                      Reviews and gifts<Unseen> of {h.name}</Unseen>
                    </Link>
                  </li>
                ))}
              </Items>
            )}
          </Card>

          <Card padding="md">
            <H2>The chain</H2>
            {data.gifts.length === 0 ? (
              <Muted>No home has helped another yet. Every gift will be listed here, from giver to receiver.</Muted>
            ) : (
              <Items>
                {data.gifts.map((g) => (
                  <li key={g.id}>
                    <div>
                      <Link href={`/admin/pay-forward/${g.home_id}`} style={{ fontWeight: 600, color: "var(--am-brand-600)" }}>
                        {g.home} → {g.recipient}
                      </Link>
                      <small>
                        {[
                          g.reference,
                          money(g.amount_cents, g.currency),
                          g.received_cents && `${money(g.received_cents, data.base_currency)} arrived`,
                          g.passed_on && `passed on ${day(g.passed_on)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </div>
                    <Badge tone={GIFT_LABEL[g.status].tone}>{GIFT_LABEL[g.status].label}</Badge>
                  </li>
                ))}
              </Items>
            )}
          </Card>
        </>
      )}
    </Page>
  );
}

const months = (n: number) => `${n} month${n === 1 ? "" : "s"}`;

function RulesTable({ r, funds }: { r: Rules; funds: List["funds"] }) {
  const rows = [
    ["Reserve every home keeps", `${months(r.reserve_months)} of food, school, health care and housing`],
    ["What counts as surplus", BASIS_LABEL[r.surplus_basis]],
    ["Share passed on", `${r.share_bps / 100}% of the surplus`],
    ["Reports in one review", `${months(r.review_months)} in a row`],
    ["How long a home gives", `${months(r.duration_months)} from its first gift`],
    ["Fund that holds the money", funds.find((f) => f.id === r.fund_id)?.name ?? "No longer active"],
    ["Agreed", r.agreed_note],
  ];
  return (
    <Figures>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th scope="row">{k}</th>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </Figures>
  );
}

function RulesForm({
  funds,
  busy,
  save,
  cancel,
}: {
  funds: List["funds"];
  busy: boolean;
  save: (body: object) => void;
  cancel: () => void;
}) {
  // Empty on purpose: these are the founder's decisions, not suggestions.
  const [f, setF] = useState({ reserve: "", basis: "", share: "", review: "", duration: "", fund: "", note: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const whole = (label: string, k: "reserve" | "review" | "duration", max: number) => (
    <Label>
      {label}
      <input type="number" required min={1} max={max} step={1} inputMode="numeric" value={f[k]} onChange={set(k)} />
    </Label>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({
          reserve_months: Number(f.reserve),
          surplus_basis: f.basis as SurplusBasis,
          share_bps: Math.round(Number(f.share) * 100),
          review_months: Number(f.review),
          duration_months: Number(f.duration),
          fund_id: f.fund,
          agreed_note: f.note,
        });
      }}
    >
      <Stack>
        {funds.length === 0 && (
          <Banner tone="warning" title="You need a separate fund first">
            In Finance, create a restricted fund that is used only for pay it forward.
          </Banner>
        )}
        {whole("Months of the children’s costs a home must always keep", "reserve", 60)}
        <Label>
          What counts as surplus
          <select required value={f.basis} onChange={set("basis")}>
            <option value="">Choose</option>
            {Object.entries(BASIS_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Label>
        <Label>
          Share of the surplus passed on, in %
          <input type="number" required min={0.01} max={100} step={0.01} inputMode="decimal" value={f.share} onChange={set("share")} />
        </Label>
        {whole("Monthly reports to look at in each review", "review", 24)}
        {whole("Months a home gives for, from its first gift", "duration", 600)}
        <Label>
          Fund that holds the money
          <select required value={f.fund} onChange={set("fund")}>
            <option value="">Choose</option>
            {funds.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Label>
        <Label>
          Who agreed this, and when
          <textarea required maxLength={1000} value={f.note} onChange={set("note")} />
        </Label>
        <Muted>Reviews made under older rules can no longer be used once these are confirmed.</Muted>
        <Row>
          <Button type="submit" loading={busy}>
            Save for a second person
          </Button>
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        </Row>
      </Stack>
    </form>
  );
}
