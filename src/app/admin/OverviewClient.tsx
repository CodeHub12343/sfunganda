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
  visibleNav,
  type NavIcon,
} from "@/components/admin-mobile";
import {
  Hero,
  Horizon,
  Reel,
  Section,
  SectionHead,
  Task,
  Tasks,
  Waiting,
  dateLine,
  greetingFor,
  hourOf,
  useNow,
} from "@/components/admin-mobile/overview";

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
  const now = useNow();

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
          {dateLine(now)}
        </p>
        <h1>
          {now ? greetingFor(now.getHours()) : "Welcome"}, {userName.split(" ")[0]}
        </h1>
        <Horizon hour={hourOf(now)} />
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
