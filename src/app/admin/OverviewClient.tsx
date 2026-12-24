"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { useCallback, useEffect, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { api, ApiClientError } from "@/lib/api";
import { useFlag } from "@/lib/flags";
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Icon,
  Skeleton,
  amMedia,
  visibleNav,
  type NavIcon,
} from "@/components/admin-mobile";

type Props = { userName: string; roles: string[] };

type Project = {
  _id: string;
  name: string;
  status: string;
  progress_pct: number;
  milestone_counts: { total: number; complete: number };
};

type Accomp = { _id: string; title: string; published_at?: string | null; submitted_at: string | null };
type Home = { to_review: number; to_approve: number; open_requests: number };

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 28px;
`;

/* ------------------------------ Horizon hero ------------------------------ */

const Hero = styled.section`
  position: relative;
  overflow: hidden;
  border-radius: 32px;
  padding: 22px 22px 136px;
  color: #f4f7fb;
  background: linear-gradient(180deg, #0b1f3a 0%, #103d7a 62%, #2a5c9c 100%);
  box-shadow: 0 24px 48px rgba(16, 61, 122, 0.24);

  h1 {
    position: relative;
    z-index: 1;
    margin: 4px 0 0;
    max-width: 14ch;
    color: #fff;
    font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
    font-size: clamp(30px, 9vw, 44px);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.02em;
  }
  > p {
    position: relative;
    z-index: 1;
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
    color: #c9d8ec;
  }
  ${amMedia.lg} {
    padding: 32px 32px 150px;
    h1 {
      max-width: none;
    }
  }
`;

const Sky = styled.svg`
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 170px;
  pointer-events: none;
`;

/** Keeps the sun round on wide screens, where the hills stretch. */
const Arc = styled(Sky)`
  left: auto;
  right: 0;
  max-width: 390px;
`;

const Waiting = styled.div`
  position: absolute;
  left: 22px;
  right: 22px;
  bottom: 18px;
  display: flex;
  align-items: baseline;
  gap: 10px;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;

  strong {
    font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
    font-variant-numeric: lining-nums;
    font-size: 44px;
    line-height: 1;
  }
  ${amMedia.lg} {
    left: 32px;
  }
`;

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** The sun climbs and sets with the reader's own clock; at night it is a moon. */
function Horizon({ hour }: { hour: number | null }) {
  const day = hour !== null && hour >= 6 && hour < 19;
  const t = hour === null ? 0 : day ? clamp((hour - 6) / 13) : clamp(((hour + 5) % 24) / 11);
  const x = 60 + t * 270;
  const y = 108 - Math.sin(t * Math.PI) * 44;
  return (
    <MotionConfig reducedMotion="user">
      <Arc viewBox="0 0 390 170" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <path
          d="M60 108Q195 20 330 108"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeDasharray="2 7"
          strokeLinecap="round"
        />
        {hour !== null && (
          <motion.g
            initial={{ x, y: 150, opacity: 0 }}
            animate={{ x, y, opacity: 1 }}
            transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <circle r="38" fill={day ? "#f7b733" : "#a6d7ff"} opacity="0.16" />
            <circle r="26" fill={day ? "#f7b733" : "#a6d7ff"} opacity="0.2" />
            <circle r="16" fill={day ? "#f7b733" : "#eaf1fb"} />
          </motion.g>
        )}
      </Arc>
      <Sky viewBox="0 0 390 170" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 112C70 72 130 88 200 102s130 8 190-16v84H0z" fill="#2f7a3a" />
        <path d="M0 128c90-30 160-10 230-6s110-8 160-22v70H0z" fill="#1e5d35" />
      </Sky>
    </MotionConfig>
  );
}

/* -------------------------------- Sections -------------------------------- */

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
`;

const SectionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--am-ink);
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 4px;
    font-size: 14px;
    font-weight: 700;
    color: var(--am-brand-500);
    text-decoration: none;
  }
  a:focus-visible {
    outline: 2px solid var(--am-brand-500);
    border-radius: 8px;
  }
`;

const Tasks = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  ${amMedia.lg} {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
`;

