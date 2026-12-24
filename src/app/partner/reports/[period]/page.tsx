"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";
import { Badge, Banner, Button, Card, EmptyState, amMedia } from "@/components/admin-mobile";
import { DRAFT_KEY, usePartner } from "@/components/partner/PartnerShell";
import {
  COST_FIELDS,
  H2,
  INCOME_FIELDS,
  Label,
  MONEY_LABEL,
  Muted,
  Page,
  REPORT_LABEL,
  ReportFigures,
  Row,
  Stack,
  Text,
  Title,
  costsOf,
  incomeOf,
  money,
  month,
  type MoneyField,
  type Report,
  type ReportData,
} from "@/components/partner/kit";
import { ApiClientError, api } from "@/lib/api";
import { LIGHT, fileToPhoto } from "@/lib/capture";

// Made for weak connections. Every keystroke is kept on the phone, drafts are
// copied to the server when it can be reached, and both sending the report and
// sending a photo can be repeated safely.

const MAX_PHOTOS = 8;

const Grid = styled.div`
  display: grid;
  gap: 14px;
  ${amMedia.md} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;
const Total = styled.p`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 14px 0 0;
  padding-top: 12px;
  border-top: 1px solid var(--am-border);
  font-size: 15px;
  font-weight: 600;
`;
const Photos = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 10px;
  li {
    display: grid;
    gap: 6px;
  }
  img {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: var(--am-radius-md);
    background: var(--am-bg);
  }
  small {
    font-size: 12.5px;
    color: var(--am-ink-muted);
  }
`;
const Add = styled.label`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 0 18px;
  border: 1px solid var(--am-border-strong);
  border-radius: 999px;
  font-size: 15px;
  font-weight: 600;
  color: var(--am-brand-600);
  cursor: pointer;
  input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  &:focus-within {
    outline: 2px solid var(--am-brand-600);
    outline-offset: 2px;
  }
`;
const Back = styled(Link)`
  font-size: 14px;
  color: var(--am-ink-muted);
`;
/** On phones the bar at the top has the way back. */
const WideBack = styled(Back)`
  display: none;
  ${amMedia.lg} {
    display: inline-flex;
  }
`;

type Answers = Record<MoneyField | "children_supported" | "progress" | "problems", string>;
const MONEY = [...INCOME_FIELDS, ...COST_FIELDS];

function toAnswers(d: ReportData): Answers {
  const text = (n: number | null | undefined, by: number) => (n == null ? "" : String(n / by));
  return {
    ...(Object.fromEntries(MONEY.map((k) => [k, text(d[k], 100)])) as Record<MoneyField, string>),
    children_supported: text(d.children_supported, 1),
    progress: d.progress ?? "",
    problems: d.problems ?? "",
  };
}
/** undefined means the text is not an amount. */
function toCents(text: string): number | null | undefined {
  const t = text.replace(/[\s,]/g, "");
  if (t === "") return null;
  return /^\d{1,12}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : undefined;
}
function toCount(text: string): number | null | undefined {
  const t = text.trim();
  if (t === "") return null;
  return /^\d{1,5}$/.test(t) ? Number(t) : undefined;
}
function toData(a: Answers): ReportData {
  return {
    ...Object.fromEntries(MONEY.map((k) => [k, toCents(a[k]) ?? null])),
    children_supported: toCount(a.children_supported) ?? null,
    progress: a.progress.trim(),
    problems: a.problems.trim(),
  };
}
function problemsIn(a: Answers): Partial<Record<keyof Answers, string>> {
  const out: Partial<Record<keyof Answers, string>> = {};
  for (const k of MONEY) {
    const v = toCents(a[k]);
    if (v === undefined) out[k] = "Use numbers only, for example 250000";
    else if (v === null) out[k] = "Write 0 if there was none";
  }
  const n = toCount(a.children_supported);
  if (n == null) out.children_supported = "Write a whole number";
  if (a.progress.trim() === "") out.progress = "Write one or two sentences";
  return out;
}

type Pending = { id: string; url: string; blob: Blob; state: "sending" | "failed"; why?: string };

export default function ReportPage({ params }: { params: Promise<{ period: string }> }) {
  const { period } = use(params);
  const { data } = usePartner();
  const report = data.reports.find((r) => r.period === period);
  if (!data.periods.some((p) => p.period === period)) {
    return <EmptyState title="No report for this month" action={<Back href="/partner/reports">All reports</Back>} />;
  }
  const editable = !report || report.status === "draft" || report.status === "changes_requested";
  return (
    <Page>
      <WideBack href="/partner/reports">← All reports</WideBack>
      <Row>
        <Title>{month(period)}</Title>
        {report && <Badge tone={REPORT_LABEL[report.status].tone}>{REPORT_LABEL[report.status].label}</Badge>}
      </Row>
      {editable ? <Form key={period} period={period} report={report} /> : <Sent report={report} />}
    </Page>
  );
}

const photoUrl = (period: string, id: string) => `/api/v1/partner/reports/${period}/photos/${id}`;

