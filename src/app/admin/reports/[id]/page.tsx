"use client";

import { use, useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { Badge, Button, Card, EmptyState, Skeleton, amMedia } from "@/components/admin-mobile";
import { useToast } from "@/components/ui/Toast";
import { api, ApiClientError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Snapshot = {
  period_code: string;
  content_hash: string;
  compiler_version: string;
  totals: { projects: number; communities: number; accomplishments: number; businesses: number };
  finance: {
    base_currency: string;
    donations_received_base_cents: number;
    operating_expenses_base_cents: number;
    programme_expenses_base_cents: number;
    business_revenue_base_cents: number;
    sustainability_ratio: number;
  };
};

type Report = {
  id: string;
  period_kind: "month" | "quarter" | "year";
  period_code: string;
  title: string;
  state: string;
  summary: string;
  body_markdown: string;
  selected_accomplishment_public_ids: string[];
  snapshot: Snapshot | null;
  version: number;
};

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--am-ink);
`;


const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: 14px;
  color: var(--am-ink-muted);
`;

const Actions = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
  ${amMedia.lg} {
    display: flex;
  }
`;

const Grid = styled.div`
  display: grid;
  gap: 16px;
  ${amMedia.lg} {
    grid-template-columns: 1.4fr 1fr;
    align-items: start;
  }
`;

const SectionTitle = styled.h2`
  margin: 0 0 14px;
  font-size: 18px;
  font-weight: 700;
  color: var(--am-ink);
`;

const Field = styled.label`
  display: grid;
  gap: 6px;
  margin-bottom: 16px;
  font-size: 14px;
  font-weight: 600;
  color: var(--am-ink);
  small {
    font-weight: 500;
    font-size: 13px;
    color: var(--am-ink-muted);
  }
  input,
  textarea {
    width: 100%;
    padding: 12px 14px;
    border: 1px solid var(--am-border-strong);
    border-radius: var(--am-radius-md);
    background: var(--am-surface);
    color: var(--am-ink);
    font: inherit;
    font-weight: 400;
    line-height: 1.5;
  }
`;

const Figures = styled.dl`
  display: grid;
  grid-template-columns: 1fr auto;
  margin: 0;
  font-size: 14px;
  dt,
  dd {
    margin: 0;
    padding: 10px 0;
    border-bottom: 1px solid var(--am-border);
  }
  dt {
    color: var(--am-ink-muted);
  }
  dd {
    text-align: right;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--am-ink);
  }
`;

const Fine = styled.p`
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--am-ink-muted);
  overflow-wrap: anywhere;
`;

function money(cents: number, ccy: string): string {
  try {
    return (cents / 100).toLocaleString(undefined, { style: "currency", currency: ccy });
  } catch {
    return `${ccy} ${(cents / 100).toFixed(2)}`;
  }
}

export default function ReportEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [accs, setAccs] = useState("");

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await api<Report>(`/admin/reports/${id}`);
      setReport(r);
      setTitle(r.title);
      setSummary(r.summary);
      setBody(r.body_markdown);
      setAccs(r.selected_accomplishment_public_ids.join("\n"));
    } catch (e) {
      setErr(e instanceof ApiClientError ? e.message : "Could not load report.");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!report) return;
    try {
      await api(`/admin/reports/${report.id}`, {
        method: "PATCH",
        json: {
          title,
          summary,
          body_markdown: body,
          selected_accomplishment_public_ids: accs
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          version: report.version,
        },
      });
      toast.push({ tone: "success", message: "Saved. State reset to draft; recompile when ready." });
      await load();
    } catch (e) {
      toast.push({ tone: "danger", message: e instanceof ApiClientError ? e.message : "Save failed." });
    }
  }

  async function compile() {
    if (!report) return;
    try {
      await api(`/admin/reports/${report.id}/compile`, { json: {} });
      toast.push({ tone: "success", message: "Compiled a fresh snapshot." });
      await load();
    } catch (e) {
      toast.push({ tone: "danger", message: e instanceof ApiClientError ? e.message : "Compile failed." });
    }
  }

  if (err)
    return (
      <EmptyState
        title="Could not load this report"
        description={err}
        action={<Button onClick={load}>Try again</Button>}
      />
    );
  if (!report) return <Skeleton height={320} radius="var(--am-radius-lg)" />;
  const snap = report.snapshot;
  const amount = (cents: number) => money(cents, snap?.finance.base_currency ?? "USD");

  return (
    <Page>
      <div>
        <Title>{report.title}</Title>
        <Meta>
          <Badge tone="info">{report.state.replace(/_/g, " ")}</Badge>
          <span>
            {report.period_kind} · {report.period_code}
          </span>
        </Meta>
      </div>
      <Actions>
        <Button onClick={save}>Save text</Button>
        <Button onClick={compile} variant="secondary">
          Update numbers
        </Button>
      </Actions>

      <Grid>
        <Card>
          <SectionTitle>Text</SectionTitle>
          <Field>
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </Field>
          <Field>
            Summary
            <small>Shown at the top of the PDF, up to 2,000 characters.</small>
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={2000}
              rows={5}
            />
          </Field>
          <Field>
            Full report
            <small>Leave an empty line between paragraphs.</small>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={50_000}
              rows={14}
            />
          </Field>
          <Field>
            Highlighted accomplishments
            <small>One public ID on each line.</small>
            <textarea value={accs} onChange={(e) => setAccs(e.target.value)} rows={5} />
          </Field>
        </Card>

        <Card>
          <SectionTitle>Numbers for this period</SectionTitle>
          {snap ? (
            <>
              <Figures>
                <dt>Projects</dt>
                <dd>{snap.totals.projects}</dd>
                <dt>Communities</dt>
                <dd>{snap.totals.communities}</dd>
                <dt>Accomplishments</dt>
                <dd>{snap.totals.accomplishments}</dd>
                <dt>Businesses</dt>
                <dd>{snap.totals.businesses}</dd>
                <dt>Donations received</dt>
                <dd>{amount(snap.finance.donations_received_base_cents)}</dd>
                <dt>Operating expenses</dt>
                <dd>{amount(snap.finance.operating_expenses_base_cents)}</dd>
                <dt>Programme expenses</dt>
                <dd>{amount(snap.finance.programme_expenses_base_cents)}</dd>
                <dt>Business revenue</dt>
                <dd>{amount(snap.finance.business_revenue_base_cents)}</dd>
                <dt>Sustainability</dt>
                <dd>{(snap.finance.sustainability_ratio * 100).toFixed(0)}%</dd>
              </Figures>
              <Fine>
                Fingerprint {snap.content_hash.slice(0, 20)}… · version {snap.compiler_version}
              </Fine>
            </>
          ) : (
            <EmptyState
              title="No numbers yet"
              description="Choose “Update numbers” to freeze the figures for this period."
            />
          )}
        </Card>
      </Grid>
    </Page>
  );
}
