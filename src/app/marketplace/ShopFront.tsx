"use client";

import styled from "styled-components";
import { ShopBrowser } from "@/components/marketplace/ShopBrowser";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";

const Hero = styled.section`
  padding: clamp(120px, 16vh, 190px) 0 clamp(28px, 5vw, 56px);
  background: ${({ theme }) => theme.gradients.dawn};
  h1 {
    margin: 0.6rem 0 0;
    font-size: ${({ theme }) => theme.type.h1};
    line-height: 1.1;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  em {
    color: ${({ theme }) => theme.colors.sunriseOrange};
  }
  p {
    max-width: 52ch;
    margin: 1rem 0 0;
    font-size: clamp(1.05rem, 1.3vw, 1.2rem);
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;
const Shop = styled.section`
  padding: 28px 0 ${({ theme }) => theme.space.section};
`;
const Note = styled.p`
  margin: 40px 0 0;
  padding: 20px 22px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.colors.bgSoft};
  color: ${({ theme }) => theme.colors.inkSoft};
  line-height: 1.6;
`;

export function ShopFront() {
  return (
    <main>
      <Hero>
        <Container $wide>
          <SectionLabel>Marketplace</SectionLabel>
          <h1>Shop with <em>purpose</em></h1>
          <p>The shop is one of the ways Sarah&rsquo;s Foundation works towards earning its own income, instead of relying only on donations.</p>
        </Container>
      </Hero>
      <Shop>
        <Container $wide>
          <ShopBrowser />
          <Note>
            Buying a product is a purchase, not a donation. If you would like to give, please use our donation page. Online
            ordering is not open yet, but you can look around and save products in your cart.
          </Note>
        </Container>
      </Shop>
    </main>
  );
}
