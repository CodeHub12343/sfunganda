"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styled from "styled-components";
import { api, ApiClientError } from "@/lib/api";
import { LoadingState, ErrorState } from "@/components/ui/States";
import { Icon, amMedia, type NavIcon } from "@/components/admin-mobile";
import {
  Hero,
  Horizon,
  Reel,
  Task,
  Tasks,
  Waiting,
  dateLine,
  greetingFor,
  hourOf,
  useNow,
} from "@/components/admin-mobile/overview";

export const dynamic = "force-dynamic";

type Dashboard = {
  profile: { display_name: string; anonymous_on_wall: boolean } | null;
  follows: Array<{ _id: string; project: { _id: string; slug: string; name: string } }>;
  donations: { count: number; lifetime_cents: number; currency: string };
  unread_notifications: number;
};

function money(cents: number, currency: string): string {
  return `${currency} ${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
}

export default function DashboardOverview() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const now = useNow();

  useEffect(() => {
    void (async () => {
      try {
        setData(await api<Dashboard>("/me/dashboard"));
      } catch (e) {
        setErr((e as ApiClientError).message);
      }
    })();
  }, []);

  if (err) return <ErrorState message={err} />;
  if (!data) return <LoadingState />;

  const name = data.profile?.display_name ?? "friend";
  const firstName = name.split(" ")[0];

  const tiles: { href: string; icon: NavIcon; value: string; label: string; hint: string; on?: boolean }[] = [
    {
      href: "/dashboard/follows",
      icon: "star",
      value: String(data.follows.length),
      label: "Projects you follow",
      hint: "See them all",
    },
    {
      href: "/dashboard/notifications",
      icon: "bell",
      value: String(data.unread_notifications),
      label: "Unread updates",
      hint: "News from the field",
      on: data.unread_notifications > 0,
    },
  ];

  return (
    <Page>
      <Giving>
        <p>{dateLine(now)}</p>
        <h1>
          {now ? greetingFor(now.getHours()) : "Welcome"}, {firstName}
        </h1>
        <Horizon hour={hourOf(now)} />
        <Total>
          {data.donations.count > 0 ? (
            <>
              <strong>{money(data.donations.lifetime_cents, data.donations.currency)}</strong>
              given across {data.donations.count} {data.donations.count === 1 ? "gift" : "gifts"}
            </>
          ) : (
            "Thank you for standing with us"
          )}
        </Total>
      </Giving>

      <HeroActions>
        <PrimaryBtn href="/#sponsor">{data.donations.count > 0 ? "Give again" : "Make a gift"}</PrimaryBtn>
        <GhostBtn href="/dashboard/donations">Your donations</GhostBtn>
      </HeroActions>

      <Tasks>
        {tiles.map((t) => (
          <Task key={t.href} href={t.href} $on={Boolean(t.on)}>
            <i aria-hidden="true">
              <Icon name={t.icon} size={22} />
            </i>
            <strong>{t.value}</strong>
            <span>
              {t.label}
              <small>{t.hint}</small>
            </span>
          </Task>
        ))}
      </Tasks>

      <Section>
        <SectionHead>
          <h2>Projects you follow</h2>
          <SectionLink href="/projects">Browse all projects →</SectionLink>
        </SectionHead>

        {data.follows.length === 0 ? (
          <EmptyCard>
            <h3>No projects yet</h3>
            <p>
              Follow a project to receive updates from the field, see how donations are
              deployed, and track its impact over time.
            </p>
            <PrimaryBtn href="/projects">Explore projects</PrimaryBtn>
          </EmptyCard>
        ) : (
          <FollowGrid tabIndex={0} role="group" aria-label="Projects you follow, scroll sideways">
            {data.follows.map((f) => (
              <FollowCard key={f._id} href={`/projects/${f.project.slug}`}>
                <FollowName>{f.project.name}</FollowName>
                <FollowMeta>You&apos;re following this project</FollowMeta>
                <FollowArrow aria-hidden="true">→</FollowArrow>
              </FollowCard>
            ))}
          </FollowGrid>
        )}
      </Section>

      <Section>
        <SectionHead>
          <h2>Quick actions</h2>
        </SectionHead>
        <ActionsGrid>
          <ActionCard href="/dashboard/preferences">
            <ActionTitle>Communication preferences</ActionTitle>
            <ActionBody>
              Choose how often you hear from us and which updates matter to you.
            </ActionBody>
          </ActionCard>
          <ActionCard href="/dashboard/account">
            <ActionTitle>Account & security</ActionTitle>
            <ActionBody>
              Update your profile, email, password, and multi-factor authentication.
            </ActionBody>
          </ActionCard>
          <ActionCard href="/transparency">
            <ActionTitle>Transparency reports</ActionTitle>
            <ActionBody>
              Read audited financials and see exactly where every shilling goes.
            </ActionBody>
          </ActionCard>
          <ActionCard href="/accomplishments">
            <ActionTitle>Impact & accomplishments</ActionTitle>
            <ActionBody>
              Milestones unlocked across education, health, and community programs.
            </ActionBody>
          </ActionCard>
        </ActionsGrid>
      </Section>
    </Page>
  );
}

/* ===================== styles ===================== */

const Page = styled.section`
  display: grid;
  gap: 1.1rem;
  width: 100%;
  min-width: 0;

  @media (min-width: 768px) {
    gap: 1.75rem;
  }
`;

const Giving = styled(Hero)`
  h1 {
    max-width: none;
  }
`;

const Total = styled(Waiting)`
  flex-wrap: wrap;
  gap: 0 10px;
  strong {
    font-size: clamp(28px, 8.5vw, 40px);
  }
`;

const HeroActions = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  ${amMedia.lg} {
    display: flex;
  }
`;

const PrimaryBtn = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 0 1.2rem;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: ${({ theme }) => theme.gradients.sunrise};
  color: #1a0f00;
  font-weight: 700;
  font-size: 0.95rem;
  text-decoration: none;
  box-shadow: ${({ theme }) => theme.shadow.glow};
  transition: transform 160ms ${({ theme }) => theme.ease.out};
  white-space: nowrap;

  &:hover,
  &:focus-visible {
    transform: translateY(-1px);
  }
`;

const GhostBtn = styled(PrimaryBtn)`
  background: #fff;
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.borderStrong};
  color: ${({ theme }) => theme.colors.trustBlue};
