"use client";

import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { motion, AnimatePresence } from "framer-motion";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea, Select, Checkbox } from "@/components/ui/Field";
import { PersonaVerification } from "@/components/program/PersonaVerification";
import {
  clearCredentials,
  getToken,
  loadApplication,
  loadVerification,
  saveSections,
  startApplication as startApplicationApi,
  startVerification,
  submitApplication,
  type ApplicationSections,
  type ApplicationView,
  type VerificationView,
} from "@/lib/application";
import { media } from "@/styles/theme";

/* ───── Layout ───── */

const Hero = styled.section`
  padding: clamp(130px, 16vh, 180px) 0 ${({ theme }) => theme.space[4]};
  background: ${({ theme }) => theme.gradients.dawn};
`;

const HeroTitle = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h2};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.5rem 0 0;
  line-height: 1.12;
`;

const HeroSub = styled.p`
  margin-top: 1rem;
  font-size: 1.05rem;
  line-height: 1.65;
  color: ${({ theme }) => theme.colors.inkSoft};
  max-width: 62ch;
`;

const Body = styled.section`
  padding: ${({ theme }) => theme.space[8]} 0 ${({ theme }) => theme.space[12]};
  background: ${({ theme }) => theme.colors.bgSoft};
`;

const Layout = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.75rem;
  align-items: start;
  ${media.lg} {
    grid-template-columns: 272px minmax(0, 1fr);
    gap: 2.5rem;
  }
`;

/* ───── Stepper ───── */

const Rail = styled.nav`
  display: none;
  ${media.lg} {
    display: block;
    position: sticky;
    top: 110px;
    background: #fff;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: ${({ theme }) => theme.radius.card};
    padding: 1.1rem;
    box-shadow: ${({ theme }) => theme.shadow.soft};
  }
`;

const RailItem = styled.button<{ $active: boolean; $done: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.7rem;
  width: 100%;
  text-align: left;
  padding: 0.6rem 0.7rem;
  border: none;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ $active, theme }) => ($active ? theme.colors.bgSoft : "transparent")};
  font-family: inherit;
  font-size: 0.88rem;
  font-weight: ${({ $active }) => ($active ? 700 : 500)};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.trustBlue : theme.colors.inkSoft};
  cursor: pointer;
  transition: background 0.2s ${({ theme }) => theme.ease.out};

  &:hover {
    background: ${({ theme }) => theme.colors.bgSoft};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: -2px;
  }
`;

const RailDot = styled.span<{ $active: boolean; $done: boolean }>`
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 0.72rem;
  font-weight: 700;
  background: ${({ $active, $done, theme }) =>
    $done ? theme.colors.foundationGreen : $active ? theme.colors.trustBlue : "#E8EDF5"};
  color: ${({ $active, $done, theme }) =>
    $done || $active ? "#fff" : theme.colors.inkMuted};
`;

/* mobile progress */

const Progress = styled.div`
  margin-bottom: 1.25rem;
  ${media.lg} {
    display: none;
  }
`;

const ProgressTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 0.5rem;

  strong {
    font-size: 0.95rem;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  span {
    font-size: 0.8rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const Track = styled.div`
  height: 6px;
  border-radius: 999px;
  background: #e8edf5;
  overflow: hidden;
`;

const Fill = styled(motion.div)`
  height: 100%;
  border-radius: 999px;
  background: ${({ theme }) => theme.gradients.sunrise};
`;

/* ───── Form card ───── */

const Card = styled.div`
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.card};
  padding: 1.5rem;
  box-shadow: ${({ theme }) => theme.shadow.soft};
  ${media.md} {
    padding: 2rem;
  }
`;

const StepTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: 1.55rem;
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.4rem 0 0.5rem;
`;

const StepIntro = styled.p`
  margin: 0 0 1.75rem;
  font-size: 0.93rem;
  line-height: 1.65;
  color: ${({ theme }) => theme.colors.inkMuted};
  max-width: 62ch;
`;

const Grid = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.1rem;
  ${media.md} {
    grid-template-columns: repeat(${({ $cols }) => $cols ?? 2}, minmax(0, 1fr));
  }
`;

const Full = styled.div`
  ${media.md} {
    grid-column: 1 / -1;
  }
`;

const Divide = styled.div`
  margin: 1.75rem 0;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
`;

const GroupLabel = styled.h3`
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.sunriseOrange};
  margin: 0 0 1rem;
