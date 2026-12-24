"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styled, { css } from "styled-components";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input } from "@/components/ui/Field";
import { fileToPhoto, toPhoto, type Photo } from "@/lib/capture";
import {
  startVerification,
  submitVerification,
  uploadVerificationPhoto,
  type PhotoKind,
  type VerificationView,
} from "@/lib/application";
import { media } from "@/styles/theme";

/* ───── Shell ───── */

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  background: rgba(8, 20, 40, 0.6);
  ${media.md} {
    place-items: center;
    padding: 1.5rem;
  }
`;

const Dialog = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100dvh;
  background: #fff;
  outline: none;
  ${media.md} {
    width: 460px;
    height: min(760px, calc(100dvh - 3rem));
    border-radius: 24px;
    overflow: hidden;
    box-shadow: 0 30px 80px rgba(8, 20, 40, 0.35);
  }
`;

const Bar = styled.div`
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  align-items: center;
  padding: 0.75rem 0.9rem 0.6rem;
`;

const IconButton = styled.button`
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: ${({ theme }) => theme.colors.inkSoft};
  cursor: pointer;
  &:hover {
    background: ${({ theme }) => theme.colors.bgSoft};
  }
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
  }
`;

const Track = styled.div`
  height: 4px;
  margin: 0 0.75rem;
  border-radius: 2px;
  background: ${({ theme }) => theme.colors.border};
  overflow: hidden;
  div {
    height: 100%;
    border-radius: 2px;
    background: ${({ theme }) => theme.colors.foundationGreen};
    transition: width 0.3s;
  }
`;

const Content = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 1rem 1.5rem 1.25rem;
`;

const Foot = styled.div`
  display: grid;
  gap: 0.6rem;
  padding: 0.9rem 1.5rem calc(1.1rem + env(safe-area-inset-bottom));
  border-top: 1px solid ${({ theme }) => theme.colors.border};
`;

const Heading = styled.h2`
  margin: 0 0 0.45rem;
  font-family: ${({ theme }) => theme.font.heading};
  font-size: 1.55rem;
  line-height: 1.2;
  color: ${({ theme }) => theme.colors.trustBlue};
  outline: none;
`;

const Text = styled.p`
  margin: 0 0 1.1rem;
  font-size: 0.95rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkSoft};
`;

const Alert = styled.p<{ $tone: "error" | "warn" }>`
  margin: 0 0 1rem;
  padding: 0.75rem 0.9rem;
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: 0.88rem;
  line-height: 1.5;
  color: ${({ $tone }) => ($tone === "error" ? "#991b1b" : "#92400e")};
  background: ${({ $tone }) => ($tone === "error" ? "#fef2f2" : "#fffbeb")};
  border: 1px solid ${({ $tone }) => ($tone === "error" ? "#fecaca" : "#fde68a")};
`;

/* ───── Lists and choices ───── */

const Steps = styled.ol`
  list-style: none;
  margin: 0 0 1.25rem;
  padding: 0;
  display: grid;
  gap: 0.9rem;
  li {
    display: grid;
    grid-template-columns: 44px 1fr;
    gap: 0.9rem;
    align-items: center;
    font-size: 0.93rem;
    line-height: 1.45;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  strong {
    display: block;
    color: ${({ theme }) => theme.colors.ink};
  }
  svg {
    box-sizing: border-box;
    width: 44px;
    height: 44px;
    padding: 10px;
    border-radius: 12px;
    background: ${({ theme }) => theme.colors.bgSoft};
    color: ${({ theme }) => theme.colors.trustBlue};
  }
`;

const Choices = styled.fieldset`
  border: 0;
  margin: 0 0 1.25rem;
  padding: 0;
  display: grid;
  gap: 0.6rem;
  legend {
    padding: 0;
    margin-bottom: 0.5rem;
    font-size: 0.88rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.ink};
  }
