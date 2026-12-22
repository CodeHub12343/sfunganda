"use client";

import { useState } from "react";
import styled from "styled-components";
import { motion, AnimatePresence } from "framer-motion";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea, Select, Checkbox } from "@/components/ui/Field";
import { PersonaVerification } from "@/components/program/PersonaVerification";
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

/* ───── Steps ───── */

const STEPS = [
  { key: "org", label: "Organisation" },
  { key: "rep", label: "Representative" },
  { key: "children", label: "Children & welfare" },
  { key: "finance", label: "Finances" },
  { key: "facilities", label: "Facilities" },
  { key: "plan", label: "Development plan" },
  { key: "agreement", label: "Agreement" },
  { key: "docs", label: "Documents" },
  { key: "review", label: "Review & submit" },
] as const;

const DOCS = [
  { key: "registration", label: "Organisation registration", hint: "PDF or image, max 10 MB" },
  { key: "repId", label: "Representative ID", hint: "Passport or national ID" },
  { key: "facilities", label: "Photographs of facilities", hint: "Up to 10 images" },
  { key: "operations", label: "Photographs of operations", hint: "Up to 10 images" },
  { key: "financials", label: "Financial records", hint: "Optional, if available" },
  { key: "plan", label: "Business plan or proposal", hint: "Optional, if available" },
] as const;

type Form = Record<string, string>;

/**
 * Orphanage self-sustainability application portal.
 *
 * Identity verification is a hard gate: an application cannot be submitted for
 * review until Persona has returned a successful result, so the submit control
 * stays disabled while verification is outstanding.
 */
