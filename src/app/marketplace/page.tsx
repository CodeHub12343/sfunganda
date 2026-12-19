"use client";

import styled from "styled-components";
import { motion } from "framer-motion";
import NextLink from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { CategoryCard } from "@/components/marketplace/CategoryCard";
import { media } from "@/styles/theme";

/* ───── Hero ───── */

const Hero = styled.section`
  position: relative;
  padding: clamp(140px, 18vh, 220px) 0 ${({ theme }) => theme.space[12]};
  background: ${({ theme }) => theme.gradients.dawn};
  overflow: hidden;
`;

const HeroGlow = styled.div`
  position: absolute;
  top: -20%;
  right: -10%;
  width: 50%;
  height: 90%;
  background: radial-gradient(circle at 60% 40%, rgba(247, 183, 51, 0.12), transparent 65%);
  pointer-events: none;
`;

const HeroCopy = styled.div`
  max-width: 640px;
`;

const HeroTitle = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h1};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.6rem 0 0;
  line-height: 1.1;
  em {
    font-style: italic;
    color: ${({ theme }) => theme.colors.sunriseOrange};
  }
`;

const HeroSub = styled.p`
  margin-top: 1.25rem;
  font-size: clamp(1.05rem, 1.3vw, 1.2rem);
  color: ${({ theme }) => theme.colors.inkSoft};
  max-width: 50ch;
  line-height: 1.6;
`;

const HeroActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 2rem;
`;

/* ───── Trust bar ───── */

const TrustBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2rem 3rem;
  padding: ${({ theme }) => theme.space[4]} 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

const TrustItem = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.9rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.inkSoft};
  svg {
    flex-shrink: 0;
    color: ${({ theme }) => theme.colors.foundationGreen};
  }
`;

/* ───── Sections ───── */

const SectionWrap = styled.section<{ $soft?: boolean }>`
  padding: ${({ theme }) => theme.space.section} 0;
  background: ${({ $soft, theme }) => ($soft ? theme.colors.bgSoft : "transparent")};
`;

const SectionHead = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 2rem;
  flex-wrap: wrap;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.4rem 0 0;
`;

const CategoryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
  ${media.md} {
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  }
`;

/* ───── Impact banner ───── */

const ImpactBanner = styled.section`
  padding: ${({ theme }) => theme.space[8]} 0;
  background: ${({ theme }) => theme.gradients.trust};
  color: #fff;
  text-align: center;
`;

const ImpactTitle = styled.h2`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  margin: 0 0 0.5rem;
`;

const ImpactSub = styled.p`
  color: rgba(255, 255, 255, 0.75);
  max-width: 56ch;
  margin: 0 auto 2rem;
  font-size: 1.05rem;
  line-height: 1.6;
`;

const ImpactStats = styled.div`
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 2rem 3.5rem;
  margin-bottom: 2rem;
`;

const Stat = styled.div`
  strong {
    display: block;
    font-family: ${({ theme }) => theme.font.heading};
    font-size: 2.2rem;
    color: ${({ theme }) => theme.colors.hopeGold};
  }
  span {
    font-size: 0.85rem;
    color: rgba(255, 255, 255, 0.65);
  }