`;

const Choice = styled.label<{ $on: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-height: 56px;
  padding: 0.7rem 1rem;
  border-radius: 14px;
  border: 1.5px solid ${({ theme, $on }) => ($on ? theme.colors.trustBlue : theme.colors.border)};
  background: ${({ theme, $on }) => ($on ? theme.colors.bgSoft : "#fff")};
  cursor: pointer;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.ink};
  small {
    display: block;
    font-weight: 400;
    font-size: 0.82rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  input {
    width: 20px;
    height: 20px;
    accent-color: ${({ theme }) => theme.colors.trustBlue};
  }
  &:focus-within {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 2px;
  }
`;

const Fields = styled.div`
  display: grid;
  gap: 1rem;
`;

/* ───── Viewfinder ───── */

const Stage = styled.div<{ $id: boolean }>`
  position: relative;
  width: 100%;
  aspect-ratio: ${({ $id }) => ($id ? "4 / 3" : "4 / 5")};
  max-height: 52dvh;
  margin: 0 auto;
  border-radius: 18px;
  overflow: hidden;
  background: #0b1526;
  color: #fff;
  video,
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  img {
    object-fit: contain;
  }
`;

const Guide = styled.div<{ $id: boolean }>`
  position: absolute;
  pointer-events: none;
  border: 3px solid #fff;
  box-shadow: 0 0 0 999px rgba(8, 20, 40, 0.5);
  ${({ $id }) =>
    $id
      ? css`
          inset: 0;
          margin: auto;
          width: 88%;
          aspect-ratio: 1.586;
          border-radius: 14px;
        `
      : css`
          inset: 0;
          margin: auto;
          height: 76%;
          aspect-ratio: 0.74;
          border-radius: 50%;
        `}
`;

const Count = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 5rem;
  font-weight: 700;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.6);
`;

const StageNote = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  padding: 1.5rem;
  text-align: center;
  font-size: 0.92rem;
  line-height: 1.5;
`;

const Tips = styled.ul`
  margin: 0.9rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.88rem;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkSoft};
`;

const HiddenInput = styled.input`
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
`;

const Retake = styled.button`
  min-height: 32px;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  text-decoration: underline;
  color: ${({ theme }) => theme.colors.trustBlue};
  cursor: pointer;
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
`;

const Done = styled.div`
  display: grid;
  justify-items: center;
  text-align: center;
  padding-top: 3.5rem;
  svg {
    box-sizing: border-box;
    width: 84px;
    height: 84px;
    padding: 20px;
    margin-bottom: 1.4rem;
    border-radius: 50%;
    background: #dcfce7;
    color: #15803d;
  }
  code {
    font-size: 1.05rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.ink};
  }
`;

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const ICON = {
  card: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 10h4M7 14h4M15 9h2v3h-2z",
  face: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 10h.01M15 10h.01M9 15c1.8 1.4 4.2 1.4 6 0",
  person: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M16 11l2 2 4-4",
  check: "M20 6 9 17l-5-5",
};

/* ───── Content ───── */

const DOCUMENTS = [
  { value: "National ID", hint: "Front and back" },
  { value: "Passport", hint: "Photo page only" },
  { value: "Driving licence", hint: "Front and back" },
];

function shotCopy(kind: PhotoKind, documentType: string): { title: string; body: string } {
  const doc = documentType === "National ID" ? "national ID" : documentType.toLowerCase();
  switch (kind) {
    case "id_front":
      return documentType === "Passport"
        ? { title: "Photo page of your passport", body: "Open it at the page with your photo and fit the page inside the frame." }
        : { title: `Front of your ${doc}`, body: "Place it on a dark, flat surface and fit it inside the frame." };
    case "id_back":
      return { title: `Back of your ${doc}`, body: "Turn it over and fit it inside the frame." };
    case "selfie_front":
      return { title: "Look straight ahead", body: "Fit your face inside the oval and look at the camera." };
    case "selfie_left":
      return { title: "Turn your head to the left", body: "Turn slowly until one ear faces the camera. Keep your face inside the oval." };
    case "selfie_right":
      return { title: "Turn your head to the right", body: "Now turn the other way. Keep your face inside the oval." };
  }
}

