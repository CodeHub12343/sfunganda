"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { motion } from "framer-motion";
import { StatusBadge, VerificationChip, type AppStatus } from "./StatusBadge";

export type Applicant = {
  slug: string;
  name: string;
  country: string;
  region?: string;
  /** Only rendered when the organisation approved publishing it. */
  childrenSupported?: number;
  background: string;
  projectTitle: string;
  projectCategory: string;
  /** Only rendered when the organisation approved disclosing it. */
  fundingRequestedUsd?: number;
  status: AppStatus;
  identityVerified: boolean;
  orgVerified: boolean;
  /** Queue position in the funding pipeline, where the foundation publishes it. */
  queuePosition?: number;
  appliedAt?: string;
  imageUrl?: string;
};

const Card = styled(motion.article)`
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.card};
  overflow: hidden;
  box-shadow: ${({ theme }) => theme.shadow.soft};
  transition: box-shadow 0.3s ${({ theme }) => theme.ease.out},
    border-color 0.3s ${({ theme }) => theme.ease.out};

  &:hover {
    box-shadow: ${({ theme }) => theme.shadow.lift};
    border-color: ${({ theme }) => theme.colors.borderStrong};
  }
`;

const Media = styled.div<{ $img?: string }>`
  position: relative;
  aspect-ratio: 16 / 9;
  background: ${({ $img, theme }) =>
    $img ? `url(${$img}) center/cover no-repeat` : theme.gradients.dawn};
  display: grid;
  place-items: center;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

const MediaFallback = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: ${({ theme }) => theme.colors.inkMuted};
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  svg {
    color: ${({ theme }) => theme.colors.hopeGold};
  }
`;

const QueueTag = styled.div`
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 5px 11px;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(6px);
  font-size: 0.74rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.trustBlue};
  box-shadow: ${({ theme }) => theme.shadow.ring};
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.25rem;
  flex: 1;
`;

const TopRow = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
`;

const Place = styled.p`
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  font-size: 0.8rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.inkMuted};
  svg {
    flex-shrink: 0;
  }
`;

const Name = styled.h3`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: 1.22rem;
  line-height: 1.25;
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0;
`;

const Background = styled.p`
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkSoft};
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const Project = styled.div`
  padding: 0.8rem 0.9rem;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.colors.bgSoft};
  border: 1px solid ${({ theme }) => theme.colors.border};

  span {
    display: block;
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.sunriseOrange};
    margin-bottom: 3px;
  }
  strong {
    display: block;
    font-size: 0.93rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.ink};
    line-height: 1.4;
  }
`;

const Facts = styled.dl`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 0.75rem;
  margin: 0;

  div {
    min-width: 0;
  }
  dt {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.inkMuted};
    margin-bottom: 2px;
  }
  dd {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.ink};
  }
`;

const Verifications = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;
  padding-top: 0.25rem;
`;

const Foot = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: auto;
  padding-top: 1rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
`;

const Detail = styled(NextLink)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.88rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.trustBlue};
  text-decoration: none;
  transition: gap 0.2s ${({ theme }) => theme.ease.out};
  &:hover {
    gap: 10px;
  }
`;

const Applied = styled.span`
  font-size: 0.76rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);

export function ApplicantCard({ applicant }: { applicant: Applicant }) {
  const a = applicant;
  return (
    <Card
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45 }}
    >
      <Media $img={a.imageUrl}>
        {!a.imageUrl && (
          <MediaFallback>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5" />
            </svg>
            Photo pending
          </MediaFallback>
        )}
        {a.queuePosition != null && <QueueTag>Queue #{a.queuePosition}</QueueTag>}
      </Media>

      <Body>
        <TopRow>
          <Place>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            {a.region ? `${a.region}, ${a.country}` : a.country}
          </Place>
          <StatusBadge status={a.status} />
        </TopRow>

        <Name>{a.name}</Name>
        <Background>{a.background}</Background>

        <Project>
          <span>{a.projectCategory}</span>
          <strong>{a.projectTitle}</strong>
        </Project>

        <Facts>
          {a.childrenSupported != null && (
            <div>
              <dt>Children</dt>
              <dd>{a.childrenSupported}</dd>
            </div>
          )}
          {a.fundingRequestedUsd != null && (
            <div>
              <dt>Funding sought</dt>
              <dd>{usd(a.fundingRequestedUsd)}</dd>
            </div>
          )}
        </Facts>

        <Verifications>
          <VerificationChip label="Identity verified" verified={a.identityVerified} />
          <VerificationChip label="Organisation verified" verified={a.orgVerified} />
        </Verifications>

        <Foot>
          <Detail href={`/lineup/${a.slug}`}>
            View profile
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Detail>
          {a.appliedAt && <Applied>Applied {a.appliedAt}</Applied>}
        </Foot>
      </Body>
    </Card>
  );
}
