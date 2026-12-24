"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  Modal,
  Skeleton,
  amMedia,
  useAdminToast,
} from "@/components/admin-mobile";
import { api } from "@/lib/api";
import {
  DECISIONS,
  DOCUMENT_LABEL,
  EVENT_LABEL,
  ORG_CHECKS,
  SECTIONS,
  STATUS_LABEL,
} from "../labels";
import { PartnerSetup } from "./PartnerSetup";

export const dynamic = "force-dynamic";

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Back = styled(Link)`
  font-size: 14px;
  color: var(--am-ink-muted);
`;

const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  h1 {
    margin: 0;
    font-size: 22px;
    color: var(--am-ink);
  }
  p {
    flex-basis: 100%;
    margin: 0;
    font-size: 13px;
    color: var(--am-ink-muted);
  }
`;

/* On a phone the actions come first; the long application follows. */
const Columns = styled.div`
  display: grid;
  gap: 16px;
  align-items: start;
  ${amMedia.lg} {
    grid-template-columns: minmax(0, 1fr) 380px;
    > div:first-child {
      order: 2;
    }
  }
  > div {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
`;

const H2 = styled.h2`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 0 0 12px;
  font-size: 15px;
  color: var(--am-ink);
`;

const Muted = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--am-ink-muted);
`;

const Stack = styled.div`
  display: grid;
  gap: 10px;
`;

const Section = styled.details`
  border-top: 1px solid var(--am-border);
  &:first-of-type {
    border-top: 0;
  }
  summary {
    padding: 14px 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--am-ink);
    cursor: pointer;
  }
  summary:focus-visible {
    outline: 2px solid var(--am-brand-600);
  }
`;

const Facts = styled.dl`
  display: grid;
  gap: 12px;
  margin: 0;
  padding-bottom: 16px;
  font-size: 14px;
  div {
    display: grid;
    gap: 2px 14px;
    ${amMedia.md} {
      grid-template-columns: 170px minmax(0, 1fr);
    }
  }
  dt {
    color: var(--am-ink-muted);
  }
  dd {
    margin: 0;
    line-height: 1.5;
    white-space: pre-line;
    overflow-wrap: anywhere;
    color: var(--am-ink);
  }
`;

const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--am-border);
    &:first-child {
      border-top: 0;
    }
  }
  div {
    min-width: 0;
  }
  strong {
    display: block;
    font-size: 14px;
    overflow-wrap: anywhere;
    color: var(--am-ink);
  }
  small {
    display: block;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--am-ink-muted);
  }
`;

const History = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 14px;
  li {
    padding-left: 14px;
    border-left: 2px solid var(--am-border-strong);
    font-size: 13px;
    color: var(--am-ink-muted);
  }
  strong {
    font-size: 14px;
    color: var(--am-ink);
  }
  p {
    margin: 4px 0 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
    color: var(--am-ink);
  }
`;

const Label = styled.label`
  display: grid;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--am-ink);
  small {
    font-weight: 400;
    color: var(--am-ink-muted);
  }
  textarea,
  input {
    width: 100%;
    box-sizing: border-box;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--am-border-strong);
    border-radius: var(--am-radius-sm);
    background: var(--am-surface);
    color: var(--am-ink);
    font: inherit;
    font-weight: 400;
    font-size: 16px;
  }
`;

const Preview = styled.div`
  padding: 14px;
  border: 1px solid var(--am-border);
  border-radius: var(--am-radius-md);
  background: var(--am-bg-soft);
  font-size: 14px;
  line-height: 1.5;
  color: var(--am-ink);
  p {
    margin: 6px 0 0;
    overflow-wrap: anywhere;
  }
`;

const Picture = styled.img`
  display: block;
  max-width: 100%;
  max-height: 65vh;
  margin: 0 auto;
`;

type Detail = Record<string, unknown> & {
  id: string;
  reference: string;
  status: string;
  version: number;
  submitted_at: string | null;
  documents: { id: string; kind: string; filename: string; mime: string; byte_size: number }[];
  events: {
    at: string;
    action: string;
    by: string | null;
    note: string | null;
    visible_to_applicant: boolean;
  }[];
  identity_verified: boolean;
  identity_check: { result: string; id: string | null } | null;
  org_verified: boolean;
  org_checks: Record<string, { passed: boolean; note: string | null; at: string; by: string | null }>;
  public_listing: boolean;
  public_slug: string | null;
  queue_position: number | null;
  publish_blockers: string[];
  public_preview: {
    name: string;
    country: string;
    region?: string;
    background: string;
    project_title: string;
    children_supported?: number;
    funding_requested_cents?: number;
  };
  partner_id: string | null;
  can: { review: boolean; decide: boolean; publish: boolean; set_up_partner: boolean };
  decisions: { decision: string; blocked: string | null }[];
};