`;

/* ───── Search Bar ───── */

const SearchWrap = styled.div`
  max-width: 560px;
  margin: -28px auto 0;
  position: relative;
  z-index: 2;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 16px 20px 16px 52px;
  border-radius: ${({ theme }) => theme.radius.pill};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  box-shadow: ${({ theme }) => theme.shadow.lift};
  font-size: 1rem;
  color: ${({ theme }) => theme.colors.ink};
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
  &:focus {
    border-color: ${({ theme }) => theme.colors.trustBlue};
    box-shadow: 0 18px 50px rgba(16, 61, 122, 0.12);
  }
  &::placeholder {
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const SearchIcon = styled.div`
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  color: ${({ theme }) => theme.colors.inkMuted};
  pointer-events: none;
`;

/* ───── Empty state ───── */

const EmptyBlock = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 4rem 2rem;
  border-radius: ${({ theme }) => theme.radius.lg};
  border: 2px dashed ${({ theme }) => theme.colors.border};
  background: ${({ theme }) => theme.colors.bgSoft};
`;

const EmptyIcon = styled.div`
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: ${({ theme }) => theme.gradients.dawn};
  display: grid;
  place-items: center;
  margin-bottom: 1rem;
  color: ${({ theme }) => theme.colors.sunriseOrange};
`;

const EmptyTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.ink};
  margin: 0 0 0.5rem;
`;

const EmptySub = styled.p`
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  max-width: 40ch;
  margin: 0;
`;

/* ───── Categories (static — these are the browsing categories, not products) ───── */

const CATEGORIES = [
  { slug: "agriculture", name: "Agriculture & Farming", icon: "🌾", color: "#F0FDF4" },
  { slug: "food", name: "Food & Natural", icon: "🍯", color: "#FEF3C7" },
  { slug: "clothing", name: "Clothing", icon: "👕", color: "#EFF6FF" },
  { slug: "home-living", name: "Home & Living", icon: "🏠", color: "#FDF2F8" },
  { slug: "health", name: "Health & Care", icon: "💚", color: "#ECFDF5" },
  { slug: "tech", name: "Tech Accessories", icon: "📱", color: "#F0F4FF" },
  { slug: "local-business", name: "Local Business", icon: "🤝", color: "#FFF7ED" },
  { slug: "handmade", name: "Handmade", icon: "🎨", color: "#FAF5FF" },
];

/* ───── Page ───── */

export default function MarketplacePage() {
  return (
    <>
      <Navbar />
      <main>
        {/* Hero */}
        <Hero>
          <HeroGlow />
          <Container $wide>
            <HeroCopy>
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                <SectionLabel>Marketplace</SectionLabel>
              </motion.div>
              <HeroTitle>
                Shop with <em>purpose</em>,<br />
                change a life
              </HeroTitle>
              <HeroSub>
                Every purchase supports Sarah&rsquo;s Foundation&rsquo;s mission to provide
                hope, shelter, and education to vulnerable children in Uganda.
                Quality products from local farmers, artisans, and trusted suppliers.
              </HeroSub>
              <HeroActions>
                <Button href="#products" variant="primary">
                  Browse Products →
                </Button>
                <Button href="#categories" variant="secondary">
                  Shop by Category
                </Button>
              </HeroActions>
            </HeroCopy>
          </Container>
        </Hero>

        {/* Search */}
        <Container>
          <SearchWrap>
            <SearchIcon>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
              </svg>
            </SearchIcon>
            <SearchInput type="search" placeholder="Search products, categories, or suppliers..." />
          </SearchWrap>
        </Container>

        {/* Trust Bar */}
        <Container>
          <TrustBar>
            <TrustItem>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 2l6 2.4v4.2c0 4-2.6 7-6 8.4-3.4-1.4-6-4.4-6-8.4V4.4L10 2Z" stroke="currentColor" strokeWidth="1.3" /><path d="M7.2 9.8l1.9 1.9 3.7-3.9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Secure Checkout
            </TrustItem>
            <TrustItem>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 000-7.78z" /></svg>
              Every Purchase Gives Back
            </TrustItem>
            <TrustItem>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="1" y="3" width="15" height="13" rx="2" /><path d="M16 8h4l3 3v5h-7V8zM5 21a2 2 0 100-4 2 2 0 000 4zM19 21a2 2 0 100-4 2 2 0 000 4z" /></svg>
              Worldwide Delivery
            </TrustItem>
            <TrustItem>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 3h18v18H3zM12 8v4l3 3" /></svg>
              Track Your Order
            </TrustItem>
          </TrustBar>
        </Container>

        {/* Categories */}
        <SectionWrap id="categories">
          <Container>
            <SectionHead>
              <div>
                <SectionLabel>Browse</SectionLabel>
                <SectionTitle>Shop by Category</SectionTitle>
              </div>
            </SectionHead>
            <CategoryGrid>
              {CATEGORIES.map((c) => (
                <CategoryCard key={c.slug} {...c} productCount={0} />
              ))}
            </CategoryGrid>
          </Container>
        </SectionWrap>

        {/* Products — empty until admin adds them */}
        <SectionWrap $soft id="products">
          <Container>
            <SectionHead>
              <div>
                <SectionLabel>Featured</SectionLabel>
                <SectionTitle>Products</SectionTitle>
              </div>
            </SectionHead>
            <EmptyBlock>
              <EmptyIcon>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
              </EmptyIcon>
              <EmptyTitle>Products coming soon</EmptyTitle>
              <EmptySub>
                We&rsquo;re curating quality products from local Ugandan farmers, artisans, and suppliers. Check back soon!
              </EmptySub>
            </EmptyBlock>
          </Container>
        </SectionWrap>

        {/* Impact Banner */}
        <ImpactBanner>
          <Container>
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <SectionLabel $onDark>Impact</SectionLabel>
              <ImpactTitle>Your Purchase Makes a Difference</ImpactTitle>
              <ImpactSub>
                A portion of every marketplace sale goes directly to Sarah&rsquo;s Foundation,
                funding shelter, meals, education, and care for children in need.
              </ImpactSub>
              <ImpactStats>
                <Stat><strong>30+</strong><span>Children in care</span></Stat>
                <Stat><strong>100%</strong><span>Transparent allocation</span></Stat>
                <Stat><strong>$0</strong><span>Admin fees on donations</span></Stat>
              </ImpactStats>
              <Button href="/#sponsor" variant="light">
                Learn About Our Mission
              </Button>
            </motion.div>
          </Container>
        </ImpactBanner>
      </main>
      <Footer />
    </>
  );
}