const Task = styled(NextLink)<{ $on: boolean }>`
  display: grid;
  grid-template-columns: 1fr auto;
  align-content: space-between;
  gap: 18px 8px;
  min-height: 132px;
  padding: 16px;
  border-radius: 26px;
  background: ${({ $on }) => ($on ? "var(--am-accent-50)" : "var(--am-surface)")};
  box-shadow: ${({ $on }) =>
    $on ? "inset 0 0 0 1.5px rgba(242, 140, 40, 0.35)" : "var(--am-shadow-1)"};
  color: var(--am-ink);
  text-decoration: none;
  transition: transform var(--am-dur-fast) var(--am-ease-standard);

  /* With an odd number of tiles the first takes the full row. */
  &:first-child:nth-last-child(odd) {
    grid-column: 1 / -1;
    ${amMedia.lg} {
      grid-column: auto;
    }
  }
  > i {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: 15px;
    background: ${({ $on }) => ($on ? "var(--am-grad-sunrise)" : "var(--am-brand-50)")};
    color: ${({ $on }) => ($on ? "#0b1f3a" : "var(--am-brand-600)")};
  }
  > strong {
    font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
    font-variant-numeric: lining-nums;
    font-size: 36px;
    line-height: 42px;
  }
  > span {
    grid-column: 1 / -1;
    font-size: 14px;
    font-weight: 600;
    line-height: 19px;
    small {
      display: block;
      font-size: 13px;
      font-weight: 500;
      color: var(--am-ink-muted);
    }
  }
  &:active {
    transform: scale(0.97);
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;

/** Runs to the edge of the screen so it is clear there is more to the side. */
const Reel = styled.div`
  display: flex;
  gap: 12px;
  margin: 0 -16px;
  padding: 2px 16px 12px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-padding: 0 16px;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
  ${amMedia.lg} {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin: 0;
    padding: 0;
    overflow: visible;
  }
