"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styled from "styled-components";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { applySteps } from "@/data/programme";
import { media } from "@/styles/theme";

const Wrap = styled.section`
  padding: ${({ theme }) => theme.space.section} 0;
  background: #fff;
`;

const Layout = styled.div`
  display: grid;
  gap: 3rem;
  align-items: start;
  ${media.lg} {
    grid-template-columns: 1.1fr 0.9fr;
    gap: 5rem;
  }
  h2 {
    margin: 1rem 0 2rem;
    font-size: ${({ theme }) => theme.type.h2};
    line-height: 1.08;
  }
`;

const Steps = styled.ol`
  list-style: none;
  margin: 0 0 2rem;
  padding: 0;
  li {
    position: relative;
    display: grid;
    grid-template-columns: 44px 1fr;
    gap: 1.1rem;
    padding-bottom: 1.75rem;
  }
  li:not(:last-child)::before {
    content: "";
    position: absolute;
    left: 21px;
    top: 44px;
    bottom: 0;
    width: 2px;
    background: ${({ theme }) => theme.colors.border};
  }
  b {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.trustBlue};
    color: #fff;
  }
  strong {
    display: block;
    padding-top: 0.55rem;
    font-size: 1.12rem;
    color: ${({ theme }) => theme.colors.ink};
  }
  p {
    margin: 0.3rem 0 0;
    max-width: 48ch;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Note = styled.p`
  margin: 1rem 0 0;
  max-width: 52ch;
  font-size: 0.9rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const Panel = styled.aside`
  padding: clamp(1.5rem, 4vw, 2.25rem);
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.colors.warmCream};
  border: 1px solid ${({ theme }) => theme.colors.border};
  ${media.lg} {
    position: sticky;
    top: 110px;
  }
  h3 {
    margin: 0 0 0.6rem;
    font-size: 1.6rem;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  > p {
    margin: 0 0 1.5rem;
    line-height: 1.65;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Homes = styled.ul`
  list-style: none;
  margin: 0 0 1.5rem;
  padding: 0;
  display: grid;
  gap: 10px;
  a {
    display: block;
    padding: 1rem 1.15rem;
    border-radius: 14px;
    background: #fff;
    border: 1px solid ${({ theme }) => theme.colors.border};
    color: ${({ theme }) => theme.colors.ink};
    text-decoration: none;
  }
  a:hover {
    border-color: ${({ theme }) => theme.colors.sunriseOrange};
  }
  span {
    display: block;
    margin-top: 2px;
    font-size: 0.9rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Empty = styled.div`
  display: grid;
  gap: 10px;
  margin-bottom: 1.5rem;
  div {
    height: 66px;
    border-radius: 14px;
    border: 2px dashed ${({ theme }) => theme.colors.borderStrong};
    display: flex;
    align-items: center;
    padding: 0 1.15rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  div + div {
    opacity: 0.55;
  }
`;

type Home = { slug: string; name: string; country: string; project_title: string };

export function OrphanagePath() {
  // null while loading or if the lineup could not be read: then we make no
  // statement about who is waiting.
  const [homes, setHomes] = useState<Home[] | null>(null);
  useEffect(() => {
    let live = true;
    api<{ items: Home[] }>("/applications/lineup?limit=3")
      .then((r) => live && setHomes(r.items))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  return (
    <Wrap id="orphanages">
      <Container $wide>
        <Layout>
          <div>
            <SectionLabel>For orphanages, anywhere</SectionLabel>
            <h2>Bring us your home and your plan.</h2>
            <Steps>
              {applySteps.map((s, i) => (
                <li key={s.name}>
                  <b aria-hidden="true">{i + 1}</b>
                  <div>
                    <strong>{s.name}</strong>
                    <p>{s.line}</p>
                  </div>
                </li>
              ))}
            </Steps>
            <Button href="/apply">Start an application</Button>
            <Note>
              Applying is not a promise of funding. Funding and repayment agreements will open only
              after the legal review for each country is complete.
            </Note>
          </div>

          <Panel>
            <h3>The public lineup</h3>
            <p>
              We cannot help every home at once, so the queue is public. Each home here has been
              checked and has agreed to be shown.
            </p>
            {homes && homes.length > 0 && (
              <Homes>
                {homes.map((h) => (
                  <li key={h.slug}>
                    <Link href={`/lineup/${h.slug}`}>
                      <strong>{h.name}</strong>
                      <span>{[h.country, h.project_title].filter(Boolean).join(" · ")}</span>
                    </Link>
                  </li>
                ))}
              </Homes>
            )}
            {homes?.length === 0 && (
              <Empty>
                <div>The first home will appear here</div>
                <div aria-hidden="true" />
                <div aria-hidden="true" />
              </Empty>
            )}
            <Button href="/lineup" variant="secondary">Open the lineup</Button>
          </Panel>
        </Layout>
      </Container>
    </Wrap>
  );
}
