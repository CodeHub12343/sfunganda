"use client";

import styled from "styled-components";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";

const Wrap = styled.main`
  min-height: 70vh;
  display: grid;
  place-items: center;
  padding: clamp(140px, 18vh, 200px) 0 ${({ theme }) => theme.space[12]};
  background: ${({ theme }) => theme.gradients.dawn};
`;

const Panel = styled.div`
  text-align: center;
  max-width: 48ch;
`;

const Icon = styled.div`
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: grid;
  place-items: center;
  margin: 0 auto 1.5rem;
  color: ${({ theme }) => theme.colors.sunriseOrange};
  box-shadow: ${({ theme }) => theme.shadow.soft};
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0 0 0.75rem;
`;

const Sub = styled.p`
  font-size: 1rem;
  line-height: 1.65;
  color: ${({ theme }) => theme.colors.inkSoft};
  margin: 0 0 2rem;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
`;

/**
 * Applicant profile. Published profiles are served from approved programme
 * records; until the foundation publishes its first applicant every slug
 * resolves to this state rather than a fabricated organisation.
 */
export default function ApplicantProfilePage() {
  return (
    <>
      <Navbar />
      <Wrap>
        <Container>
          <Panel>
            <Icon>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5" />
              </svg>
            </Icon>
            <Title>This profile isn&rsquo;t published</Title>
            <Sub>
              We only publish an applicant&rsquo;s profile once the organisation has been
              verified and has given consent for public visibility. This one either
              hasn&rsquo;t reached that stage or is no longer listed.
            </Sub>
            <Actions>
              <Button href="/lineup" variant="primary">
                Back to the lineup
              </Button>
              <Button href="/sustainability-program" variant="secondary">
                How the programme works
              </Button>
            </Actions>
          </Panel>
        </Container>
      </Wrap>
      <Footer />
    </>
  );
}