/** Statuses in which a home can be given its dashboard. */
const PARTNER_READY = ["approved", "awaiting_funding", "funding_allocated", "development_active", "completed"];

const when = (d: string) =>
  new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US")}`;
const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);

function show(key: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "Not given";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return key.endsWith("_cents") ? usd(v) : String(v);
  return String(v);
}

export default function ReviewApplication({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useAdminToast();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [position, setPosition] = useState("");
  const [note, setNote] = useState("");
  const [picture, setPicture] = useState<{ url: string; name: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Detail>(`/admin/applications/${id}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(name: string, path: string, body: object, done: string, method = "POST") {
    if (!data) return;
    setBusy(name);
    setProblem(null);
    try {
      setData(
        await api<Detail>(`/admin/applications/${id}${path}`, {
          method,
          json: { version: data.version, ...body },
        })
      );
      setAsking(null);
      setChecking(null);
      setPublishing(false);
      setMessage("");
      if (name === "note") setNote("");
      toast.push({ message: done, tone: "success" });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "This could not be saved.");
      // The screen may be out of date, which is the usual cause.
      void load();
    } finally {
      setBusy(null);
    }
  }

  async function openDocument(d: Detail["documents"][number]) {
    setBusy(d.id);
    try {
      const res = await fetch(`/api/v1/admin/applications/${id}/documents/${d.id}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      if (d.mime.startsWith("image/")) {
        setPicture({ url, name: d.filename });
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = d.filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch {
      toast.push({ message: "This document could not be opened.", tone: "danger" });
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return (
      <Page>
        <Back data-am-back href="/admin/applications">← Applications</Back>
        {error ? (
          <EmptyState
            title="Could not open this application"
            description={error}
            action={<Button onClick={load}>Try again</Button>}
          />
        ) : (
          <>
            <Skeleton height={32} width={240} />
            <Skeleton height={220} />
            <Skeleton height={320} />
          </>
        )}
      </Page>
    );
  }

  const status = STATUS_LABEL[data.status];
  const p = data.public_preview;
  const closed = data.status === "rejected" || data.status === "withdrawn";
  const passed = ORG_CHECKS.filter(([k]) => data.org_checks[k]?.passed).length;
  const decision = asking ? DECISIONS[asking] : null;
  const check = ORG_CHECKS.find(([k]) => k === checking);
  const open = (fn: () => void) => () => {
    setProblem(null);
    setMessage("");
    fn();
  };

  return (
    <Page>
      <Back data-am-back href="/admin/applications">← Applications</Back>
      <Head>
        <h1>{p.name}</h1>
        <Badge tone={status?.tone}>{status?.label ?? data.status}</Badge>
        {data.public_listing && <Badge tone="success">Public, position {data.queue_position}</Badge>}
        <p>
          {data.reference} · {p.country}
          {data.submitted_at && ` · sent ${when(data.submitted_at)}`}
        </p>
      </Head>
      {problem && !asking && !checking && !publishing && <Banner tone="danger">{problem}</Banner>}

      <Columns>
        <div>
          {data.decisions.length > 0 && (
            <Card padding="md">
              <H2>Next step</H2>
              <Stack>
                {data.decisions.map(({ decision: d, blocked }) => (
                  <div key={d}>
                    <Button
                      fullWidth
                      variant={DECISIONS[d]?.danger ? "danger" : d === "request_information" ? "secondary" : "primary"}
                      disabled={blocked !== null || busy !== null}
                      onClick={open(() => {
                        setMessage(DECISIONS[d]?.message ?? "");
                        setAsking(d);
                      })}
                    >
                      {DECISIONS[d]?.label ?? d}
                    </Button>
                    {blocked && <Muted style={{ marginTop: 4 }}>{blocked}</Muted>}
                  </div>
                ))}
              </Stack>
            </Card>
          )}

          <Card padding="md">
            <H2>
              Representative&rsquo;s identity
              <Badge tone={data.identity_verified ? "success" : "warning"}>
                {data.identity_verified ? "Verified" : "Not verified"}
              </Badge>
            </H2>
            {data.identity_check?.id ? (
              <Link href={`/admin/verifications/${data.identity_check.id}`}>Open the identity check</Link>
            ) : (
              <Muted>
                {data.identity_check ? "A founder or director reviews this check." : "No identity check was sent."}
              </Muted>
            )}
          </Card>

          <Card padding="md">
            <H2>
              Organisation
              <Badge tone={data.org_verified ? "success" : "warning"}>
                {data.org_verified ? "Verified" : `${passed} of ${ORG_CHECKS.length} checks`}
              </Badge>
            </H2>
            <List>
              {ORG_CHECKS.map(([key, label, help]) => {
                const c = data.org_checks[key];
                return (
                  <li key={key}>
                    <div>
                      <strong>{c ? (c.passed ? "✓ " : "✗ ") : ""}{label}</strong>
                      <small>
                        {c
                          ? `${c.passed ? "Passed" : "Not passed"}, ${c.by ?? "Staff"}, ${when(c.at)}${c.note ? `. ${c.note}` : ""}`
                          : help}
                      </small>
                    </div>
                    {data.can.review && !closed && (!data.org_verified || data.can.decide) && (
                      <Button
                        variant="secondary"
                        aria-label={`${c ? "Change" : "Check"}: ${label}`}
                        onClick={open(() => {
                          setMessage(c?.note ?? "");
                          setChecking(key);
                        })}
                      >
                        {c ? "Change" : "Check"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </List>
            {!data.org_verified && !closed && (
              <Stack style={{ marginTop: 12 }}>
                <Button
                  fullWidth
                  loading={busy === "org"}
                  disabled={passed < ORG_CHECKS.length || !data.can.decide || busy !== null}
                  onClick={() => act("org", "/org-verified", { verified: true }, "Organisation verified")}
                >
                  Confirm organisation is verified
                </Button>
                {!data.can.decide && <Muted>Only a founder or director can confirm this.</Muted>}
              </Stack>
            )}
          </Card>

          {(data.partner_id || PARTNER_READY.includes(data.status)) && (
            <PartnerSetup applicationId={data.id} partnerId={data.partner_id} allowed={data.can.set_up_partner} />
          )}
          <Card padding="md">
            <H2>Public lineup</H2>
            <Stack>
              {data.public_listing ? (
                <>
                  <Muted>
                    Shown at position {data.queue_position}.{" "}
                    <Link href={`/lineup/${data.public_slug}`} target="_blank">See the public page</Link>
                  </Muted>
                  {data.can.publish && (
                    <>
                      <Button
                        variant="secondary"
                        onClick={open(() => {
                          setPosition(String(data.queue_position ?? ""));
                          setPublishing(true);
                        })}
                      >
                        Change position
                      </Button>
                      <Button
                        variant="danger"
                        loading={busy === "unpublish"}
                        onClick={() => act("unpublish", "/unpublish", {}, "Removed from the lineup")}
                      >
                        Remove from the lineup
                      </Button>
                    </>
                  )}
                </>
              ) : (
                <>
                  {data.publish_blockers.length > 0 ? (
                    <>
                      <Muted>Before this home can be published:</Muted>
                      <List>
                        {data.publish_blockers.map((b) => <li key={b}><small>{b}</small></li>)}
                      </List>
                    </>
                  ) : (
                    <Muted>Everything is in place. The applicant has agreed to be shown.</Muted>
                  )}
                  <Button
                    disabled={data.publish_blockers.length > 0 || !data.can.publish || busy !== null}
                    onClick={open(() => {
                      setPosition("");
                      setPublishing(true);
                    })}
                  >
                    Publish to the lineup
                  </Button>
                </>
              )}
            </Stack>
          </Card>
        </div>

        <div>
          <Card padding="md">
            {SECTIONS.map(([key, title, fields], i) => (
              <Section key={key} open={i === 0 || key === "plan"}>
                <summary>{title}</summary>
                <Facts>
                  {fields.map(([f, label]) => (
                    <div key={f}>
                      <dt>{label}</dt>
                      <dd>{show(f, (data[key] as Record<string, unknown>)[f])}</dd>
                    </div>
                  ))}
                </Facts>
              </Section>
            ))}
          </Card>

          <Card padding="md">
            <H2>Documents</H2>
            {data.documents.length === 0 ? (
              <Muted>No documents were sent.</Muted>
            ) : (
              <List>
                {data.documents.map((d) => (
                  <li key={d.id}>
                    <div>
                      <strong>{d.filename}</strong>
                      <small>{DOCUMENT_LABEL[d.kind] ?? d.kind} · {size(d.byte_size)}</small>
                    </div>
                    <Button
                      variant="secondary"
                      loading={busy === d.id}
                      disabled={busy !== null}
                      aria-label={`Open ${d.filename}`}
                      onClick={() => openDocument(d)}
                    >
                      {d.mime.startsWith("image/") ? "View" : "Download"}
                    </Button>
                  </li>
                ))}
              </List>
            )}
            <Muted style={{ marginTop: 10 }}>Every time someone opens a document, it is recorded.</Muted>
          </Card>

          <Card padding="md">
            <H2>History and notes</H2>
            {data.can.review && (
              <Stack style={{ marginBottom: 18 }}>
                <Label>
                  Add a staff note
                  <small>The applicant does not see this.</small>
                  <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                </Label>
                <div>
                  <Button
                    variant="secondary"
                    loading={busy === "note"}
                    disabled={!note.trim() || busy !== null}
                    onClick={() => act("note", "/notes", { note: note.trim() }, "Note added")}
                  >
                    Add note
                  </Button>
                </div>
              </Stack>
            )}
            <History>
              {[...data.events].reverse().map((e, i) => (
                <li key={`${e.at}-${i}`}>
                  <strong>{EVENT_LABEL[e.action] ?? e.action.replace(/_/g, " ")}</strong>
                  <br />
                  {e.by ?? "Applicant"}, {when(e.at)}
                  {!e.visible_to_applicant && " · staff only"}
                  {e.note && <p>{e.note}</p>}
                </li>
              ))}
            </History>
          </Card>
        </div>
      </Columns>

      <Modal
        open={decision !== null}
        onClose={() => !busy && setAsking(null)}
        title={decision?.title}
        description={decision?.hint}
        footer={
          <>
            <Button variant="ghost" disabled={busy !== null} onClick={() => setAsking(null)}>Cancel</Button>
            <Button
              variant={decision?.danger ? "danger" : "primary"}
              loading={busy === "decision"}
              disabled={!message.trim() || busy !== null}
              onClick={() => act("decision", "/decision", { decision: asking, note: message.trim() }, "Saved")}
            >
              {decision?.label}
            </Button>
          </>
        }
      >
        <Stack>
          <Label>
            Message to the applicant
            <small>They will read exactly this text.</small>
            <textarea rows={5} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Label>
          {problem && <Banner tone="danger">{problem}</Banner>}
        </Stack>
      </Modal>

      <Modal
        open={check !== undefined}
        onClose={() => !busy && setChecking(null)}
        title={check?.[1]}
        description={check?.[2]}
        footer={
          <>
            <Button
              variant="danger"
              disabled={busy !== null}
              onClick={() =>
                act("check", `/org-checks/${checking}`, { passed: false, note: message.trim() || undefined }, "Check saved", "PUT")
              }
            >
              Did not pass
            </Button>
            <Button
              loading={busy === "check"}
              onClick={() =>
                act("check", `/org-checks/${checking}`, { passed: true, note: message.trim() || undefined }, "Check saved", "PUT")
              }
            >
              Passed
            </Button>
          </>
        }
      >
        <Stack>
          {(data.org_verified || data.public_listing) && (
            <Banner tone="warning">
              Marking this as not passed removes the organisation&rsquo;s verified status
              {data.public_listing && " and takes it off the public lineup"}.
            </Banner>
          )}
          <Label>
            What did you check? (optional)
            <small>Only staff see this. For example, who you spoke to and when.</small>
            <textarea rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Label>
          {problem && <Banner tone="danger">{problem}</Banner>}
        </Stack>
      </Modal>

      <Modal
        open={publishing}
        onClose={() => !busy && setPublishing(false)}
        title={data.public_listing ? "Change position" : "Publish to the lineup"}
        description={data.public_listing ? undefined : "Anyone will be able to see this:"}
        footer={
          <>
            <Button variant="ghost" disabled={busy !== null} onClick={() => setPublishing(false)}>Cancel</Button>
            <Button
              loading={busy === "publish"}
              disabled={busy !== null || (data.public_listing && !position)}
              onClick={() =>
                act(
                  "publish",
                  "/publish",
                  position ? { position: Math.max(1, Math.round(Number(position))) } : {},
                  data.public_listing ? "Position changed" : "Published to the lineup"
                )
              }
            >
              {data.public_listing ? "Save position" : "Publish"}
            </Button>
          </>
        }
      >
        <Stack>
          {!data.public_listing && (
            <>
              <Preview>
                <strong>{p.name}</strong>, {[p.region, p.country].filter(Boolean).join(", ")}
                <p><strong>{p.project_title}</strong></p>
                <p>{p.background}</p>
                <p>
                  {p.children_supported !== undefined && `${p.children_supported} children supported. `}
                  {p.funding_requested_cents !== undefined && `Asking for ${usd(p.funding_requested_cents)}.`}
                </p>
              </Preview>
              <Banner tone="warning">
                Read the text above. Do not publish it if it names a child or gives an exact address.
              </Banner>
            </>
          )}
          <Label>
            Position in the lineup{!data.public_listing && " (optional)"}
            {!data.public_listing && <small>Leave empty to add it at the end.</small>}
            <input type="number" min={1} value={position} onChange={(e) => setPosition(e.target.value)} />
          </Label>
          {problem && <Banner tone="danger">{problem}</Banner>}
        </Stack>
      </Modal>

      <Modal
        open={picture !== null}
        onClose={() => {
          if (picture) URL.revokeObjectURL(picture.url);
          setPicture(null);
        }}
        title={picture?.name}
        size="lg"
      >
        {picture && <Picture src={picture.url} alt={picture.name} />}
      </Modal>
    </Page>
  );
}