`;

const ProjectCard = styled(NextLink)`
  flex: 0 0 min(72%, 280px);
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 18px;
  border-radius: 26px;
  background: var(--am-surface);
  box-shadow: var(--am-shadow-1);
  color: var(--am-ink);
  text-decoration: none;

  &:only-child {
    flex-basis: 100%;
  }
  h3 {
    margin: 0;
    font-family: inherit;
    color: inherit;
    font-size: 16px;
    font-weight: 700;
    line-height: 22px;
    overflow-wrap: anywhere;
  }
  p {
    margin: 4px 0 0;
    font-size: 13px;
    line-height: 18px;
    color: var(--am-ink-muted);
  }
  &:focus-visible {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
`;

function Ring({ value }: { value: number }) {
  const v = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <MotionConfig reducedMotion="user">
      <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`${v}% complete`}>
        <circle cx="32" cy="32" r="27" fill="none" stroke="var(--am-success-50)" strokeWidth="7" />
        {v > 0 && (
          <motion.circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="var(--am-success-600)"
            strokeWidth="7"
            strokeLinecap="round"
            transform="rotate(-90 32 32)"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: v / 100 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
          />
        )}
        <text
          x="32"
          y="37"
          textAnchor="middle"
          fontSize="14"
          fontWeight="700"
          fill="var(--am-ink)"
        >
          {v}%
        </text>
      </svg>
    </MotionConfig>
  );
}

const Timeline = styled.ol`
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
  li {
    position: relative;
    padding: 0 0 6px 28px;
  }
  li::before {
    content: "";
    position: absolute;
    left: 4px;
    top: 17px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--am-success-600);
    box-shadow: 0 0 0 4px var(--am-success-50);
  }
  li:not(:last-child)::after {
    content: "";
    position: absolute;
    left: 8px;
    top: 34px;
    bottom: -10px;
    width: 2px;
    background: var(--am-border-strong);
  }
  a {
    display: block;
    padding: 10px 0;
    color: var(--am-ink);
    font-size: 15px;
    font-weight: 600;
    line-height: 22px;
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  a:focus-visible {
    outline: 2px solid var(--am-brand-500);
    border-radius: 8px;
  }
  small {
    display: block;
    font-size: 13px;
    font-weight: 500;
    color: var(--am-ink-muted);
  }
`;

function greetingFor(hour: number): string {
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function OverviewClient({ userName, roles }: Props) {
  const mobileShell = useFlag("admin.mobileShell");
  if (!mobileShell) {
    return (
      <div>
        <h2
          style={{
            fontFamily: "var(--font-playfair)",
            color: "#103D7A",
            fontSize: "1.6rem",
            marginBottom: "1rem",
          }}
        >
          Overview
        </h2>
        <p style={{ color: "#4b5563", maxWidth: "60ch" }}>
          Welcome to the Sarah&apos;s Foundation admin shell. Choose a section from the
          sidebar to manage users, review the audit log, and more.
        </p>
      </div>
    );
  }
  return <MobileOverview userName={userName} roles={roles} />;
}

/** null = still loading, "failed" = we could not check. Never shown as zero. */
type Count = number | null | "failed";
type TaskDef = { key: string; label: string; hint: string; href: string; icon: NavIcon; count: Count };

const PAGE = 100;

function MobileOverview({ userName, roles }: Props) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [recent, setRecent] = useState<Accomp[] | null>(null);
  const [counts, setCounts] = useState<Record<string, Count>>({});
  const [err, setErr] = useState<string | null>(null);
  // The server's clock is not the reader's, so the time waits for the browser.
  const [now, setNow] = useState<Date | null>(null);

  const has = (...allowed: string[]) => roles.some((r) => allowed.includes(r));
  const isLead = has("founder", "director");
  const canReview = has("founder", "director", "project_manager");
  const canSeeHomes = canReview || has("finance_manager");

  const load = useCallback(async () => {
    setErr(null);
    setCounts({});
    const count = (key: string, get: Promise<number>) =>
      get.then(
        (n) => setCounts((c) => ({ ...c, [key]: n })),
        () => setCounts((c) => ({ ...c, [key]: "failed" as const }))
      );
    const jobs: Promise<unknown>[] = [];
    if (canReview) {
      jobs.push(
        api<{ items: Project[] }>("/projects?limit=100").then(
          (d) => setProjects(d.items),
          (e) => {
            setErr((e as ApiClientError).message);
            setProjects([]);
          }
        ),
        api<{ items: Accomp[] }>("/accomplishments?state=published&limit=4").then(
          (d) => setRecent(d.items),
          (e) => {
            setErr((e as ApiClientError).message);
            setRecent([]);
          }
        ),
        count(
          "queue",
          api<{ items: unknown[] }>(`/accomplishments?state=submitted&limit=${PAGE}`).then(
            (d) => d.items.length
          )
        ),
        count(
          "applications",
          api<{ total: number }>("/admin/applications?status=submitted&limit=1").then((d) => d.total)
        )
      );
    }
    if (isLead) {
      jobs.push(
        count(
          "verifications",
          api<{ counts: Record<string, number> }>("/admin/verifications?result=processing").then(
            (d) => d.counts.processing ?? 0
          )
        )
      );
    }
    if (canSeeHomes) {
      jobs.push(
        count(
          "homes",
          api<{ items: Home[] }>("/admin/partners").then((d) =>
            d.items.reduce((n, h) => n + h.to_review + h.to_approve + h.open_requests, 0)
          )
        )
      );
    }
    await Promise.all(jobs);
  }, [canReview, isLead, canSeeHomes]);

  useEffect(() => {
    setNow(new Date());
    void load();
  }, [load]);

  const tasks: TaskDef[] = [
    canReview && {
      key: "queue",
      label: "Stories to review",
      hint: "From the field team",
      href: "/admin/queue",
      icon: "check-square" as const,
    },
    canReview && {
      key: "applications",
      label: "New applications",
      hint: "Homes asking to join",
      href: "/admin/applications",
      icon: "clipboard" as const,
    },
    isLead && {
      key: "verifications",
      label: "ID checks",
      hint: "Waiting for a decision",
      href: "/admin/verifications",
      icon: "badge-check" as const,
    },
    canSeeHomes && {
      key: "homes",
      label: "Partner homes",
      hint: "Reports, stories and requests",
      href: "/admin/partners",
      icon: "building" as const,
    },
  ]
    .filter((t) => t !== false)
    .map((t) => ({ ...t, count: counts[t.key] ?? null }));

  const known = tasks.filter((t): t is TaskDef & { count: number } => typeof t.count === "number");
  const total = known.reduce((n, t) => n + t.count, 0);
  const loading = tasks.some((t) => t.count === null);
  const failed = tasks.some((t) => t.count === "failed");
  const capped = counts.queue === PAGE;
  const active = projects?.filter((p) => p.status === "active") ?? [];

  return (
    <Page>
      <Hero>
        <p>
          {now
            ? now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
            : "\u00a0"}
        </p>
        <h1>
          {now ? greetingFor(now.getHours()) : "Welcome"}, {userName.split(" ")[0]}
        </h1>
        <Horizon hour={now ? now.getHours() + now.getMinutes() / 60 : null} />
        <Waiting role="status">
          {tasks.length === 0 ? (
            "Choose where to start"
          ) : loading ? (
            "Checking what needs you…"
          ) : total > 0 ? (
            <>
              <strong>
                {total}
                {capped && "+"}
              </strong>
              {total === 1 ? "thing needs you" : "things need you"}
              {failed && ", and one check failed"}
            </>
          ) : failed ? (
            "We could not check everything"
          ) : (
            "You’re all caught up"
          )}
        </Waiting>
      </Hero>

      {(err || (failed && !loading)) && (
        <Banner
          tone="warning"
          title="Some of this page did not load"
          action={
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              Try again
            </Button>
          }
        >
          {err ?? "Tiles marked with a dash could not be counted."}
        </Banner>
      )}

      {tasks.length > 0 && (
        <Section aria-label="Needs you">
          <SectionHead>
            <h2>Needs you</h2>
          </SectionHead>
          <Tasks>
            {tasks.map((t) => (
              <Task key={t.key} href={t.href} $on={typeof t.count === "number" && t.count > 0}>
                <i aria-hidden="true">
                  <Icon name={t.icon} size={22} />
                </i>
                <strong>
                  {t.count === null ? (
                    <Skeleton width={28} height={32} />
                  ) : t.count === "failed" ? (
                    <span role="img" aria-label="Could not be counted">
                      –
                    </span>
                  ) : t.key === "queue" && capped ? (
                    `${PAGE}+`
                  ) : (
                    t.count
                  )}
                </strong>
                <span>
                  {t.label}
                  <small>{t.hint}</small>
                </span>
              </Task>
            ))}
          </Tasks>
        </Section>
      )}

      {tasks.length === 0 && (
        <Section aria-label="Your sections">
          <SectionHead>
            <h2>Your sections</h2>
          </SectionHead>
          <Tasks>
            {visibleNav(roles)
              .filter((n) => n.href !== "/admin")
              .map((n) => (
                <Task key={n.href} href={n.href} $on={false}>
                  <i aria-hidden="true">
                    <Icon name={n.icon} size={22} />
                  </i>
                  <span>{n.label}</span>
                </Task>
              ))}
          </Tasks>
        </Section>
      )}

      {canReview && (
        <Section aria-label="Active projects">
          <SectionHead>
            <h2>Active projects</h2>
            <NextLink href="/admin/projects">See all</NextLink>
          </SectionHead>
          {projects === null ? (
            <Skeleton height={150} radius="26px" />
          ) : active.length === 0 ? (
            <Card padding="none">
              <EmptyState
                title="No active projects"
                description="Projects you activate will appear here."
              />
            </Card>
          ) : (
            <Reel tabIndex={0} role="group" aria-label="Active projects, scroll sideways">
              {active.slice(0, 6).map((p) => (
                <ProjectCard key={p._id} href={`/admin/projects/${p._id}`}>
                  <Ring value={p.progress_pct} />
                  <div>
                    <h3>{p.name}</h3>
                    <p>
                      {p.milestone_counts.total === 0
                        ? "No milestones yet"
                        : `${p.milestone_counts.complete} of ${p.milestone_counts.total} milestones done`}
                    </p>
                  </div>
                </ProjectCard>
              ))}
            </Reel>
          )}
        </Section>
      )}

      {canReview && (
        <Section aria-label="Lately published">
          <SectionHead>
            <h2>Lately published</h2>
          </SectionHead>
          {recent === null ? (
            <Skeleton height={120} radius="26px" />
          ) : recent.length === 0 ? (
            <Card padding="none">
              <EmptyState title="Nothing published yet" />
            </Card>
          ) : (
            <Card>
              <Timeline>
                {recent.map((a) => {
                  const at = a.published_at ?? null;
                  return (
                    <li key={a._id}>
                      <NextLink href={`/admin/queue/${a._id}`}>
                        {a.title}
                        <small>
                          {at
                            ? new Date(at).toLocaleDateString("en-GB", {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              })
                            : "Published"}
                        </small>
                      </NextLink>
                    </li>
                  );
                })}
              </Timeline>
            </Card>
          )}
        </Section>
      )}
    </Page>
  );
}