`;

const Section = styled.section`
  display: grid;
  gap: 0.9rem;
`;

const SectionHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;

  h2 {
    font-family: ${({ theme }) => theme.font.heading};
    font-size: 1.1rem;
    color: ${({ theme }) => theme.colors.trustBlue};
    margin: 0;

    @media (min-width: 768px) {
      font-size: 1.25rem;
    }
  }
`;

const SectionLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin: -12px 0;
  color: ${({ theme }) => theme.colors.trustBlue};
  font-weight: 600;
  font-size: 0.88rem;
  text-decoration: none;

  &:hover,
  &:focus-visible {
    text-decoration: underline;
  }
`;

const FollowGrid = styled(Reel)`
  > * {
    flex: 0 0 min(78%, 300px);
    scroll-snap-align: start;
  }
  > :only-child {
    flex-basis: 100%;
  }
`;

const FollowCard = styled(Link)`
  position: relative;
  display: block;
  padding: 1rem 1.1rem;
  border-radius: 26px;
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  text-decoration: none;
  color: ${({ theme }) => theme.colors.ink};
  box-shadow: ${({ theme }) => theme.shadow.ring};
  transition: transform 180ms ${({ theme }) => theme.ease.out}, box-shadow 180ms;

  &:hover,
  &:focus-visible {
    transform: translateY(-2px);
    box-shadow: ${({ theme }) => theme.shadow.lift};
  }
`;

const FollowName = styled.div`
  font-weight: 600;
  color: ${({ theme }) => theme.colors.trustBlue};
  font-size: 1rem;
  line-height: 1.3;
`;

const FollowMeta = styled.div`
  margin-top: 0.3rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  font-size: 0.82rem;
`;

const FollowArrow = styled.span`
  position: absolute;
  top: 1rem;
  right: 1rem;
  color: ${({ theme }) => theme.colors.hopeGold};
  font-size: 1.1rem;
  font-weight: 700;
`;

const EmptyCard = styled.div`
  display: grid;
  justify-items: start;
  gap: 0.65rem;
  padding: 1.75rem;
  border-radius: 26px;
  background: ${({ theme }) => theme.colors.bgPremium};
  border: 1px dashed ${({ theme }) => theme.colors.borderStrong};

  h3 {
    margin: 0;
    font-family: ${({ theme }) => theme.font.heading};
    color: ${({ theme }) => theme.colors.trustBlue};
    font-size: 1.1rem;
  }

  p {
    margin: 0;
    color: ${({ theme }) => theme.colors.inkSoft};
    font-size: 0.95rem;
    line-height: 1.5;
    max-width: 60ch;
  }
`;

const ActionsGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.7rem;

  @media (min-width: 560px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }
`;

const ActionCard = styled(Link)`
  display: block;
  padding: 1.1rem 1.15rem;
  border-radius: 26px;
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  text-decoration: none;
  color: ${({ theme }) => theme.colors.ink};
  box-shadow: ${({ theme }) => theme.shadow.ring};
  transition: transform 180ms ${({ theme }) => theme.ease.out}, box-shadow 180ms, border-color 180ms;

  &:hover,
  &:focus-visible {
    transform: translateY(-2px);
    box-shadow: ${({ theme }) => theme.shadow.lift};
    border-color: ${({ theme }) => theme.colors.borderStrong};
  }
`;

const ActionTitle = styled.div`
  font-weight: 700;
  color: ${({ theme }) => theme.colors.trustBlue};
  font-size: 0.98rem;
  margin-bottom: 0.3rem;
`;

const ActionBody = styled.div`
  color: ${({ theme }) => theme.colors.inkSoft};
  font-size: 0.88rem;
  line-height: 1.5;
`;
