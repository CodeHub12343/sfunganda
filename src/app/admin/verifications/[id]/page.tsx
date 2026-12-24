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
import { RESULT_LABEL } from "../labels";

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

const Columns = styled.div`
  display: grid;
  gap: 16px;
  align-items: start;
  ${amMedia.lg} {
    grid-template-columns: minmax(0, 1fr) 360px;
  }
  > div {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
`;

const H2 = styled.h2`
  margin: 0 0 12px;
  font-size: 15px;
  color: var(--am-ink);
`;

const Photos = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 12px;
`;

const Figure = styled.figure`
  margin: 0;
  min-width: 0;
  button {
    display: block;
    width: 100%;
    height: 220px;
    padding: 0;
    border: 1px solid var(--am-border);
    border-radius: var(--am-radius-md);
    background: #0f172a;
    overflow: hidden;
    cursor: zoom-in;
    &:focus-visible {
      outline: 2px solid var(--am-brand-600);
      outline-offset: 2px;
    }
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  figcaption {
    margin-top: 6px;
    font-size: 13px;
    color: var(--am-ink);
    small {
      display: block;
      color: var(--am-ink-muted);
    }
  }
`;

const Placeholder = styled.div`
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 8px;
  height: 220px;
  padding: 12px;
  text-align: center;
  font-size: 13px;
  color: var(--am-ink-muted);
  background: var(--am-bg-soft);
  border-radius: var(--am-radius-md);
`;

const Facts = styled.dl`
  display: grid;
  gap: 10px;
  margin: 0;
  font-size: 14px;
  div {
    display: grid;
    grid-template-columns: 130px minmax(0, 1fr);
    gap: 10px;
  }
  dt {
    color: var(--am-ink-muted);
  }
  dd {
    margin: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
    color: var(--am-ink);
  }
`;

const Check = styled.label`
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 9px 0;
  font-size: 14px;
  line-height: 1.45;
  color: var(--am-ink);
  cursor: pointer;
  input {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--am-brand-600);
  }
