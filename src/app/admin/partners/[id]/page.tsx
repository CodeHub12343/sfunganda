"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { Badge, Banner, Button, Card, EmptyState, Modal, Skeleton, useAdminToast } from "@/components/admin-mobile";
import { IncomeChart } from "@/components/partner/IncomeChart";
import {
  ACHIEVEMENT_LABEL,
  Conversation,
  H2,
  Items,
  Label,
  MILESTONE_LABEL,
  LinkPills,
  Muted,
  Page,
  REPORT_LABEL,
  REQUEST_LABEL,
  ReportFigures,
  Row,
  Stack,
  Text,
  Title,
  Two,
  costsOf,
  day,
  incomeOf,
  money,
  month,
  type Dashboard,
  type HelpRequest,
  type Report,
} from "@/components/partner/kit";
import { ApiClientError, api } from "@/lib/api";

export const dynamic = "force-dynamic";

type Detail = Dashboard & {
  application_id: string;
  managers: { id: string; name: string; email: string; status: string; last_login_at: string | null }[];
  can: { review: boolean; manage: boolean };
};
type Act = (name: string, method: string, path: string, json: object | undefined, done: string) => Promise<boolean>;

const Back = styled(Link)`
  font-size: 14px;
  color: var(--am-ink-muted);
`;
const Picture = styled.img`
  display: block;
  max-width: 100%;
  max-height: 65vh;
  margin: 0 auto;
`;

/** A question that may need a written answer before the action runs. */
type Ask = {
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  note?: { label: string; required: boolean };
  run: (note: string) => Promise<boolean>;
};

