"use client";

import styled from "styled-components";
import { motion } from "framer-motion";
import { Container, Section } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { media } from "@/styles/theme";

const Head = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1rem;
  max-width: 640px;
  margin: 0 auto 2.5rem;
  h2 {
    font-size: ${({ theme }) => theme.type.h2};
  }
  p {
    color: ${({ theme }) => theme.colors.inkMuted};
    font-size: ${({ theme }) => theme.type.body};
    max-width: 55ch;
    margin: 0;
  }
`;

const CategoryGrid = styled.div`
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(2, 1fr);
  ${media.md} {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const CategoryCard = styled(motion.a)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 2rem 1rem;
  border-radius: ${({ theme }) => theme.radius.card};
  background: ${({ theme }) => theme.colors.bg};
  border: 1px solid ${({ theme }) => theme.colors.border};
  box-shadow: ${({ theme }) => theme.shadow.soft};
  text-decoration: none;
  color: inherit;
  transition:
    transform 0.3s ${({ theme }) => theme.ease.out},
    box-shadow 0.3s ${({ theme }) => theme.ease.out};
  &:hover {
    transform: translateY(-4px);
    box-shadow: ${({ theme }) => theme.shadow.lift};
  }
`;

const IconWrap = styled.div<{ $bg: string }>`
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: ${({ $bg }) => $bg};
  display: grid;
  place-items: center;
  font-size: 1.6rem;
`;

const CatName = styled.span`
  font-size: 0.9rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.ink};
`;

const CTARow = styled.div`
  display: flex;
  justify-content: center;
  margin-top: 2.5rem;
`;

const CATEGORIES = [
  { slug: "agriculture", name: "Agriculture & Farming", icon: "🌾", bg: "#F0FDF4" },
  { slug: "food", name: "Food & Natural", icon: "🍯", bg: "#FEF3C7" },
  { slug: "handmade", name: "Handmade", icon: "🎨", bg: "#FAF5FF" },
  { slug: "clothing", name: "Clothing", icon: "👕", bg: "#EFF6FF" },
];

export function MarketplacePreview() {
  return (
    <Section $tone="premium">
      <Container>
        <Head>
          <SectionLabel>Shop with Purpose</SectionLabel>
          <h2>A shop that helps us earn our own income.</h2>
          <p>
            The marketplace is one of the ways we are working towards supporting the home
            without relying only on donations. Products appear here as they are approved.
          </p>
        </Head>

        <CategoryGrid>
          {CATEGORIES.map((c, i) => (
            <CategoryCard
              key={c.slug}
              href={`/marketplace/category/${c.slug}`}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.4 }}
            >
              <IconWrap $bg={c.bg}>{c.icon}</IconWrap>
              <CatName>{c.name}</CatName>
            </CategoryCard>
          ))}
        </CategoryGrid>

        <CTARow>
          <Button href="/marketplace" variant="primary">Visit the Marketplace</Button>
        </CTARow>
      </Container>
    </Section>
  );
}
