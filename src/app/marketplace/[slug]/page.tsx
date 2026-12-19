"use client";

import { use } from "react";
import styled from "styled-components";
import NextLink from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { media } from "@/styles/theme";

const Page = styled.div`
  padding: clamp(140px, 16vh, 200px) 0 ${({ theme }) => theme.space[12]};
`;

const EmptyBlock = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 5rem 2rem;
`;

const EmptyIcon = styled.div`
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: ${({ theme }) => theme.gradients.dawn};
  display: grid;
  place-items: center;
  margin-bottom: 1.5rem;
  color: ${({ theme }) => theme.colors.sunriseOrange};
`;

const EmptyTitle = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0 0 0.75rem;
`;

const EmptySub = styled.p`
  font-size: 1rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  max-width: 45ch;
  margin: 0 0 2rem;
  line-height: 1.6;
`;

export default function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);

  return (
    <>
      <Navbar />
      <main>
        <Page>
          <Container>
            <EmptyBlock>
              <EmptyIcon>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                  <path d="M3 6h18" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
              </EmptyIcon>
              <EmptyTitle>Product not found</EmptyTitle>
              <EmptySub>
                This product doesn&rsquo;t exist yet or may have been removed. Products will be available once added by an administrator.
              </EmptySub>
              <Button href="/marketplace" variant="primary">
                Browse Marketplace
              </Button>
            </EmptyBlock>
          </Container>
        </Page>
      </main>
      <Footer />
    </>
  );
}