`;

const Stack = styled.div`
  display: grid;
  gap: 10px;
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
  select {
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

const History = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 14px;
  font-size: 13px;
  color: var(--am-ink-muted);
  p {
    margin: 4px 0 0;
    white-space: pre-line;
  }
`;

const Viewer = styled.div`
  height: min(62vh, 620px);
  overflow: auto;
  display: flex;
  background: #0f172a;
  border-radius: var(--am-radius-md);
  img {
    margin: auto;
    flex: none;
    transition: transform 0.15s;
  }
`;

const Tools = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
`;

const PHOTO_LABEL: Record<string, string> = {
  id_front: "ID, front",
  id_back: "ID, back",
  selfie_front: "Selfie, facing forward",
  selfie_left: "Selfie, head turned left",
  selfie_right: "Selfie, head turned right",
};

const CHECKS: [key: string, label: string][] = [
  ["document_genuine", "The document looks genuine, with no signs of editing"],
  ["document_in_date", "The document has not expired"],
  ["name_matches", "The name on the document matches the applicant's name"],
  ["birth_date_matches", "The date of birth on the document matches"],
  ["face_matches", "The face on the document matches all three selfies"],
  ["selfies_live", "The selfies look like a live person, not a photo of a photo or a screen"],
];

const REASONS: Record<string, { label: string; message: string }> = {
  photo_unclear: { label: "ID photo is unclear", message: "The photo of your ID is too dark, blurred or has glare. Please take it again in good light." },
  document_cropped: { label: "ID is cut off", message: "Part of your ID is outside the photo. Please make sure all four corners are visible." },
  document_expired: { label: "ID has expired", message: "The ID you sent has expired. Please use one that is still valid." },
  document_unsupported: { label: "Wrong kind of document", message: "We cannot accept this document. Please use a national ID, passport or driving licence." },
  details_mismatch: { label: "Name or birth date does not match", message: "The details on your ID do not match the ones you entered. Please check your name and date of birth." },
  selfie_unclear: { label: "Selfies are unclear", message: "Your face is not clear in the selfies. Please take them again in good light, without a hat or sunglasses." },
  face_mismatch: { label: "Face does not match the ID", message: "We could not match your selfies to the photo on your ID." },
  document_suspect: { label: "Document may not be genuine", message: "We could not confirm that your ID is genuine." },
  other: { label: "Other", message: "" },
};

type Detail = {
  id: string;
  inquiry_id: string;
  result: string;
  version: number;
  attempt: number;
  can_decide: boolean;
  is_latest: boolean;
  person_name: string;
  date_of_birth: string | null;
  document_type: string;
  document_country: string;
  id_number_ending: string | null;
  role: string | null;
  organisation_name: string | null;
  organisation_country: string | null;
  application_reference: string | null;
  submitted_at: string | null;
  purge_after: string | null;
  purged_at: string | null;
  required: string[];
  images: { kind: string; width: number; height: number; source: string }[];
  signals: { level: "warning" | "info"; text: string }[];
  history: {
    id: string;
    inquiry_id: string;
    attempt: number;
    result: string;
    decided_at: string | null;
    decided_by: string | null;
    reason: string | null;
    message: string | null;
    note: string | null;
  }[];
};

const when = (d: string) =>
  new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/** Date of birth is a calendar date, so it must not shift with the time zone. */
const day = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString([], { dateStyle: "long", timeZone: "UTC" });

function PhotoTile({
  id,
  image,
  onOpen,
}: {
  id: string;
  image: Detail["images"][number];
  onOpen: (url: string, label: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const label = PHOTO_LABEL[image.kind] ?? image.kind;

  // Fetched once into memory. A plain <img src> could load it again for the
  // enlarged view, and every load is written to the audit log.
  useEffect(() => {
    const ctl = new AbortController();
    let made: string | null = null;
    setFailed(false);
    fetch(`/api/v1/admin/verifications/${id}/images/${image.kind}`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: ctl.signal,
    })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("failed"))))
      .then((b) => {
        if (ctl.signal.aborted) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      })
      .catch(() => {
        if (!ctl.signal.aborted) setFailed(true);
      });
    return () => {
      ctl.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, image.kind, tries]);

  return (
    <Figure>
      {failed ? (
        <Placeholder>
          This photo could not be loaded.
          <Button variant="secondary" onClick={() => setTries((n) => n + 1)}>Try again</Button>
        </Placeholder>
      ) : url ? (
        <button type="button" onClick={() => onOpen(url, label)} aria-label={`Enlarge: ${label}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={label} />
        </button>
      ) : (
        <Skeleton height={220} radius="var(--am-radius-md)" />
      )}
      <figcaption>
        {label}
        <small>{image.source === "camera" ? "Taken with camera" : "Uploaded file"} · {image.width}×{image.height}</small>
      </figcaption>
    </Figure>
  );
}

export default function ReviewVerification({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useAdminToast();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState<"retake" | "decline" | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState<{ url: string; label: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [turn, setTurn] = useState(0);

  const load = useCallback(async () => {
    try {
      setData(await api<Detail>(`/admin/verifications/${id}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function decide(body: Record<string, unknown>, done: string) {
    if (!data) return;
    setBusy(true);
    setProblem(null);
    try {
      setData(
        await api<Detail>(`/admin/verifications/${id}/decision`, {
          json: { version: data.version, note: note.trim() || undefined, ...body },
        })
      );
      setAsking(null);
      setNote("");
      toast.push({ message: done, tone: "success" });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The decision could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function ask(kind: "retake" | "decline") {
    setReason("");
    setMessage("");
    setProblem(null);
    setAsking(kind);
  }

  if (error && !data) {
    return (
      <Page>
        <Back data-am-back href="/admin/verifications">← Identity checks</Back>
        <EmptyState
          title="Could not open this check"
          description={error}
          action={<Button onClick={load}>Try again</Button>}
        />
      </Page>
    );
  }
  if (!data) {
    return (
      <Page>
        <Skeleton height={32} width={240} />
        <Skeleton height={260} />
        <Skeleton height={260} />
      </Page>
    );
  }

  const status = RESULT_LABEL[data.result];
  const ids = data.images.filter((i) => i.kind.startsWith("id_"));
  const selfies = data.images.filter((i) => i.kind.startsWith("selfie_"));
  const open = data.result === "processing";
  const allChecked = CHECKS.every(([k]) => checks[k]);
  const canReopen = data.result === "failed" && data.is_latest && data.can_decide;

  const photoCard = (title: string, list: Detail["images"]) => (
    <Card padding="md">
      <H2>{title}</H2>
      {list.length > 0 ? (
        <Photos>
          {list.map((i) => (
            <PhotoTile
              key={i.kind}
              id={data.id}
              image={i}
              onOpen={(url, label) => {
                setZoom(1);
                setTurn(0);
                setZoomed({ url, label });
              }}
            />
          ))}
        </Photos>
      ) : (
        <Placeholder>
          {data.purged_at
            ? `Deleted on ${when(data.purged_at)} under the retention policy.`
            : "No photos yet."}
        </Placeholder>
      )}
    </Card>
  );

  return (
    <Page>
      <Back data-am-back href="/admin/verifications">← Identity checks</Back>
      <Head>
        <h1>{data.person_name}</h1>
        <Badge tone={status?.tone}>{status?.label ?? data.result}</Badge>
        <p>
          {data.inquiry_id} · attempt {data.attempt}
          {data.submitted_at && ` · sent ${when(data.submitted_at)}`}
        </p>
      </Head>

      {data.signals.map((s) => (
        <Banner key={s.text} tone={s.level}>{s.text}</Banner>
      ))}

      <Columns>
        <div>
          {photoCard("Identity document", ids)}
          {photoCard("Selfies", selfies)}
        </div>

        <div>
          <Card padding="md">
            <H2>Compare with the document</H2>
            <Facts>
              <div><dt>Full name</dt><dd>{data.person_name}</dd></div>
              <div><dt>Date of birth</dt><dd>{data.date_of_birth ? day(data.date_of_birth) : "Deleted"}</dd></div>
              <div><dt>Document</dt><dd>{data.document_type}</dd></div>
              <div><dt>Issued by</dt><dd>{data.document_country}</dd></div>
              {data.id_number_ending && <div><dt>ID number</dt><dd>{data.id_number_ending}</dd></div>}
              {data.role && <div><dt>Role</dt><dd>{data.role}</dd></div>}
              <div>
                <dt>Organisation</dt>
                <dd>{[data.organisation_name, data.organisation_country].filter(Boolean).join(", ") || "Not given"}</dd>
              </div>
              {data.application_reference && <div><dt>Application</dt><dd>{data.application_reference}</dd></div>}
            </Facts>
          </Card>

          {open && data.can_decide && (
            <Card padding="md">
              <H2>Your decision</H2>
              {CHECKS.map(([key, label]) => (
                <Check key={key}>
                  <input
                    type="checkbox"
                    checked={checks[key] ?? false}
                    onChange={(e) => setChecks((c) => ({ ...c, [key]: e.target.checked }))}
                  />
                  {label}
                </Check>
              ))}
              <Stack style={{ marginTop: 10 }}>
                <Label>
                  Staff note (optional)
                  <small>The applicant does not see this.</small>
                  <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                </Label>
                {problem && !asking && <Banner tone="danger">{problem}</Banner>}
                <Button
                  variant="primary"
                  fullWidth
                  loading={busy && !asking}
                  disabled={!allChecked || busy}
                  onClick={() =>
                    decide(
                      { decision: "approve", checklist: Object.fromEntries(CHECKS.map(([k]) => [k, true])) },
                      "Identity approved"
                    )
                  }
                >
                  {allChecked ? "Approve identity" : "Tick every point to approve"}
                </Button>
                <Button variant="secondary" fullWidth disabled={busy} onClick={() => ask("retake")}>
                  Ask for new photos
                </Button>
                <Button variant="danger" fullWidth disabled={busy} onClick={() => ask("decline")}>
                  Decline
                </Button>
              </Stack>
            </Card>
          )}
          {open && !data.can_decide && (
            <Banner tone="info">Only a founder or director can decide this check.</Banner>
          )}
          {canReopen && (
            <Card padding="md">
              <Stack>
                <H2>Declined by mistake?</H2>
                <Button variant="secondary" fullWidth onClick={() => ask("retake")}>
                  Let the applicant try again
                </Button>
              </Stack>
            </Card>
          )}

          <Card padding="md">
            <H2>History</H2>
            <History>
              {data.history.map((h) => (
                <li key={h.id}>
                  <Badge tone={RESULT_LABEL[h.result]?.tone}>{RESULT_LABEL[h.result]?.label ?? h.result}</Badge>{" "}
                  {h.id === data.id ? (
                    <strong>Attempt {h.attempt}</strong>
                  ) : (
                    <Link href={`/admin/verifications/${h.id}`}>Attempt {h.attempt}</Link>
                  )}
                  {h.decided_at && <p>{h.decided_by ?? "Staff"}, {when(h.decided_at)}</p>}
                  {h.message && <p>To applicant: {h.message}</p>}
                  {h.note && <p>Staff note: {h.note}</p>}
                </li>
              ))}
            </History>
            {data.purge_after && !data.purged_at && (
              <p style={{ margin: "14px 0 0", fontSize: 12, color: "var(--am-ink-muted)" }}>
                Photos and date of birth will be deleted after {when(data.purge_after)}.
              </p>
            )}
          </Card>
        </div>
      </Columns>

      <Modal
        open={asking !== null}
        onClose={() => !busy && setAsking(null)}
        title={asking === "decline" ? "Decline this identity check?" : "Ask for new photos"}
        description={
          asking === "decline"
            ? "The applicant cannot start another check unless you allow it later."
            : "The applicant will be asked to take all of their photos again."
        }
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setAsking(null)}>Cancel</Button>
            <Button
              variant={asking === "decline" ? "danger" : "primary"}
              loading={busy}
              disabled={!reason || !message.trim() || busy}
              onClick={() =>
                decide(
                  { decision: asking, reason, message: message.trim() },
                  asking === "decline" ? "Check declined" : "New photos requested"
                )
              }
            >
              {asking === "decline" ? "Decline" : "Send request"}
            </Button>
          </>
        }
      >
        <Stack>
          <Label>
            Reason
            <select
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setMessage(REASONS[e.target.value]?.message ?? "");
              }}
            >
              <option value="" disabled>Choose a reason</option>
              {Object.entries(REASONS).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
            </select>
          </Label>
          <Label>
            Message to the applicant
            <small>They will read exactly this text.</small>
            <textarea rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Label>
          {problem && <Banner tone="danger">{problem}</Banner>}
        </Stack>
      </Modal>

      <Modal open={zoomed !== null} onClose={() => setZoomed(null)} title={zoomed?.label} size="lg">
        {zoomed && (
          <>
            <Viewer>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomed.url}
                alt={zoomed.label}
                style={{ width: `${zoom * 100}%`, transform: `rotate(${turn}deg)` }}
              />
            </Viewer>
            <Tools>
              <Button variant="secondary" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>Zoom out</Button>
              <Button variant="secondary" disabled={zoom >= 4} onClick={() => setZoom((z) => Math.min(4, z + 0.5))}>Zoom in</Button>
              <Button variant="secondary" onClick={() => setTurn((t) => t + 90)}>Rotate</Button>
            </Tools>
          </>
        )}
      </Modal>
    </Page>
  );
}
