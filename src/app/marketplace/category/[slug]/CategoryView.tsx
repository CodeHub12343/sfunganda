"use client";

import styled from "styled-components";
import { ShopBrowser } from "@/components/marketplace/ShopBrowser";
import type { ShopCategory } from "@/components/marketplace/shop";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";

const Page = styled.main`
  padding: clamp(110px, 14vh, 160px) 0 ${({ theme }) => theme.space[12]};
  h1 {
    margin: 0.4rem 0 0.5rem;
    font-size: ${({ theme }) => theme.type.h3};
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  h1 + p {
    max-width: 60ch;
    margin: 0;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

export function CategoryView({ slug, category }: { slug: string; category: ShopCategory | null }) {
  return (
    <Page>
      <Container $wide>
        <SectionLabel>Marketplace</SectionLabel>
        <h1>{category?.name ?? (slug === "all" ? "All products" : "Marketplace")}</h1>
        <p>{category?.description}</p>
        <div style={{ marginTop: 24 }}>
          <ShopBrowser category={slug === "all" ? undefined : slug} />
        </div>
      </Container>
    </Page>
  );
}