`;

const Checks = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

/* ───── Upload slots ───── */

const UploadGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
  ${media.md} {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const UploadSlot = styled.label`
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding: 1rem;
  border-radius: ${({ theme }) => theme.radius.sm};
  border: 1.5px dashed ${({ theme }) => theme.colors.borderStrong};
  background: ${({ theme }) => theme.colors.bgSoft};
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;

  &:hover {
    border-color: ${({ theme }) => theme.colors.trustBlue};
    background: #fff;
  }
  input {
    display: none;
  }
  svg {
    flex-shrink: 0;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  div {
    min-width: 0;
  }
  strong {
    display: block;
    font-size: 0.88rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.ink};
  }
  span {
    display: block;
    font-size: 0.76rem;
    color: ${({ theme }) => theme.colors.inkMuted};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

/* ───── Review ───── */

const ReviewList = styled.dl`
  display: grid;
  gap: 0.9rem;
  margin: 0 0 1.75rem;

  > div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding-bottom: 0.9rem;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  }
  dt {
    font-size: 0.88rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  dd {
    margin: 0;
    font-size: 0.9rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.ink};
    text-align: right;
  }
`;

const Blocker = styled.div`
  display: flex;
  gap: 0.8rem;
  align-items: flex-start;
  padding: 1rem 1.15rem;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: #fffbeb;
  border: 1px solid #fde68a;
  margin-bottom: 1.5rem;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    color: #b45309;
  }
  p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

/* ───── Nav buttons ───── */

const Nav = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  justify-content: space-between;
  align-items: center;
  margin-top: 2rem;
  padding-top: 1.5rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
`;

const NavRight = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  margin-left: auto;
`;

/* ───── Start gate & status ───── */

const Centered = styled.div`
  max-width: 560px;
  margin: 0 auto;
`;

const Notice = styled.div<{ $tone: "info" | "warn" | "ok" | "error" }>`
  display: flex;
  gap: 0.8rem;
  align-items: flex-start;
  padding: 1rem 1.15rem;
  border-radius: ${({ theme }) => theme.radius.sm};
  margin-bottom: 1.5rem;
  background: ${({ $tone }) =>
    $tone === "ok"
      ? "#F0FDF4"
      : $tone === "error"
        ? "#FEF2F2"
        : $tone === "warn"
          ? "#FFFBEB"
          : "#EFF6FF"};
  border: 1px solid
    ${({ $tone }) =>
      $tone === "ok"
        ? "#BBF7D0"
        : $tone === "error"
          ? "#FECACA"
          : $tone === "warn"
            ? "#FDE68A"
            : "#BFDBFE"};

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    color: ${({ $tone }) =>
      $tone === "ok"
        ? "#15803D"
        : $tone === "error"
          ? "#B91C1C"
          : $tone === "warn"
            ? "#B45309"
            : "#103D7A"};
  }
  p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  strong {
    color: ${({ theme }) => theme.colors.ink};
  }
`;

const RefChip = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.45rem 0.9rem;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.82rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.trustBlue};
  margin-top: 1rem;

  span {
    font-weight: 400;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const BlockerList = styled.ul`
  margin: 0.5rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.85rem;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkSoft};