export default function ApplyPage() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>({});
  const [agreements, setAgreements] = useState<Record<string, boolean>>({});
  const [files, setFiles] = useState<Record<string, string>>({});

  // Persona is not configured in this environment yet; the gate reports that
  // honestly rather than showing a verification flow that cannot run.
  const personaState = "unconfigured" as const;
  const identityVerified = false;

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const agree = (k: string) => (v: boolean) => setAgreements((a) => ({ ...a, [k]: v }));

  const pickFile = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const name = e.target.files?.[0]?.name;
    if (name) setFiles((f) => ({ ...f, [k]: name }));
  };

  const current = STEPS[step];
  const pct = Math.round(((step + 1) / STEPS.length) * 100);
  const allAgreed = ["reports", "programme", "payItForward"].every((k) => agreements[k]);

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
              seeking funding to build a sustainable source of income. You can save your
              progress at any point and come back to it. Nothing is reviewed until you
              submit.
            </HeroSub>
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
                                {(p) => <Input {...p} value={form.orgName ?? ""} onChange={set("orgName")} placeholder="As shown on registration documents" />}
                              </Field>
                            </Full>
                            <Field label="Country" required>
                              {(p) => <Input {...p} value={form.country ?? ""} onChange={set("country")} placeholder="e.g. Uganda" />}
                            </Field>
                            <Field label="Region or district" required>
                              {(p) => <Input {...p} value={form.region ?? ""} onChange={set("region")} placeholder="e.g. Wakiso" />}
                            </Field>
                            <Full>
                              <Field label="Full physical address" required>
                                {(p) => <Textarea {...p} value={form.address ?? ""} onChange={set("address")} placeholder="Street, village, district, postal code" />}
                              </Field>
                            </Full>
                            <Field label="Registration number" required>
                              {(p) => <Input {...p} value={form.regNumber ?? ""} onChange={set("regNumber")} placeholder="Government registration reference" />}
                            </Field>
                            <Field label="Year established">
                              {(p) => <Input {...p} type="number" value={form.established ?? ""} onChange={set("established")} placeholder="e.g. 2016" />}
                            </Field>
                            <Field label="Official email" required>
                              {(p) => <Input {...p} type="email" value={form.orgEmail ?? ""} onChange={set("orgEmail")} placeholder="contact@organisation.org" />}
                            </Field>
                            <Field label="Official telephone" required>
                              {(p) => <Input {...p} type="tel" value={form.orgPhone ?? ""} onChange={set("orgPhone")} placeholder="+256 ..." />}
                            </Field>
                            <Field label="Website">
                              {(p) => <Input {...p} type="url" value={form.website ?? ""} onChange={set("website")} placeholder="https://" />}
                            </Field>
                            <Field label="Social media">
                              {(p) => <Input {...p} value={form.social ?? ""} onChange={set("social")} placeholder="Facebook, Instagram or X handle" />}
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
                              {(p) => <Input {...p} value={form.repName ?? ""} onChange={set("repName")} placeholder="As shown on their ID" />}
                            </Field>
                            <Field label="Position or role" required>
                              {(p) => <Input {...p} value={form.repRole ?? ""} onChange={set("repRole")} placeholder="e.g. Director" />}
                            </Field>
                            <Field label="Email address" required>
                              {(p) => <Input {...p} type="email" value={form.repEmail ?? ""} onChange={set("repEmail")} />}
                            </Field>
                            <Field label="Telephone" required>
                              {(p) => <Input {...p} type="tel" value={form.repPhone ?? ""} onChange={set("repPhone")} />}
                            </Field>
                            <Field label="Identification type" required>
                              {(p) => (
                                <Select {...p} value={form.repIdType ?? ""} onChange={set("repIdType")}>
                                  <option value="">Select a document type</option>
                                  <option>Passport</option>
                                  <option>National ID</option>
                                  <option>Driving licence</option>
                                </Select>
                              )}
                            </Field>
                            <Field label="Identification number" required>
                              {(p) => <Input {...p} value={form.repIdNumber ?? ""} onChange={set("repIdNumber")} />}
                            </Field>
                          </Grid>

                          <Divide />
                          <GroupLabel>Identity verification</GroupLabel>
                          <PersonaVerification state={personaState} />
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
                              {(p) => <Input {...p} type="number" value={form.childCount ?? ""} onChange={set("childCount")} />}
                            </Field>
                            <Field label="Age groups" required>
                              {(p) => <Input {...p} value={form.ageGroups ?? ""} onChange={set("ageGroups")} placeholder="e.g. 3–17 years" />}
                            </Field>
                            <Full>
                              <Field label="Current living arrangements" required>
                                {(p) => <Textarea {...p} value={form.living ?? ""} onChange={set("living")} placeholder="Accommodation, sleeping arrangements, capacity" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Education arrangements" required>
                                {(p) => <Textarea {...p} value={form.education ?? ""} onChange={set("education")} placeholder="Schools attended, fees, who covers them" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Healthcare arrangements" required>
                                {(p) => <Textarea {...p} value={form.healthcare ?? ""} onChange={set("healthcare")} placeholder="Clinics used, routine care, insurance if any" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Food and nutrition" required>
                                {(p) => <Textarea {...p} value={form.food ?? ""} onChange={set("food")} placeholder="Meals per day, food sources, shortfalls" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="General welfare challenges" required>
                                {(p) => <Textarea {...p} value={form.welfare ?? ""} onChange={set("welfare")} placeholder="The pressures affecting the children most right now" />}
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
                                {(p) => <Textarea {...p} value={form.fundingSources ?? ""} onChange={set("fundingSources")} placeholder="Donors, churches, local support, grants" />}
                              </Field>
                            </Full>
                            <Field label="Average monthly operating expenses (USD)" required>
                              {(p) => <Input {...p} type="number" value={form.monthlyExpenses ?? ""} onChange={set("monthlyExpenses")} placeholder="e.g. 1800" />}
                            </Field>
                            <Field label="Average monthly income (USD)" required>
                              {(p) => <Input {...p} type="number" value={form.monthlyIncome ?? ""} onChange={set("monthlyIncome")} placeholder="e.g. 1200" />}
                            </Field>
                            <Full>
                              <Field label="Current revenue-generating activities">
                                {(p) => <Textarea {...p} value={form.revenueActivities ?? ""} onChange={set("revenueActivities")} placeholder="Any farming, trading or services you already run" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Outstanding financial obligations">
                                {(p) => <Textarea {...p} value={form.obligations ?? ""} onChange={set("obligations")} placeholder="Loans, arrears, unpaid fees — if any" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Major operational challenges" required>
                                {(p) => <Textarea {...p} value={form.challenges ?? ""} onChange={set("challenges")} />}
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
                                {(p) => <Textarea {...p} value={form.land ?? ""} onChange={set("land")} placeholder="Size, ownership or lease status, current use" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Buildings and accommodation" required>
                                {(p) => <Textarea {...p} value={form.buildings ?? ""} onChange={set("buildings")} placeholder="Dormitories, classrooms, kitchen, stores" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Agricultural resources">
                                {(p) => <Textarea {...p} value={form.agri ?? ""} onChange={set("agri")} placeholder="Arable land, water access, livestock, tools" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Equipment and infrastructure">
                                {(p) => <Textarea {...p} value={form.equipment ?? ""} onChange={set("equipment")} placeholder="Power, water, vehicles, machinery" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Existing business operations">
                                {(p) => <Textarea {...p} value={form.existingBusiness ?? ""} onChange={set("existingBusiness")} />}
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
                                {(p) => <Input {...p} value={form.projectTitle ?? ""} onChange={set("projectTitle")} placeholder="e.g. Layer poultry unit for 500 birds" />}
                              </Field>
                            </Full>
                            <Field label="Project category" required>
                              {(p) => (
                                <Select {...p} value={form.projectCategory ?? ""} onChange={set("projectCategory")}>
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
                              {(p) => <Input {...p} value={form.timeline ?? ""} onChange={set("timeline")} placeholder="e.g. 6 months to first income" />}
                            </Field>
                            <Full>
                              <Field label="Describe the opportunity" required>
                                {(p) => <Textarea {...p} value={form.opportunity ?? ""} onChange={set("opportunity")} placeholder="Why this project, in this place, now. Who buys what you produce?" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Required equipment and resources" required>
                                {(p) => <Textarea {...p} value={form.required ?? ""} onChange={set("required")} />}
                              </Field>
                            </Full>
                            <Field label="Estimated startup funding (USD)" required>
                              {(p) => <Input {...p} type="number" value={form.startup ?? ""} onChange={set("startup")} />}
                            </Field>
                            <Field label="Monthly operating expenses (USD)" required>
                              {(p) => <Input {...p} type="number" value={form.projectOpex ?? ""} onChange={set("projectOpex")} />}
                            </Field>
                            <Field label="Projected monthly revenue (USD)" required>
                              {(p) => <Input {...p} type="number" value={form.projectedRevenue ?? ""} onChange={set("projectedRevenue")} />}
                            </Field>
                            <Field label="Expected jobs created">
                              {(p) => <Input {...p} type="number" value={form.jobs ?? ""} onChange={set("jobs")} />}
                            </Field>
                            <Full>
                              <Field label="Expected impact on the children's welfare" required>
                                {(p) => <Textarea {...p} value={form.childImpact ?? ""} onChange={set("childImpact")} placeholder="What changes for them once this income exists?" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Long-term sustainability strategy" required>
                                {(p) => <Textarea {...p} value={form.longTerm ?? ""} onChange={set("longTerm")} placeholder="How the project keeps running and growing after year one" />}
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
                              {(p) => <Input {...p} type="number" value={form.requested ?? ""} onChange={set("requested")} />}
                            </Field>
                            <Field label="Proposed repayment period">
                              {(p) => <Input {...p} value={form.repaymentPeriod ?? ""} onChange={set("repaymentPeriod")} placeholder="e.g. 24 months from first income" />}
                            </Field>
                            <Full>
                              <Field label="How the funding would be used" required>
                                {(p) => <Textarea {...p} value={form.useOfFunds ?? ""} onChange={set("useOfFunds")} placeholder="Break the amount down by item where you can" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Proposed development milestones" required>
                                {(p) => <Textarea {...p} value={form.milestones ?? ""} onChange={set("milestones")} placeholder="What will be in place by when" />}
                              </Field>
                            </Full>
                            <Full>
                              <Field label="Proposed repayment arrangement">
                                {(p) => <Textarea {...p} value={form.repaymentPlan ?? ""} onChange={set("repaymentPlan")} placeholder="What you believe the project could repay, and from when" />}
                              </Field>
                            </Full>
                          </Grid>

                          <Divide />
                          <GroupLabel>Commitments</GroupLabel>
                          <Checks>
                            <Checkbox checked={!!agreements.reports} onChange={agree("reports")}>
                              We commit to submitting regular financial and progress reports
                              for the funded project.
                            </Checkbox>
                            <Checkbox checked={!!agreements.programme} onChange={agree("programme")}>
                              We commit to participating in the self-sustainability
                              development programme and its review process.
                            </Checkbox>
                            <Checkbox checked={!!agreements.payItForward} onChange={agree("payItForward")}>
                              We agree to contribute towards developing another orphanage
                              once our project is sustainable, we hold the agreed minimum
                              reserve, and the children&rsquo;s needs are fully met.
                            </Checkbox>
                            <Checkbox checked={!!agreements.publicListing} onChange={agree("publicListing")}>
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
                          <UploadGrid>
                            {DOCS.map((d) => (
                              <UploadSlot key={d.key}>
                                <input type="file" onChange={pickFile(d.key)} />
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
                            the review queue and you will receive a reference number for
                            tracking it.
                          </StepIntro>

                          {!identityVerified && (
                            <Blocker>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="10" />
                                <path d="M12 16v-4M12 8h.01" />
                              </svg>
                              <p>
                                Identity verification is still outstanding, so this
                                application cannot be submitted for review yet. You can save
                                it as a draft and submit once the representative has
                                completed their Persona check.
                              </p>
                            </Blocker>
                          )}

                          <ReviewList>
                            <div>
                              <dt>Organisation</dt>
                              <dd>{form.orgName || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Country</dt>
                              <dd>{form.country || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Representative</dt>
                              <dd>{form.repName || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Identity verification</dt>
                              <dd>{identityVerified ? "Verified" : "Outstanding"}</dd>
                            </div>
                            <div>
                              <dt>Children supported</dt>
                              <dd>{form.childCount || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Proposed project</dt>
                              <dd>{form.projectTitle || "Not provided"}</dd>
                            </div>
                            <div>
                              <dt>Funding requested</dt>
                              <dd>
                                {form.requested ? `$${Number(form.requested).toLocaleString()}` : "Not provided"}
                              </dd>
                            </div>
                            <div>
                              <dt>Documents attached</dt>
                              <dd>{Object.keys(files).length} of {DOCS.length}</dd>
                            </div>
                            <div>
                              <dt>Public listing consent</dt>
                              <dd>{agreements.publicListing ? "Given" : "Not given"}</dd>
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
                      <Button variant="ghost" onClick={() => undefined}>
                        Save draft
                      </Button>
                      {step < STEPS.length - 1 ? (
                        <Button variant="primary" onClick={() => setStep((s) => s + 1)}>
                          Continue
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          disabled={!identityVerified || !allAgreed}
                          onClick={() => undefined}
                        >
                          Submit application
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