export default function PartnerHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useAdminToast();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [note, setNote] = useState("");
  const [picture, setPicture] = useState<string | null>(null);
  const [milestone, setMilestone] = useState({ title: "", detail: "", due_on: "" });
  const [person, setPerson] = useState({ display_name: "", email: "" });
  const [link, setLink] = useState<{ email: string; url: string | null } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Detail>(`/admin/partners/${id}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const fail = (e: unknown) => {
    const field = e instanceof ApiClientError ? Object.values(e.fields ?? {})[0] : null;
    toast.push({ message: field ?? (e instanceof Error ? e.message : "This could not be saved."), tone: "danger" });
  };
  const act: Act = async (name, method, path, json, done) => {
    setBusy(name);
    try {
      setData(await api<Detail>(`/admin/partners/${id}${path}`, { method, json }));
      toast.push({ message: done, tone: "success" });
      return true;
    } catch (e) {
      fail(e);
      // The screen may be out of date, which is the usual cause.
      void load();
      return false;
    } finally {
      setBusy(null);
    }
  };
  const question = (a: Ask) => {
    setNote("");
    setAsk(a);
  };

  async function openPhoto(period: string, photo: string) {
    setBusy(photo);
    try {
      const res = await fetch(`/api/v1/admin/partners/${id}/reports/${period}/photos/${photo}`, { cache: "no-store" });
      if (!res.ok) throw new Error("This photo could not be opened.");
      setPicture(URL.createObjectURL(await res.blob()));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy("invite");
    try {
      const r = await api<{ link: string | null }>(`/admin/partners/${id}/logins`, { json: person });
      setLink({ email: person.email, url: r.link });
      setPerson({ display_name: "", email: "" });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return (
      <Page>
        <Back data-am-back href="/admin/partners">← Partner homes</Back>
        {error ? (
          <EmptyState title="Could not open this home" description={error} action={<Button onClick={load}>Try again</Button>} />
        ) : (
          <>
            <Skeleton height={32} width={240} />
            <Skeleton height={260} />
          </>
        )}
      </Page>
    );
  }

  const { home, can } = data;
  const waiting = data.reports.filter((r) => r.status === "submitted");
  const earlier = data.reports.filter((r) => r.status !== "submitted");

  return (
    <Page>
      <Back data-am-back href="/admin/partners">← Partner homes</Back>
      <div>
        <Row>
          <Title>{home.name}</Title>
          {home.status === "closed" && <Badge>Closed</Badge>}
          {data.overdue.length > 0 && home.status === "active" && <Badge tone="warning">{data.overdue.length} late</Badge>}
        </Row>
        <Muted>
          {[home.region, home.country].filter(Boolean).join(", ")}
          {home.children_supported != null && ` · ${home.children_supported} children`}
        </Muted>
        <LinkPills>
          <Link href={`/admin/applications/${data.application_id}`}>Application</Link>
          <Link href={`/admin/funding/${id}`}>Funding</Link>
          <Link href={`/admin/pay-forward/${id}`}>Pay it forward</Link>
        </LinkPills>
      </div>
      {home.status === "active" && data.overdue.length > 0 && (
        <Banner tone="warning" title="Reports not received">
          {[...data.overdue].reverse().map((p) => month(p)).join(", ")}
        </Banner>
      )}

      <Two>
        <Page>
          {waiting.map((r) => (
            <Card key={r.period} padding="md">
              <H2>
                Report to review: {month(r.period)} <Badge tone={REPORT_LABEL[r.status].tone}>{REPORT_LABEL[r.status].label}</Badge>
              </H2>
              <Stack>
                <ReportBody r={r} currency={home.currency} busy={busy} open={openPhoto} />
                {can.review && (
                  <Row>
                    <Button
                      loading={busy === `ok${r.period}`}
                      onClick={() =>
                        act(`ok${r.period}`, "POST", `/reports/${r.period}/review`, { version: r.version, approve: true }, "Report approved")
                      }
                    >
                      Approve report
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        question({
                          title: `Ask for a change: ${month(r.period)}`,
                          text: "The home sees your message and can edit the report.",
                          confirm: "Send back",
                          note: { label: "What needs to change?", required: true },
                          run: (n) =>
                            act("ask", "POST", `/reports/${r.period}/review`, { version: r.version, approve: false, note: n }, "Sent back to the home"),
                        })
                      }
                    >
                      Ask for a change
                    </Button>
                  </Row>
                )}
              </Stack>
            </Card>
          ))}

          <Card padding="md">
            <H2>Money in and out</H2>
            {data.reports.some((r) => r.status === "submitted" || r.status === "approved") ? (
              <IncomeChart reports={data.reports} currency={home.currency} />
            ) : (
              <Muted>No reports have been sent yet.</Muted>
            )}
            {earlier.length > 0 && (
              <Items style={{ marginTop: 16 }}>
                {earlier.map((r) => (
                  <li key={r.period}>
                    <details style={{ flex: "1 1 100%" }}>
                      <summary style={{ cursor: "pointer", padding: "6px 0", fontSize: 14 }}>
                        {month(r.period)}: {money(incomeOf(r.data), home.currency)} in, {money(costsOf(r.data), home.currency)} out{" "}
                        <Badge tone={REPORT_LABEL[r.status].tone}>{REPORT_LABEL[r.status].label}</Badge>
                      </summary>
                      <ReportBody r={r} currency={home.currency} busy={busy} open={openPhoto} />
                    </details>
                  </li>
                ))}
              </Items>
            )}
          </Card>

          <Card padding="md">
            <H2>Messages and requests</H2>
            {data.requests.length === 0 && <Muted>No messages yet.</Muted>}
            <Items>
              {data.requests.map((r) => (
                <li key={r.id}>
                  <Request r={r} act={act} busy={busy} canReply={can.review} />
                </li>
              ))}
            </Items>
          </Card>
        </Page>

        <Page>
          <Card padding="md">
            <H2>Milestones</H2>
            <Stack>
              {data.milestones.length === 0 && <Muted>Add the steps agreed with this home.</Muted>}
              <Items>
                {data.milestones.map((m) => (
                  <li key={m.id}>
                    <div>
                      <strong>{m.title}</strong>
                      {m.due_on && <small>Planned for {day(m.due_on)}</small>}
                      {m.detail && <Text>{m.detail}</Text>}
                      {m.partner_note && <Text>From the home: {m.partner_note}</Text>}
                    </div>
                    <Row>
                      <Badge tone={MILESTONE_LABEL[m.status].tone}>{MILESTONE_LABEL[m.status].label}</Badge>
                      {can.review && m.status !== "done" && (
                        <Button
                          size="sm"
                          variant={m.status === "ready" ? "primary" : "ghost"}
                          loading={busy === m.id}
                          onClick={() => act(m.id, "POST", `/milestones/${m.id}/check`, { done: true }, "Marked as done")}
                        >
                          Mark done
                        </Button>
                      )}
                      {can.review && (m.status === "ready" || m.status === "done") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            question({
                              title: `Not done yet: ${m.title}`,
                              text: "The milestone goes back to “In progress”. The home sees your message.",
                              confirm: "Send back",
                              note: { label: "What is still missing?", required: true },
                              run: (n) => act("ask", "POST", `/milestones/${m.id}/check`, { done: false, note: n }, "Sent back to the home"),
                            })
                          }
                        >
                          Not done
                        </Button>
                      )}
                      {can.review && m.status === "planned" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={busy === `x${m.id}`}
                          onClick={() =>
                            question({
                              title: "Remove this milestone?",
                              text: m.title,
                              confirm: "Remove",
                              danger: true,
                              run: () => act(`x${m.id}`, "DELETE", `/milestones/${m.id}`, undefined, "Milestone removed"),
                            })
                          }
                        >
                          Remove
                        </Button>
                      )}
                    </Row>
                  </li>
                ))}
              </Items>
              {can.review && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const body = { ...milestone, due_on: milestone.due_on || null };
                    if (await act("milestone", "POST", "/milestones", body, "Milestone added")) {
                      setMilestone({ title: "", detail: "", due_on: "" });
                    }
                  }}
                >
                  <Stack>
                    <Label>
                      New milestone
                      <input required maxLength={200} value={milestone.title} onChange={(e) => setMilestone({ ...milestone, title: e.target.value })} />
                    </Label>
                    <Label>
                      Details (optional)
                      <textarea maxLength={2000} value={milestone.detail} onChange={(e) => setMilestone({ ...milestone, detail: e.target.value })} />
                    </Label>
                    <Label>
                      Planned date (optional)
                      <input type="date" value={milestone.due_on} onChange={(e) => setMilestone({ ...milestone, due_on: e.target.value })} />
                    </Label>
                    <div>
                      <Button type="submit" variant="secondary" loading={busy === "milestone"}>
                        Add milestone
                      </Button>
                    </div>
                  </Stack>
                </form>
              )}
            </Stack>
          </Card>

          <Card padding="md">
            <H2>Achievements</H2>
            {data.achievements.length === 0 && <Muted>None sent yet.</Muted>}
            <Items>
              {data.achievements.map((a) => (
                <li key={a.id}>
                  <div>
                    <strong>{a.title}</strong>
                    <small>{day(a.happened_on)}</small>
                    <Text>{a.story}</Text>
                  </div>
                  <Row>
                    <Badge tone={ACHIEVEMENT_LABEL[a.status].tone}>{ACHIEVEMENT_LABEL[a.status].label}</Badge>
                    {can.manage && a.status === "submitted" && (
                      <Button
                        size="sm"
                        onClick={() =>
                          question({
                            title: "Approve this achievement?",
                            text: `${a.title}\n\n${a.story}\n\nAnyone can read it on the home’s public page while that page is published. Do not approve it if it names a child or gives an exact address.`,
                            confirm: "Approve",
                            run: () => act("ask", "POST", `/achievements/${a.id}/decision`, { publish: true }, "Achievement approved"),
                          })
                        }
                      >
                        Approve
                      </Button>
                    )}
                    {can.manage && (a.status === "submitted" || a.status === "published") && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          question({
                            title: a.status === "published" ? "Take this off the public page?" : "Do not approve?",
                            text: a.title,
                            confirm: a.status === "published" ? "Take off" : "Do not approve",
                            danger: true,
                            note: { label: "Tell the home why", required: true },
                            run: (n) => act("ask", "POST", `/achievements/${a.id}/decision`, { publish: false, note: n }, "The home has been told"),
                          })
                        }
                      >
                        {a.status === "published" ? "Take off" : "Decline"}
                      </Button>
                    )}
                  </Row>
                </li>
              ))}
            </Items>
          </Card>

          <Card padding="md">
            <H2>Logins</H2>
            <Stack>
              {data.managers.length === 0 && <Muted>Nobody from this home can sign in yet.</Muted>}
              <Items>
                {data.managers.map((m) => (
                  <li key={m.id}>
                    <div>
                      <strong>{m.name}</strong>
                      <small>
                        {m.email} ·{" "}
                        {m.status === "pending" ? "has not signed up yet" : m.last_login_at ? `last signed in ${day(m.last_login_at)}` : "has not signed in yet"}
                      </small>
                    </div>
                    {can.manage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          question({
                            title: `Remove ${m.name}?`,
                            text: "They lose access to this dashboard at once. The home’s records stay.",
                            confirm: "Remove",
                            danger: true,
                            run: () => act("ask", "DELETE", `/logins/${m.id}`, undefined, "Login removed"),
                          })
                        }
                      >
                        Remove
                      </Button>
                    )}
                  </li>
                ))}
              </Items>
              {can.manage && home.status === "active" && (
                <form onSubmit={invite}>
                  <Stack>
                    <Label>
                      Name
                      <input required maxLength={120} value={person.display_name} onChange={(e) => setPerson({ ...person, display_name: e.target.value })} />
                    </Label>
                    <Label>
                      Email
                      <input type="email" required maxLength={254} value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} />
                    </Label>
                    <div>
                      <Button type="submit" variant="secondary" loading={busy === "invite"}>
                        Create sign-up link
                      </Button>
                    </div>
                  </Stack>
                </form>
              )}
            </Stack>
          </Card>

          <Card padding="md">
            <H2>Contact</H2>
            <Muted>
              {[home.profile.phone, home.profile.email, home.profile.website].filter(Boolean).join(" · ") || "Not given"}
            </Muted>
            {home.profile.about && <Text>{home.profile.about}</Text>}
            {can.manage && (
              <div style={{ marginTop: 14 }}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    home.status === "active"
                      ? question({
                          title: "Close this dashboard?",
                          text: "Nobody from the home can use it until you open it again. All records are kept.",
                          confirm: "Close dashboard",
                          danger: true,
                          run: () => act("ask", "PUT", "/status", { active: false }, "Dashboard closed"),
                        })
                      : act("open", "PUT", "/status", { active: true }, "Dashboard opened")
                  }
                >
                  {home.status === "active" ? "Close this dashboard" : "Open this dashboard again"}
                </Button>
              </div>
            )}
          </Card>
        </Page>
      </Two>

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
              loading={busy !== null}
              disabled={ask?.note?.required && !note.trim()}
              onClick={async () => {
                if (ask && (await ask.run(note.trim()))) setAsk(null);
              }}
            >
              {ask?.confirm}
            </Button>
          </>
        }
      >
        <Stack>
          <Text>{ask?.text}</Text>
          {ask?.note && (
            <Label>
              {ask.note.label}
              <textarea maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Label>
          )}
        </Stack>
      </Modal>
      <Modal
        open={link !== null}
        onClose={() => setLink(null)}
        title={link?.url ? "Sign-up link" : "Access given back"}
        footer={<Button onClick={() => setLink(null)}>Done</Button>}
      >
        {link?.url ? (
          <Stack>
            <Muted>
              Send this link to {link.email} yourself. It works once, for 7 days, and is not shown again. Anyone who has it
              can open this home&rsquo;s dashboard, so send it privately.
            </Muted>
            <Label>
              Link
              <input readOnly value={link.url} onFocus={(e) => e.target.select()} />
            </Label>
            <Button
              variant="secondary"
              onClick={() =>
                navigator.clipboard.writeText(link.url!).then(
                  () => toast.push({ message: "Link copied", tone: "success" }),
                  () => toast.push({ message: "Select the link and copy it by hand.", tone: "warning" })
                )
              }
            >
              Copy link
            </Button>
          </Stack>
        ) : (
          <Muted>{link?.email} already has an account and can sign in with the same password as before.</Muted>
        )}
      </Modal>
      <Modal
        open={picture !== null}
        onClose={() => {
          if (picture) URL.revokeObjectURL(picture);
          setPicture(null);
        }}
        title="Report photo"
        size="lg"
      >
        {picture && <Picture src={picture} alt="Photo from the report" />}
      </Modal>
    </Page>
  );
}

function ReportBody({
  r,
  currency,
  busy,
  open,
}: {
  r: Report;
  currency: string;
  busy: string | null;
  open: (period: string, photo: string) => void;
}) {
  return (
    <Stack>
      <Muted>{r.data.children_supported} children lived in the home</Muted>
      <Text>{r.data.progress}</Text>
      {r.data.problems && (
        <Banner tone="warning" title="Problems">
          {r.data.problems}
        </Banner>
      )}
      <ReportFigures data={r.data} currency={currency} />
      {r.review_note && <Muted>Your message: {r.review_note}</Muted>}
      {r.photos.length > 0 && (
        <Row>
          {r.photos.map((p, i) => (
            <Button key={p.id} size="sm" variant="secondary" loading={busy === p.id} onClick={() => open(r.period, p.id)}>
              Photo {i + 1}
            </Button>
          ))}
        </Row>
      )}
    </Stack>
  );
}

function Request({ r, act, busy, canReply }: { r: HelpRequest; act: Act; busy: string | null; canReply: boolean }) {
  const [text, setText] = useState("");
  return (
    <details open={!r.closed} style={{ flex: "1 1 100%" }}>
      <summary style={{ cursor: "pointer", padding: "6px 0", fontSize: 14 }}>
        <b>{r.subject}</b>{" "}
        <Badge tone={r.closed ? "neutral" : r.kind === "urgent" ? "danger" : "info"}>
          {r.closed ? "Closed" : REQUEST_LABEL[r.kind]}
        </Badge>
      </summary>
      <Stack>
        <Conversation request={r} side="staff" />
        {canReply && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act(r.id, "POST", `/requests/${r.id}/replies`, { message: text }, "Reply sent")) setText("");
            }}
          >
            <Stack>
              <Label>
                Reply
                <textarea required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
              </Label>
              <Row>
                <Button type="submit" size="sm" loading={busy === r.id} disabled={!text.trim()}>
                  Send reply
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  loading={busy === `c${r.id}`}
                  onClick={() => act(`c${r.id}`, "PUT", `/requests/${r.id}`, { closed: !r.closed }, r.closed ? "Opened again" : "Closed")}
                >
                  {r.closed ? "Open again" : "Close"}
                </Button>
              </Row>
            </Stack>
          </form>
        )}
      </Stack>
    </details>
  );
}