`;

const InfoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4M12 8h.01" />
  </svg>
);

/* ───── Steps ───── */

const STEPS = [
  { key: "org", label: "Organisation", section: "organisation" },
  { key: "rep", label: "Representative", section: "representative" },
  { key: "children", label: "Children & welfare", section: "children" },
  { key: "finance", label: "Finances", section: "finance" },
  { key: "facilities", label: "Facilities", section: "facilities" },
  { key: "plan", label: "Development plan", section: "plan" },
  { key: "agreement", label: "Agreement", section: "agreement" },
  { key: "docs", label: "Documents", section: null },
  { key: "review", label: "Review & submit", section: null },
] as const;

const DOCS = [
  { key: "registration", label: "Organisation registration", hint: "PDF or image, max 10 MB" },
  { key: "representative_id", label: "Representative ID", hint: "Passport or national ID" },
  { key: "facilities", label: "Photographs of facilities", hint: "Up to 10 images" },
  { key: "operations", label: "Photographs of operations", hint: "Up to 10 images" },
  { key: "financials", label: "Financial records", hint: "Optional, if available" },
  { key: "business_plan", label: "Business plan or proposal", hint: "Optional, if available" },
] as const;

type SectionName = keyof ApplicationSections;

/** Human labels for the blocker paths the API returns. */
const FIELD_LABELS: Record<string, string> = {
  organisation: "Organisation details",
  representative: "Authorised representative",
  children: "Children and welfare",
  finance: "Current finances",
  facilities: "Facilities and resources",
  plan: "Development plan",
  agreement: "Funding agreement",
};

function blockerSummary(fields: Record<string, string>): string[] {
  const sections = new Set<string>();
  for (const path of Object.keys(fields)) {
    const head = path.split(".")[0] ?? "";
    sections.add(FIELD_LABELS[head] ?? head);
  }
  return [...sections];
}

/**
 * Orphanage self-sustainability application portal.
 *
 * Drafts persist server-side against a bearer token issued when the
 * application is started. Submission is gated on Persona identity
 * verification, and that gate is enforced by the API — the disabled button
 * here is a courtesy, not the control.
 */
export default function ApplyPage() {
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);
  const [sections, setSections] = useState<ApplicationSections>({
    organisation: {},
    representative: {},
    children: {},
    finance: {},
    facilities: {},
    plan: {},
    agreement: {},
  });
  const [reference, setReference] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("draft");
  const [identityVerified, setIdentityVerified] = useState(false);
  const [blockers, setBlockers] = useState<Record<string, string>>({});
  const [verification, setVerification] = useState<VerificationView>({ state: "not_started" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [files, setFiles] = useState<Record<string, string>>({});

  // Start-gate fields.
  const [startForm, setStartForm] = useState({
    organisation_name: "",
    country: "",
    representative_name: "",
    representative_email: "",
  });

  const applyView = useCallback((v: ApplicationView) => {
    setSections({
      organisation: v.organisation,
      representative: v.representative,
      children: v.children,
      finance: v.finance,
      facilities: v.facilities,
      plan: v.plan,
      agreement: v.agreement,
    });
    setReference(v.reference);
    setStatus(v.status);
    setIdentityVerified(v.identity_verified);
    setBlockers(v.blockers.fields);
  }, []);

  // Resume an application already in progress on this device.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!getToken()) {
        setReady(true);
        return;
      }
      try {
        const [view, verif] = await Promise.all([loadApplication(), loadVerification()]);
        if (cancelled) return;
        applyView(view);
        setVerification(verif);
        setStarted(true);
      } catch {
        // A token that no longer resolves (reset environment, revoked record)
        // should not trap the applicant on a broken screen.
        clearCredentials();
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyView]);

  const current = STEPS[step];
  const pct = Math.round(((step + 1) / STEPS.length) * 100);
  const readOnly = status !== "draft" && status !== "additional_info_required";

  /* ── field binding ── */

  const setField = (section: SectionName, key: string, value: unknown) => {
    setSections((s) => ({ ...s, [section]: { ...s[section], [key]: value } }));
    setSaved(false);
  };

  const text = (section: SectionName, key: string) => ({
    value: (sections[section][key] as string | undefined) ?? "",
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
    ) => setField(section, key, e.target.value),
    disabled: readOnly,
  });

  const count = (section: SectionName, key: string) => ({
    value:
      sections[section][key] === null || sections[section][key] === undefined
        ? ""
        : String(sections[section][key]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setField(section, key, e.target.value === "" ? null : Number(e.target.value)),
    disabled: readOnly,
  });

  // Money is entered in whole dollars and stored in cents, so no float ever
  // reaches the API.
  const money = (section: SectionName, key: string) => ({
    value:
      typeof sections[section][key] === "number"
        ? String((sections[section][key] as number) / 100)
        : "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setField(
        section,
        key,
        e.target.value === "" ? null : Math.round(Number(e.target.value) * 100)
      ),
    disabled: readOnly,
  });

  const check = (key: string) => ({
    checked: sections.agreement[key] === true,
    onChange: (v: boolean) => setField("agreement", key, v),
  });

  /* ── actions ── */

  async function handleStart() {
    setBusy(true);
    setError(null);
    try {
      await startApplicationApi(startForm);
      const [view, verif] = await Promise.all([loadApplication(), loadVerification()]);
      applyView(view);
      setVerification(verif);
      setStarted(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "could not start the application");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    setBusy(true);
    setError(null);
    try {
      const view = await saveSections(sections);
      applyView(view);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "could not save your draft");
    } finally {
      setBusy(false);
    }
  }

  async function handleContinue() {
    // Each step saves on the way forward, so a closed tab never loses a section.
    if (!readOnly) {
      try {
        const view = await saveSections(sections);
        applyView(view);
      } catch {
        // Saving is best-effort here; the explicit Save draft button reports.
      }
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  async function handleSubmit() {
    setBusy(true);
    setError(null);
    try {
      await saveSections(sections);
      const view = await submitApplication();
      applyView(view);
    } catch (e) {
      setError(e instanceof Error ? e.message : "could not submit your application");
      try {
        applyView(await loadApplication());
      } catch {
        /* keep the message already shown */
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    setBusy(true);
    setError(null);
    try {
      const v = await startVerification();
      setVerification(v);
      if (v.session_url) window.location.href = v.session_url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "could not start identity verification");
    } finally {
      setBusy(false);
    }
  }

  const pickFile = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const name = e.target.files?.[0]?.name;
    if (name) setFiles((f) => ({ ...f, [k]: name }));
  };

  /* ── render ── */

  if (!ready) {
    return (
      <>
        <Navbar />
        <Hero>
          <Container>
            <SectionLabel>Self-sustainability programme</SectionLabel>
            <HeroTitle>Apply for development support</HeroTitle>
          </Container>
        </Hero>
        <Body>
          <Container>
            <Centered>
              <Card>
                <StepIntro>Loading your application…</StepIntro>
              </Card>
            </Centered>
          </Container>
        </Body>
        <Footer />
      </>
    );
  }

  if (!started) {
    return (
      <>
        <Navbar />
        <main>
          <Hero>
            <Container>
              <SectionLabel>Self-sustainability programme</SectionLabel>
              <HeroTitle>Apply for development support</HeroTitle>
              <HeroSub>
                This application is for registered orphanages and children&rsquo;s homes
                seeking funding to build a sustainable source of income. Start here, then
                complete the sections in any order — your progress is saved as you go.
              </HeroSub>
            </Container>
          </Hero>
          <Body>
            <Container>
              <Centered>
                <Card>
                  <SectionLabel>Getting started</SectionLabel>
                  <StepTitle>Tell us who is applying</StepTitle>
                  <StepIntro>
                    Four details to open your application. You will receive a reference
                    number to track it.
                  </StepIntro>

                  {error && (
                    <Notice $tone="error">
                      <InfoIcon />
                      <p>{error}</p>
                    </Notice>
                  )}

                  <Grid $cols={1}>
                    <Field label="Registered organisation name" required>
                      {(p) => (
                        <Input
                          {...p}
                          value={startForm.organisation_name}
                          onChange={(e) =>
                            setStartForm((f) => ({ ...f, organisation_name: e.target.value }))
                          }
                          placeholder="As shown on registration documents"
                        />
                      )}
                    </Field>
                    <Field label="Country" required>
                      {(p) => (
                        <Input
                          {...p}
                          value={startForm.country}
                          onChange={(e) =>
                            setStartForm((f) => ({ ...f, country: e.target.value }))
                          }
                          placeholder="e.g. Uganda"
                        />
                      )}
                    </Field>
                    <Field label="Your full name" required>
                      {(p) => (
                        <Input
                          {...p}
                          value={startForm.representative_name}
                          onChange={(e) =>
                            setStartForm((f) => ({ ...f, representative_name: e.target.value }))
                          }
                          placeholder="The authorised representative"
                        />
                      )}
                    </Field>
                    <Field label="Your email address" required>
                      {(p) => (
                        <Input
                          {...p}
                          type="email"
                          value={startForm.representative_email}
                          onChange={(e) =>
                            setStartForm((f) => ({ ...f, representative_email: e.target.value }))
                          }
                        />
                      )}
                    </Field>
                  </Grid>

                  <Nav>
                    <NavRight>
                      <Button
                        variant="primary"
                        onClick={handleStart}
                        loading={busy}
                        disabled={
                          !startForm.organisation_name ||
                          !startForm.country ||
                          !startForm.representative_name ||
                          !startForm.representative_email
                        }
                      >
                        Start application
                      </Button>
                    </NavRight>
                  </Nav>
                </Card>
              </Centered>
            </Container>
          </Body>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main>
        <Hero>
          <Container>
            <SectionLabel>Self-sustainability programme</SectionLabel>
            <HeroTitle>Apply for development support</HeroTitle>
            <HeroSub>
              Complete the sections below. Your progress is saved to your application, so
              you can close this page and come back to it.
            </HeroSub>
            {reference && (
              <RefChip>
                {reference} <span>· keep this reference</span>
              </RefChip>
            )}
          </Container>
        </Hero>

        <Body>
          <Container>
            <Layout>
              <Rail aria-label="Application sections">
                {STEPS.map((s, i) => (
                  <RailItem
                    key={s.key}
                    $active={i === step}
                    $done={i < step}
                    onClick={() => setStep(i)}
                    aria-current={i === step ? "step" : undefined}
                  >
                    <RailDot $active={i === step} $done={i < step}>
                      {i < step ? (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      ) : (
                        i + 1
                      )}
                    </RailDot>
                    {s.label}
                  </RailItem>
                ))}
              </Rail>

              <div>
                <Progress>
                  <ProgressTop>
                    <strong>{current.label}</strong>
                    <span>
                      Step {step + 1} of {STEPS.length}
                    </span>
                  </ProgressTop>
                  <Track>
                    <Fill animate={{ width: `${pct}%` }} transition={{ duration: 0.35 }} />
                  </Track>
                </Progress>

                <Card>
                  {readOnly && (
                    <Notice $tone="info">
                      <InfoIcon />
                      <p>
                        This application has been submitted and is{" "}
                        <strong>{status.replace(/_/g, " ")}</strong>. It can no longer be
                        edited. We will email you if we need anything further.
                      </p>
                    </Notice>
                  )}
                  {error && (
                    <Notice $tone="error">
                      <InfoIcon />
                      <p>{error}</p>
                    </Notice>
                  )}
                  {saved && !error && (
                    <Notice $tone="ok">
                      <InfoIcon />
                      <p>Draft saved.</p>
                    </Notice>
                  )}

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={current.key}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22 }}
                    >
                      {/* 1 — Organisation */}
                      {current.key === "org" && (
                        <>
                          <SectionLabel>Section 1</SectionLabel>
                          <StepTitle>Organisation information</StepTitle>
                          <StepIntro>
                            Tell us about the organisation applying. Use the name exactly as
                            it appears on your registration documents.
                          </StepIntro>
                          <Grid>
                            <Full>
                              <Field label="Registered organisation name" required>
                                {(p) => <Input {...p} {...text("organisation", "name")} placeholder="As shown on registration documents" />}
                              </Field>
                            </Full>
                            <Field label="Country" required>
                              {(p) => <Input {...p} {...text("organisation", "country")} placeholder="e.g. Uganda" />}
                            </Field>
                            <Field label="Region or district" required>
                              {(p) => <Input {...p} {...text("organisation", "region")} placeholder="e.g. Wakiso" />}
                            </Field>
                            <Full>
                              <Field label="Full physical address" required>
                                {(p) => <Textarea {...p} {...text("organisation", "address")} placeholder="Street, village, district, postal code" />}
                              </Field>
                            </Full>
                            <Field label="Registration number" required>
                              {(p) => <Input {...p} {...text("organisation", "registration_number")} placeholder="Government registration reference" />}
                            </Field>
                            <Field label="Year established">
                              {(p) => <Input {...p} type="number" {...count("organisation", "established_year")} placeholder="e.g. 2016" />}
                            </Field>
                            <Field label="Official email" required>
                              {(p) => <Input {...p} type="email" {...text("organisation", "email")} placeholder="contact@organisation.org" />}
                            </Field>
                            <Field label="Official telephone" required>
                              {(p) => <Input {...p} type="tel" {...text("organisation", "phone")} placeholder="+256 ..." />}
                            </Field>
                            <Field label="Website">
                              {(p) => <Input {...p} type="url" {...text("organisation", "website")} placeholder="https://" />}
                            </Field>
                            <Field label="Social media">
                              {(p) => <Input {...p} {...text("organisation", "social")} placeholder="Facebook, Instagram or X handle" />}
                            </Field>
                          </Grid>
                        </>
                      )}

                      {/* 2 — Representative */}
                      {current.key === "rep" && (
                        <>
                          <SectionLabel>Section 2</SectionLabel>
                          <StepTitle>Authorised representative</StepTitle>
                          <StepIntro>
                            This must be a person legally authorised to act for the
                            organisation. They will verify their identity and sign any
                            development agreement.
                          </StepIntro>
                          <Grid>
                            <Field label="Full legal name" required>
                              {(p) => <Input {...p} {...text("representative", "full_name")} placeholder="As shown on their ID" />}
                            </Field>
                            <Field label="Position or role" required>
                              {(p) => <Input {...p} {...text("representative", "role")} placeholder="e.g. Director" />}
                            </Field>
                            <Field label="Email address" required>
                              {(p) => <Input {...p} type="email" {...text("representative", "email")} />}
                            </Field>
                            <Field label="Telephone" required>
                              {(p) => <Input {...p} type="tel" {...text("representative", "phone")} />}
                            </Field>
                            <Field label="Identification type" required>
                              {(p) => (
                                <Select {...p} {...text("representative", "id_document_type")}>
                                  <option value="">Select a document type</option>
                                  <option>Passport</option>
                                  <option>National ID</option>
                                  <option>Driving licence</option>
                                </Select>
                              )}
                            </Field>
                            <Field label="Identification number" required>
                              {(p) => <Input {...p} {...text("representative", "id_document_number")} placeholder="Only the last four digits are stored" />}
                            </Field>
                          </Grid>

                          <Divide />
                          <GroupLabel>Identity verification</GroupLabel>
                          <PersonaVerification
                            state={identityVerified ? "verified" : verification.state}
                            inquiryId={verification.inquiry_id}
                            checkedAt={
                              verification.checked_at
                                ? new Date(verification.checked_at).toLocaleString()
                                : undefined
                            }
                            onStart={handleVerify}
                            busy={busy}
                          />
                        </>
                      )}

                      {/* 3 — Children & welfare */}
                      {current.key === "children" && (
                        <>
                          <SectionLabel>Section 3</SectionLabel>
                          <StepTitle>Children and welfare</StepTitle>
                          <StepIntro>
                            Describe the children in your care at an aggregate level only.
                            Never include any individual child&rsquo;s name, photograph or
                            personal details in this application.
                          </StepIntro>
                          <Grid>
                            <Field label="Number of children currently supported" required>
                              {(p) => <Input {...p} type="number" {...count("children", "children_supported")} />}
                            </Field>
                            <Field label="Age groups" required>
                              {(p) => <Input {...p} {...text("children", "age_groups")} placeholder="e.g. 3–17 years" />}
                            </Field>
                            <Full>
                              <Field label="Current living arrangements" required>
                                {(p) => <Textarea {...p} {...text("children", "living_arrangements")} placeholder="Accommodation, sleeping arrangements, capacity" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Education arrangements" required>
                                {(p) => <Textarea {...p} {...text("children", "education")} placeholder="Schools attended, fees, who covers them" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Healthcare arrangements" required>
                                {(p) => <Textarea {...p} {...text("children", "healthcare")} placeholder="Clinics used, routine care, insurance if any" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Food and nutrition" required>
                                {(p) => <Textarea {...p} {...text("children", "food_and_nutrition")} placeholder="Meals per day, food sources, shortfalls" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="General welfare challenges" required>
                                {(p) => <Textarea {...p} {...text("children", "welfare_challenges")} placeholder="The pressures affecting the children most right now" />}
                              </Field>
                            </Full>
                          </Grid>
                        </>
                      )}

                      {/* 4 — Finances */}
                      {current.key === "finance" && (
                        <>
                          <SectionLabel>Section 4</SectionLabel>
                          <StepTitle>Current financial circumstances</StepTitle>
                          <StepIntro>
                            An honest picture helps us size the right support. Approximate
                            figures are fine where you do not keep formal records.
                          </StepIntro>
                          <Grid>
                            <Full>
                              <Field label="Existing funding sources" required>
                                {(p) => <Textarea {...p} {...text("finance", "funding_sources")} placeholder="Donors, churches, local support, grants" />}
                              </Field>
                            </Full>
                            <Field label="Average monthly operating expenses (USD)" required>
                              {(p) => <Input {...p} type="number" {...money("finance", "monthly_expenses_cents")} placeholder="e.g. 1800" />}
                            </Field>
                            <Field label="Average monthly income (USD)" required>
                              {(p) => <Input {...p} type="number" {...money("finance", "monthly_income_cents")} placeholder="e.g. 1200" />}
                            </Field>
                            <Full>
                              <Field label="Current revenue-generating activities">
                                {(p) => <Textarea {...p} {...text("finance", "revenue_activities")} placeholder="Any farming, trading or services you already run" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Outstanding financial obligations">
                                {(p) => <Textarea {...p} {...text("finance", "obligations")} placeholder="Loans, arrears, unpaid fees — if any" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Major operational challenges" required>
                                {(p) => <Textarea {...p} {...text("finance", "challenges")} />}
                              </Field>
                            </Full>
                          </Grid>
                        </>
                      )}

                      {/* 5 — Facilities */}
                      {current.key === "facilities" && (
                        <>
                          <SectionLabel>Section 5</SectionLabel>
                          <StepTitle>Facilities and resources</StepTitle>
                          <StepIntro>
                            What you already hold often decides which sustainability project
                            is realistic — land and existing buildings matter most.
                          </StepIntro>
                          <Grid>
                            <Full>
                              <Field label="Land and property" required>
                                {(p) => <Textarea {...p} {...text("facilities", "land")} placeholder="Size, ownership or lease status, current use" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Buildings and accommodation" required>
                                {(p) => <Textarea {...p} {...text("facilities", "buildings")} placeholder="Dormitories, classrooms, kitchen, stores" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Agricultural resources">
                                {(p) => <Textarea {...p} {...text("facilities", "agricultural_resources")} placeholder="Arable land, water access, livestock, tools" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Equipment and infrastructure">
                                {(p) => <Textarea {...p} {...text("facilities", "equipment")} placeholder="Power, water, vehicles, machinery" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Existing business operations">
                                {(p) => <Textarea {...p} {...text("facilities", "existing_business")} />}
                              </Field>
                            </Full>
                          </Grid>
                        </>
                      )}

                      {/* 6 — Development plan */}
                      {current.key === "plan" && (
                        <>
                          <SectionLabel>Section 6</SectionLabel>
                          <StepTitle>Proposed sustainability plan</StepTitle>
                          <StepIntro>
                            This is the heart of the application. Describe the business or
                            agricultural project you want to build, and be realistic about
                            what it will cost and earn.
                          </StepIntro>
                          <Grid>
                            <Full>
                              <Field label="Project title" required>
                                {(p) => <Input {...p} {...text("plan", "title")} placeholder="e.g. Layer poultry unit for 500 birds" />}
                              </Field>
                            </Full>
                            <Field label="Project category" required>
                              {(p) => (
                                <Select {...p} {...text("plan", "category")}>
                                  <option value="">Select a category</option>
                                  <option>Agriculture</option>
                                  <option>Poultry &amp; livestock</option>
                                  <option>Small business</option>
                                  <option>Food production</option>
                                  <option>Crafts &amp; manufacturing</option>
                                  <option>Other</option>
                                </Select>
                              )}
                            </Field>
                            <Field label="Implementation timeline" required>
                              {(p) => <Input {...p} {...text("plan", "timeline")} placeholder="e.g. 6 months to first income" />}
                            </Field>
                            <Full>
                              <Field label="Describe the opportunity" required>
                                {(p) => <Textarea {...p} {...text("plan", "opportunity")} placeholder="Why this project, in this place, now. Who buys what you produce?" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Required equipment and resources" required>
                                {(p) => <Textarea {...p} {...text("plan", "required_resources")} />}
                              </Field>
                            </Full>
                            <Field label="Estimated startup funding (USD)" required>
                              {(p) => <Input {...p} type="number" {...money("plan", "startup_cents")} />}
                            </Field>
                            <Field label="Monthly operating expenses (USD)" required>
                              {(p) => <Input {...p} type="number" {...money("plan", "operating_cents")} />}
                            </Field>
                            <Field label="Projected monthly revenue (USD)" required>
                              {(p) => <Input {...p} type="number" {...money("plan", "projected_revenue_cents")} />}
                            </Field>
                            <Field label="Expected jobs created">
                              {(p) => <Input {...p} type="number" {...count("plan", "jobs_created")} />}
                            </Field>
                            <Full>
                              <Field label="Expected impact on the children's welfare" required>
                                {(p) => <Textarea {...p} {...text("plan", "child_impact")} placeholder="What changes for them once this income exists?" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Long-term sustainability strategy" required>
                                {(p) => <Textarea {...p} {...text("plan", "long_term_strategy")} placeholder="How the project keeps running and growing after year one" />}
                              </Field>
                            </Full>
                          </Grid>
                        </>
                      )}

                      {/* 7 — Agreement */}
                      {current.key === "agreement" && (
                        <>
                          <SectionLabel>Section 7</SectionLabel>
                          <StepTitle>Funding and development agreement</StepTitle>
                          <StepIntro>
                            Support from the programme is development funding, not a
                            donation. These are proposals — final terms are agreed in
                            writing with you before any funds move.
                          </StepIntro>
                          <Grid>
                            <Field label="Requested funding amount (USD)" required>
                              {(p) => <Input {...p} type="number" {...money("agreement", "requested_cents")} />}
                            </Field>
                            <Field label="Proposed repayment period">
                              {(p) => <Input {...p} {...text("agreement", "repayment_period")} placeholder="e.g. 24 months from first income" />}
                            </Field>
                            <Full>
                              <Field label="How the funding would be used" required>
                                {(p) => <Textarea {...p} {...text("agreement", "use_of_funds")} placeholder="Break the amount down by item where you can" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Proposed development milestones" required>
                                {(p) => <Textarea {...p} {...text("agreement", "milestones")} placeholder="What will be in place by when" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Proposed repayment arrangement">
                                {(p) => <Textarea {...p} {...text("agreement", "repayment_plan")} placeholder="What you believe the project could repay, and from when" />}
                              </Field>
                            </Full>
                          </Grid>

                          <Divide />
                          <GroupLabel>Commitments</GroupLabel>
                          <Checks>
                            <Checkbox {...check("commits_to_reports")} disabled={readOnly}>
                              We commit to submitting regular financial and progress reports
                              for the funded project.
                            </Checkbox>
                            <Checkbox {...check("commits_to_programme")} disabled={readOnly}>
                              We commit to participating in the self-sustainability
                              development programme and its review process.
                            </Checkbox>
                            <Checkbox {...check("commits_to_pay_it_forward")} disabled={readOnly}>
                              We agree to contribute towards developing another orphanage
                              once our project is sustainable, we hold the agreed minimum
                              reserve, and the children&rsquo;s needs are fully met.
                            </Checkbox>
                            <Checkbox {...check("consents_to_public_listing")} disabled={readOnly}>
                              <strong>Optional.</strong> We consent to appearing in the
                              public applicant lineup while we wait for funding. We
                              understand identity documents, financial records and
                              children&rsquo;s details are never published.
                            </Checkbox>
                          </Checks>
                        </>
                      )}

                      {/* 8 — Documents */}
                      {current.key === "docs" && (
                        <>
                          <SectionLabel>Section 8</SectionLabel>
                          <StepTitle>Supporting documentation</StepTitle>
                          <StepIntro>
                            Upload what you have. Missing optional documents will not stop
                            your application, but registration and representative ID are
                            required for verification.
                          </StepIntro>
                          <Notice $tone="warn">
                            <InfoIcon />
                            <p>
                              Secure document upload is still being connected. Choosing a
                              file here records which documents you have ready — we will
                              email you a secure link to send them once your application is
                              submitted.
                            </p>
                          </Notice>
                          <UploadGrid>
                            {DOCS.map((d) => (
                              <UploadSlot key={d.key}>
                                <input type="file" onChange={pickFile(d.key)} disabled={readOnly} />
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                                </svg>
                                <div>
                                  <strong>{d.label}</strong>
                                  <span>{files[d.key] ?? d.hint}</span>
                                </div>
                              </UploadSlot>
                            ))}
                          </UploadGrid>
                        </>
                      )}

                      {/* 9 — Review */}
                      {current.key === "review" && (
                        <>
                          <SectionLabel>Final step</SectionLabel>
                          <StepTitle>Review and submit</StepTitle>
                          <StepIntro>
                            Check the summary below. Once submitted, your application enters
                            the review queue and you can track it with your reference
                            number.
                          </StepIntro>

                          {!readOnly && !identityVerified && (
                            <Notice $tone="warn">
                              <InfoIcon />
                              <p>
                                Identity verification is still outstanding, so this
                                application cannot be submitted yet. Complete the Persona
                                check in the Representative section.
                              </p>
                            </Notice>
                          )}

                          {!readOnly && Object.keys(blockers).length > 0 && (
                            <Notice $tone="warn">
                              <InfoIcon />
                              <div>
                                <p>
                                  <strong>Some required information is still missing.</strong>
                                </p>
                                <BlockerList>
                                  {blockerSummary(blockers).map((s) => (
                                    <li key={s}>{s}</li>
                                  ))}
                                </BlockerList>
                              </div>
                            </Notice>
                          )}

                          <ReviewList>
                            <div>
                              <dt>Reference</dt>
                              <dd>{reference ?? "—"}</dd>
                            </div>
                            <div>
                              <dt>Organisation</dt>
                              <dd>{(sections.organisation.name as string) || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Country</dt>
                              <dd>{(sections.organisation.country as string) || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Representative</dt>
                              <dd>{(sections.representative.full_name as string) || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Identity verification</dt>
                              <dd>{identityVerified ? "Verified" : "Outstanding"}</dd>
                            </div>
                            <div>
                              <dt>Children supported</dt>
                              <dd>
                                {sections.children.children_supported != null
                                  ? String(sections.children.children_supported)
                                  : "Not provided"}
                              </dd>
                            </div>
                            <div>
                              <dt>Proposed project</dt>
                              <dd>{(sections.plan.title as string) || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Funding requested</dt>
                              <dd>
                                {typeof sections.agreement.requested_cents === "number"
                                  ? `$${((sections.agreement.requested_cents as number) / 100).toLocaleString()}`
                                  : "Not provided"}
                              </dd>
                            </div>
                            <div>
                              <dt>Public listing consent</dt>
                              <dd>
                                {sections.agreement.consents_to_public_listing ? "Given" : "Not given"}
                              </dd>
                            </div>
                          </ReviewList>
                        </>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  <Nav>
                    {step > 0 && (
                      <Button variant="secondary" onClick={() => setStep((s) => s - 1)}>
                        Back
                      </Button>
                    )}
                    <NavRight>
                      {!readOnly && (
                        <Button variant="ghost" onClick={handleSave} loading={busy}>
                          Save draft
                        </Button>
                      )}
                      {step < STEPS.length - 1 ? (
                        <Button variant="primary" onClick={handleContinue}>
                          Continue
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          onClick={handleSubmit}
                          loading={busy}
                          disabled={readOnly || !identityVerified}
                        >
                          {readOnly ? "Submitted" : "Submit application"}
                        </Button>
                      )}
                    </NavRight>
                  </Nav>
                </Card>
              </div>
            </Layout>
          </Container>
        </Body>
      </main>
      <Footer />
    </>
  );
}