function Sent({ report }: { report: Report }) {
  const { data } = usePartner();
  return (
    <>
      {report.status === "submitted" ? (
        <Banner tone="info" title="Your report is with the foundation">
          We will tell you here if anything needs to change.
        </Banner>
      ) : (
        <Banner tone="success" title="Report approved">
          {report.review_note || "Thank you."}
        </Banner>
      )}
      <Card padding="md">
        <H2>Children and progress</H2>
        <Muted>{report.data.children_supported} children lived in the home</Muted>
        <Text>{report.data.progress}</Text>
        {report.data.problems && <Text>Problems: {report.data.problems}</Text>}
      </Card>
      <Card padding="md">
        <ReportFigures data={report.data} currency={data.home.currency} />
      </Card>
      {report.photos.length > 0 && (
        <Card padding="md">
          <H2>Photos</H2>
          <Photos>
            {report.photos.map((p, i) => (
              <li key={p.id}>
                {/* Private and encrypted, so it cannot go through the image optimiser. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl(report.period, p.id)} alt={`Report photo ${i + 1}`} loading="lazy" />
              </li>
            ))}
          </Photos>
        </Card>
      )}
    </>
  );
}

function Form({ period, report }: { period: string; report: Report | undefined }) {
  const { data, reload } = usePartner();
  const { currency } = data.home;
  const key = `${DRAFT_KEY}${data.home.id}_${period}`;
  const [answers, setAnswers] = useState<Answers>(() => {
    const saved = toAnswers(report?.data ?? {});
    try {
      return { ...saved, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<Answers>) };
    } catch {
      return saved;
    }
  });
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "phone">("idle");
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [photos, setPhotos] = useState(report?.photos ?? []);
  const [pending, setPending] = useState<Pending[]>([]);
  const [local, setLocal] = useState<Record<string, string>>({});
  const latest = useRef(answers);
  const changed = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const summary = useRef<HTMLDivElement>(null);

  const wrong = useMemo(() => problemsIn(answers), [answers]);
  const numbers = useMemo(() => toData(answers), [answers]);

  /** One request at a time, so an old draft can never land after a new one. */
  const put = useCallback(
    (body: object) => {
      const run = queue.current
        .catch(() => undefined)
        .then(() => api<Report>(`/partner/reports/${period}`, { method: "PUT", json: body }));
      queue.current = run;
      return run;
    },
    [period]
  );

  function set(k: keyof Answers, value: string) {
    const next = { ...latest.current, [k]: value };
    latest.current = next;
    changed.current = true;
    setAnswers(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setSaved("phone");
    } catch {
      setSaved("idle"); // Private browsing: the server copy still works.
    }
  }

  const saveDraft = useCallback(async () => {
    const sent = latest.current;
    setSaved("saving");
    try {
      await put({ data: toData(sent), submit: false });
      if (latest.current !== sent) return;
      changed.current = false;
      // Half-typed amounts exist only here, so keep them until they are valid.
      const whole = MONEY.every((k) => toCents(sent[k]) !== undefined) && toCount(sent.children_supported) !== undefined;
      if (whole) localStorage.removeItem(key);
      setSaved("saved");
    } catch {
      setSaved("phone");
    }
  }, [key, put]);

  useEffect(() => {
    if (!changed.current || sending) return;
    const t = setTimeout(() => void saveDraft(), 2500);
    return () => clearTimeout(t);
  }, [answers, saveDraft, sending]);
  useEffect(() => {
    const again = () => changed.current && void saveDraft();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [saveDraft]);

  async function sendPhoto(p: Pending) {
    setPending((all) => [...all.filter((x) => x.id !== p.id), { ...p, state: "sending" }]);
    let why = "Not sent. Check your connection.";
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 1500 * attempt));
      try {
        await api(`/partner/reports/${period}/photos/${p.id}`, {
          method: "PUT",
          body: p.blob,
          headers: { "content-type": "application/octet-stream" },
        });
        setLocal((l) => ({ ...l, [p.id]: p.url }));
        setPhotos((all) => (all.some((x) => x.id === p.id) ? all : [...all, { id: p.id }]));
        setPending((all) => all.filter((x) => x.id !== p.id));
        return;
      } catch (e) {
        if (e instanceof ApiClientError && e.code !== "internal_error") {
          why = e.message;
          break;
        }
      }
    }
    setPending((all) => all.map((x) => (x.id === p.id ? { ...x, state: "failed", why } : x)));
  }

  async function choose(files: FileList | null) {
    setProblem(null);
    const room = MAX_PHOTOS - photos.length - pending.length;
    const list = [...(files ?? [])];
    if (list.length > room) setProblem(`You can add ${MAX_PHOTOS} photos in total.`);
    // One after another: two at once would both be slow.
    for (const file of list.slice(0, Math.max(0, room))) {
      try {
        const { blob, url } = await fileToPhoto(file, LIGHT);
        await sendPhoto({ id: crypto.randomUUID(), blob, url, state: "sending" });
      } catch (e) {
        setProblem(e instanceof Error ? e.message : "This photo could not be opened.");
      }
    }
  }

  async function removePhoto(id: string) {
    setProblem(null);
    try {
      await api(`/partner/reports/${period}/photos/${id}`, { method: "DELETE" });
      setPhotos((all) => all.filter((x) => x.id !== id));
    } catch (e) {
      setProblem(e instanceof ApiClientError ? e.message : "The photo was not removed. Check your connection.");
    }
  }

  async function send() {
    setChecked(true);
    setProblem(null);
    if (Object.keys(wrong).length > 0) {
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    if (pending.length > 0) {
      setProblem("Some photos have not been sent yet. Send or remove them first.");
      return;
    }
    setSending(true);
    try {
      await put({ data: toData(latest.current), submit: true });
      changed.current = false;
      localStorage.removeItem(key);
      await reload();
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "conflict") {
        // It arrived earlier, perhaps from another phone. Show what was sent.
        changed.current = false;
        localStorage.removeItem(key);
        await reload();
      }
      setProblem(
        e instanceof ApiClientError && e.code !== "internal_error"
          ? e.message
          : "We could not confirm that it was sent. Your answers are safe on this phone. Try again when you have a connection."
      );
      setSending(false);
      setTimeout(() => summary.current?.scrollIntoView({ block: "center" }), 0);
    }
  }

  const input = (k: keyof Answers) => ({
    value: answers[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value),
    "aria-invalid": checked && Boolean(wrong[k]),
  });
  const error = (k: keyof Answers) => checked && wrong[k] && <em>{wrong[k]}</em>;
  const amounts = (keys: readonly MoneyField[]) => (
    <Grid>
      {keys.map((k) => (
        <Label key={k}>
          {MONEY_LABEL[k]}
          <input inputMode="decimal" autoComplete="off" {...input(k)} />
          {error(k)}
        </Label>
      ))}
    </Grid>
  );

  return (
    <>
      {report?.status === "changes_requested" && (
        <Banner tone="warning" title="Please change this and send it again">
          {report.review_note}
        </Banner>
      )}
      <Card padding="md">
        <H2>Children and progress</H2>
        <Stack>
          <Label>
            How many children lived in the home this month?
            <input inputMode="numeric" autoComplete="off" {...input("children_supported")} />
            {error("children_supported")}
          </Label>
          <Label>
            What went well?
            <small>Please do not write any child&rsquo;s name.</small>
            <textarea maxLength={4000} {...input("progress")} />
            {error("progress")}
          </Label>
          <Label>
            Any problems? (optional)
            <textarea maxLength={4000} {...input("problems")} />
          </Label>
        </Stack>
      </Card>
      <Card padding="md">
        <H2>Money in ({currency})</H2>
        {amounts(INCOME_FIELDS)}
        <Total>
          Total in <span>{money(incomeOf(numbers), currency)}</span>
        </Total>
      </Card>
      <Card padding="md">
        <H2>Money out ({currency})</H2>
        {amounts(COST_FIELDS)}
        <Total>
          Total out <span>{money(costsOf(numbers), currency)}</span>
        </Total>
      </Card>
      <Card padding="md">
        <H2>Photos (optional)</H2>
        <Stack>
          <Muted>
            Up to {MAX_PHOTOS}, seen only by the foundation. Show the work and the place. Please avoid children&rsquo;s
            faces.
          </Muted>
          {(photos.length > 0 || pending.length > 0) && (
            <Photos>
              {photos.map((p, i) => (
                <li key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={local[p.id] ?? photoUrl(period, p.id)} alt={`Report photo ${i + 1}`} loading="lazy" />
                  <Button size="sm" variant="ghost" onClick={() => removePhoto(p.id)}>
                    Remove
                  </Button>
                </li>
              ))}
              {pending.map((p) => (
                <li key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="Photo being sent" />
                  {p.state === "sending" ? (
                    <small role="status">Sending…</small>
                  ) : (
                    <>
                      <small role="alert">{p.why}</small>
                      <Row>
                        <Button size="sm" onClick={() => sendPhoto(p)}>
                          Try again
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setPending((all) => all.filter((x) => x !== p))}>
                          Remove
                        </Button>
                      </Row>
                    </>
                  )}
                </li>
              ))}
            </Photos>
          )}
          {photos.length + pending.length < MAX_PHOTOS && (
            <div>
              <Add>
                Add photos
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    const { files } = e.target;
                    void choose(files).finally(() => (e.target.value = ""));
                  }}
                />
              </Add>
            </div>
          )}
        </Stack>
      </Card>
      <div ref={summary}>
        <Stack>
          {problem && <Banner tone="danger">{problem}</Banner>}
          {checked && Object.keys(wrong).length > 0 && (
            <Banner tone="warning">Some answers are missing. They are marked above.</Banner>
          )}
          <Button size="lg" fullWidth loading={sending} onClick={send}>
            Send report
          </Button>
          <Muted role="status">
            {saved === "saving" && "Saving…"}
            {saved === "saved" && "Draft saved. You can finish later."}
            {saved === "phone" && "Saved on this phone."}
          </Muted>
        </Stack>
      </div>
    </>
  );
}
