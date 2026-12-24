"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/admin-mobile";
import { AGREEMENT_LABEL, SwitchedOff, type AgreementStatus, type Installment } from "@/components/funding/shared";
import { Items, Muted, Page, Row, Title, day, money } from "@/components/partner/kit";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

type Item = {
  id: string;
  partner_id: string;
  home: string;
  reference: string;
  title: string;
  status: AgreementStatus;
  amount_cents: number;
  released_cents: number;
  repaid_cents: number;
  balance_cents: number;
  ok: boolean;
  late_cents: number;
  next: Installment | null;
  pause_waiting: boolean;
  paused_until: string | null;
  reported: number;
  to_approve: number;
  to_record: number;
};
type List = { open: boolean; currency: string; items: Item[] };

const Name = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 15px;
  font-weight: 600;
  color: var(--am-brand-600);
`;
/** A pause request comes first: it can mean children are short of something. */
const weight = (i: Item) =>
  (i.ok ? 0 : 10_000) + (i.pause_waiting ? 1000 : 0) + (i.late_cents > 0 ? 100 : 0) + i.reported + i.to_approve + i.to_record + (i.status === "active" ? 0.5 : 0);

export default function FundingList() {
  const [data, setData] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await api<List>("/admin/funding"));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const sum = (k: "released_cents" | "repaid_cents" | "balance_cents" | "late_cents") =>
    money((data?.items ?? []).reduce((n, i) => n + i[k], 0), data?.currency ?? "USD");

  return (
    <Page>
      <div>
        <Title>Funding</Title>
        <Muted>Agreements with partner homes, money released and repayments.</Muted>
      </div>
      {error ? (
        <EmptyState title="Could not load funding" description={error} action={<Button onClick={load}>Try again</Button>} />
      ) : !data ? (
        <Skeleton height={220} />
      ) : (
        <>
          {!data.open && <SwitchedOff />}
          {data.items.length === 0 ? (
            <EmptyState
              title="No agreements yet"
              description="Open a partner home, choose Funding, and prepare the first draft."
              action={<Name href="/admin/partners">Go to partner homes</Name>}
            />
          ) : (
            <Card padding="md">
              <Muted style={{ marginBottom: 12 }}>
                {sum("released_cents")} released · {sum("repaid_cents")} repaid · {sum("balance_cents")} still owed ·{" "}
                {sum("late_cents")} late
              </Muted>
              <Items>
                {[...data.items]
                  .sort((a, b) => weight(b) - weight(a))
                  .map((i) => (
                    <li key={i.id}>
                      <div>
                        <Name href={`/admin/funding/${i.partner_id}`}>{i.home}</Name>
                        <small>
                          {i.reference} · {i.title} · {money(i.amount_cents, data.currency)}
                        </small>
                        {i.status === "active" && (
                          <small>
                            {money(i.balance_cents, data.currency)} owed
                            {i.next && `, next ${money(i.next.left_cents, data.currency)} on ${day(i.next.expected_on)}`}
                          </small>
                        )}
                      </div>
                      <Row>
                        {!i.ok && <Badge tone="danger">Records do not match</Badge>}
                        {i.pause_waiting && <Badge tone="danger">Pause requested</Badge>}
                        {i.late_cents > 0 && <Badge tone="warning">{money(i.late_cents, data.currency)} late</Badge>}
                        {i.reported > 0 && <Badge tone="info">{i.reported} to check</Badge>}
                        {i.to_approve > 0 && <Badge tone="info">{i.to_approve} to approve</Badge>}
                        {i.to_record > 0 && <Badge tone="info">{i.to_record} to record</Badge>}
                        {i.paused_until && <Badge>Paused</Badge>}
                        <Badge tone={AGREEMENT_LABEL[i.status].tone}>{AGREEMENT_LABEL[i.status].label}</Badge>
                      </Row>
                    </li>
                  ))}
              </Items>
            </Card>
          )}
        </>
      )}
    </Page>
  );
}