const messageOf = (e: unknown) =>
  e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.";

/* ───── Capture ───── */

function Capture({
  kind,
  documentType,
  onAccept,
}: {
  kind: PhotoKind;
  documentType: string;
  onAccept: (photo: Blob, source: "camera" | "upload") => Promise<void>;
}) {
  const isId = kind.startsWith("id_");
  const copy = shotCopy(kind, documentType);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<"starting" | "on" | "blocked">("starting");
  const [count, setCount] = useState(0);
  const [photo, setPhoto] = useState<(Photo & { source: "camera" | "upload" }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The camera only runs while there is something to photograph.
  const reviewing = photo !== null;
  useEffect(() => {
    if (reviewing) return;
    let stream: MediaStream | null = null;
    let gone = false;
    setCamera("starting");
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: isId ? { ideal: "environment" } : "user",
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (gone || !video.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
        if (!gone) setCamera("on");
      } catch {
        stream?.getTracks().forEach((t) => t.stop());
        if (!gone) setCamera("blocked");
      }
    })();
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [isId, reviewing]);

  useEffect(() => {
    const url = photo?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo]);

  const shoot = useCallback(async () => {
    setError(null);
    try {
      const box = stage.current!.getBoundingClientRect();
      setPhoto({ ...(await toPhoto(video.current!, box.width / box.height)), source: "camera" });
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  // Selfies get a countdown: with your head turned you cannot see the button.
  useEffect(() => {
    if (count === 0) return;
    const t = setTimeout(() => {
      if (count === 1) void shoot();
      setCount(count - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [count, shoot]);

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setCount(0);
    try {
      setPhoto({ ...(await fileToPhoto(file)), source: "upload" });
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function accept() {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      await onAccept(photo.blob, photo.source);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <>
      <Content>
        <Heading tabIndex={-1}>{photo ? "Is this photo clear?" : copy.title}</Heading>
        <Text>
          {photo
            ? isId
              ? "All four corners should be visible and every word easy to read."
              : "Your whole face should be visible, sharp and well lit."
            : copy.body}
        </Text>
        {error && <Alert $tone="error" role="alert">{error}</Alert>}
        {photo?.warning && !error && <Alert $tone="warn" role="status">{photo.warning}</Alert>}
        <Stage ref={stage} $id={isId}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt={`Your photo: ${copy.title}`} />
          ) : (
            <>
              {/* Selfies are mirrored on screen only, like a mirror. */}
              <video
                ref={video}
                muted
                playsInline
                aria-label="Camera preview"
                style={{ transform: isId ? undefined : "scaleX(-1)", opacity: camera === "on" ? 1 : 0 }}
              />
              {camera === "on" && <Guide $id={isId} />}
              {count > 0 && <Count role="status">{count}</Count>}
              {camera === "starting" && <StageNote>Starting your camera. Choose “Allow” if your browser asks.</StageNote>}
              {camera === "blocked" && (
                <StageNote>
                  We could not open a camera. Allow camera access in your browser settings and
                  reopen this check, or choose a photo below.
                </StageNote>
              )}
            </>
          )}
        </Stage>
        {!photo && (
          <Tips>
            {isId ? (
              <>
                <li>Use the original document, not a copy or a screen</li>
                <li>Avoid glare and shadows, and keep your fingers off the text</li>
              </>
            ) : (
              <>
                <li>Face a window or a light</li>
                <li>Take off sunglasses, hats and masks</li>
              </>
            )}
          </Tips>
        )}
      </Content>
      <Foot>
        {photo ? (
          <>
            <Button full onClick={accept} loading={busy}>Use this photo</Button>
            <Button full variant="ghost" onClick={() => { setPhoto(null); setError(null); }} disabled={busy}>
              Take it again
            </Button>
          </>
        ) : (
          <>
            <Button full onClick={isId ? shoot : () => setCount(3)} disabled={camera !== "on" || count > 0}>
              {count > 0 ? "Hold still" : isId ? "Take photo" : "Take selfie"}
            </Button>
            <Button full variant="ghost" onClick={() => picker.current?.click()}>
              Choose a photo instead
            </Button>
            <HiddenInput ref={picker} type="file" accept="image/*" onChange={choose} tabIndex={-1} aria-hidden="true" />
          </>
        )}
      </Foot>
    </>
  );
}

/* ───── Flow ───── */

type Screen = "intro" | "document" | "capture" | "done";

/**
 * Guided identity check: consent, document choice, ID photos, selfies. Each
 * photo is sent as soon as it is accepted, so an interrupted check resumes at
 * the first photo that is still missing.
 */
export function VerificationFlow({
  name,
  country,
  documentType,
  current,
  onChange,
  onClose,
}: {
  name: string;
  country: string;
  documentType: string;
  current: VerificationView;
  onChange: (v: VerificationView) => void;
  onClose: () => void;
}) {
  const resuming = current.state === "pending";
  const [screen, setScreen] = useState<Screen>(resuming ? "capture" : "intro");
  const [view, setView] = useState(current);
  const [consent, setConsent] = useState(false);
  const [form, setForm] = useState({
    document_type: current.document_type || documentType,
    document_country: current.document_country || country,
    date_of_birth: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  const required = useMemo(() => view.required ?? [], [view]);
  const [redo, setRedo] = useState<PhotoKind | null>(null);
  const next = redo ?? required.find((k) => !view.captured?.includes(k));

  const update = useCallback(
    (v: VerificationView) => {
      setView(v);
      onChange(v);
    },
    [onChange]
  );

  // Modal behaviour: lock the page, keep focus inside, restore it on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);
  useEffect(() => {
    // Move screen readers and keyboards to the new screen's heading.
    dialog.current?.querySelector<HTMLElement>("h2")?.focus();
  }, [screen, next]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") return onClose();
    if (e.key !== "Tab") return;
    const items = [
      ...dialog.current!.querySelectorAll<HTMLElement>("button, input, a[href]"),
    ].filter((el) => !el.hasAttribute("disabled") && el.tabIndex >= 0);
    const first = items[0];
    const last = items[items.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || !items.includes(at as HTMLElement))) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  async function begin() {
    setBusy(true);
    setError(null);
    try {
      update(await startVerification({ consent, ...form }));
      setScreen("capture");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      update(await submitVerification());
      setScreen("done");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const total = required.length || 5;
  const taken = total - required.filter((k) => !view.captured?.includes(k)).length;
  const progress =
    screen === "intro" ? 6 : screen === "document" ? 16 : screen === "done" ? 100 : 25 + (taken / total) * 65;

  return createPortal(
    <Backdrop>
      <Dialog ref={dialog} role="dialog" aria-modal="true" aria-label="Identity check" onKeyDown={onKeyDown}>
        <Bar>
          {screen === "document" || (screen === "capture" && !busy) ? (
            <IconButton
              type="button"
              aria-label="Back"
              onClick={() => { setError(null); if (redo) setRedo(null); else setScreen(screen === "document" ? "intro" : "document"); }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
            </IconButton>
          ) : (
            <span />
          )}
          <span />
          <IconButton type="button" aria-label="Close identity check" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </IconButton>
        </Bar>
        <Track
          role="progressbar"
          aria-label="Identity check progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <div style={{ width: `${progress}%` }} />
        </Track>

        {screen === "intro" && (
          <>
            <Content>
              <Heading tabIndex={-1}>Let&rsquo;s verify your identity</Heading>
              <Text>
                This confirms that you are <strong>{name}</strong>, the person authorised to act
                for your organisation.
              </Text>
              <Steps>
                <li><Icon d={ICON.card} /><span><strong>Photograph your ID</strong>National ID, passport or driving licence</span></li>
                <li><Icon d={ICON.face} /><span><strong>Take three selfies</strong>Facing forward, then turning left and right</span></li>
                <li><Icon d={ICON.person} /><span><strong>We review them</strong>A member of our team compares your photos</span></li>
              </Steps>
              <Checkbox checked={consent} onChange={setConsent}>
                I agree that Sarah&rsquo;s Foundation may collect photos of my ID and face, and my
                date of birth, to verify my identity. Only staff who review identity checks can see
                them, and they are deleted after the review.
              </Checkbox>
            </Content>
            <Foot>
              <Button full onClick={() => setScreen("document")} disabled={!consent}>Continue</Button>
            </Foot>
          </>
        )}

        {screen === "document" && (
          <>
            <Content>
              <Heading tabIndex={-1}>Choose your ID</Heading>
              <Text>It must be an original document that has not expired.</Text>
              {error && <Alert $tone="error" role="alert">{error}</Alert>}
              <Choices>
                <legend>Type of document</legend>
                {DOCUMENTS.map((d) => (
                  <Choice key={d.value} $on={form.document_type === d.value}>
                    <input
                      type="radio"
                      name="document_type"
                      checked={form.document_type === d.value}
                      onChange={() => setForm((f) => ({ ...f, document_type: d.value }))}
                    />
                    <span>{d.value}<small>{d.hint}</small></span>
                  </Choice>
                ))}
              </Choices>
              <Fields>
                <Field label="Country that issued it" required>
                  {(p) => (
                    <Input {...p} maxLength={80} value={form.document_country} onChange={(e) => setForm((f) => ({ ...f, document_country: e.target.value }))} />
                  )}
                </Field>
                <Field label="Your date of birth" required>
                  {(p) => (
                    <Input {...p} type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} autoComplete="bday" value={form.date_of_birth} onChange={(e) => setForm((f) => ({ ...f, date_of_birth: e.target.value }))} />
                  )}
                </Field>
                {resuming && (
                  <Checkbox checked={consent} onChange={setConsent}>
                    I agree that Sarah&rsquo;s Foundation may use these details and photos to verify
                    my identity.
                  </Checkbox>
                )}
              </Fields>
            </Content>
            <Foot>
              <Button
                full
                onClick={begin}
                loading={busy}
                disabled={!consent || !form.document_type || !form.document_country.trim() || !form.date_of_birth}
              >
                Continue
              </Button>
            </Foot>
          </>
        )}

        {screen === "capture" && next && (
          <Capture
            key={next}
            kind={next}
            documentType={view.document_type ?? form.document_type}
            onAccept={async (blob, source) => {
              update(await uploadVerificationPhoto(next, blob, source));
              setRedo(null);
            }}
          />
        )}

        {screen === "capture" && !next && (
          <>
            <Content>
              <Heading tabIndex={-1}>Ready to send</Heading>
              <Text>
                All {required.length} photos are uploaded. After you send them you cannot change
                them, or your legal name, until the review is finished.
              </Text>
              {error && <Alert $tone="error" role="alert">{error}</Alert>}
              <Steps>
                {required.map((k) => (
                  <li key={k}><Icon d={ICON.check} /><span>
                      <strong>{shotCopy(k, view.document_type ?? "").title}</strong>
                      <Retake type="button" disabled={busy} onClick={() => setRedo(k)}>
                        Retake<span className="sr-only"> {shotCopy(k, view.document_type ?? "").title}</span>
                      </Retake>
                    </span></li>
                ))}
              </Steps>
            </Content>
            <Foot>
              <Button full onClick={send} loading={busy}>Send for review</Button>
            </Foot>
          </>
        )}

        {screen === "done" && (
          <>
            <Content>
              <Done>
                <Icon d={ICON.check} />
                <Heading tabIndex={-1}>Your photos were sent</Heading>
                <Text>
                  Our team will review them. The result will appear in your application, so check
                  back on this device. You can carry on with the other sections now.
                </Text>
                <Text>Your reference is <code>{view.inquiry_id}</code></Text>
              </Done>
            </Content>
            <Foot>
              <Button full onClick={onClose}>Back to my application</Button>
            </Foot>
          </>
        )}
      </Dialog>
    </Backdrop>,
    document.body
  );
}
