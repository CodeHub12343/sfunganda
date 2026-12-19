"use client";

import { use, useState } from "react";
import styled from "styled-components";
import NextLink from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { media } from "@/styles/theme";

const Page = styled.div`
  padding: clamp(120px, 14vh, 160px) 0 ${({ theme }) => theme.space[12]};
`;

const Head = styled.div`
  margin-bottom: 2rem;
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.font.heading};
  font-size: ${({ theme }) => theme.type.h3};
  color: ${({ theme }) => theme.colors.trustBlue};
  margin: 0.4rem 0 0.5rem;
`;

const Desc = styled.p`
  color: ${({ theme }) => theme.colors.inkMuted};
  max-width: 60ch;
  margin: 0;
`;

const Layout = styled.div`
  display: grid;
  gap: 2rem;
  ${media.lg} {
    grid-template-columns: 240px 1fr;
    gap: 2.5rem;
  }
`;

const Sidebar = styled.aside`
  display: flex;
  flex-direction: column;
  gap: 24px;
  ${media.belowLg} {
    display: none;
  }
`;

const FilterGroup = styled.div`
  h3 {
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.inkMuted};
    margin: 0 0 12px;
  }
`;

const FilterList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const FilterLink = styled(NextLink)<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-radius: 8px;
  background: ${({ $active }) => ($active ? "#EFF6FF" : "transparent")};
  color: ${({ theme, $active }) => ($active ? theme.colors.trustBlue : theme.colors.ink)};
  font-size: 0.9rem;
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  text-decoration: none;
  transition: background 0.15s;
  &:hover {
    background: ${({ $active }) => ($active ? "#EFF6FF" : "#F8FAFC")};
  }
`;

const PriceRange = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

const PriceInput = styled.input`
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.85rem;
  color: ${({ theme }) => theme.colors.ink};
  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.trustBlue};
  }
`;

const Main = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const ToolBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
`;

const ResultCount = styled.span`
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const SortSelect = styled.select`
  padding: 8px 14px;
  border-radius: ${({ theme }) => theme.radius.pill};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  font-size: 0.85rem;
  color: ${({ theme }) => theme.colors.ink};
  cursor: pointer;
  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.trustBlue};
  }
`;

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

const CATEGORIES: Record<string, { name: string; desc: string }> = {
  agriculture: { name: "Agriculture & Farming", desc: "Coffee, produce, seeds, and farming supplies from Ugandan farmers." },
  food: { name: "Food & Natural Products", desc: "Locally produced foods, packaged goods, and specialty items." },
  clothing: { name: "Clothing & Accessories", desc: "Clothing, shoes, bags, and accessories." },
  "home-living": { name: "Home & Living", desc: "Household products, furniture, and home accessories." },
  health: { name: "Health & Personal Care", desc: "Personal care, beauty products, and wellness items." },
  tech: { name: "Tech Accessories", desc: "Electronics, mobile, and computer accessories." },
  "local-business": { name: "Local Business Products", desc: "Products from Ugandan entrepreneurs and local manufacturers." },
  handmade: { name: "Handmade", desc: "Hand-crafted products made with care and tradition." },
  all: { name: "All Products", desc: "Browse our complete marketplace catalogue." },
};

export default function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [sort, setSort] = useState("featured");
  const cat = CATEGORIES[slug] ?? CATEGORIES.all;

  return (
    <>
      <Navbar />
      <main>
        <Page>
          <Container>
            <Head>
              <SectionLabel>Marketplace</SectionLabel>
              <Title>{cat.name}</Title>
              <Desc>{cat.desc}</Desc>
            </Head>

            <Layout>
              <Sidebar>
                <FilterGroup>
                  <h3>Categories</h3>
                  <FilterList>
                    {Object.entries(CATEGORIES).map(([key, val]) => (
                      <FilterLink key={key} href={`/marketplace/category/${key}`} $active={key === slug}>
                        {val.name}
                      </FilterLink>
                    ))}
                  </FilterList>
                </FilterGroup>

                <FilterGroup>
                  <h3>Price Range</h3>
                  <PriceRange>
                    <PriceInput type="number" placeholder="Min" min={0} />
                    <span style={{ color: "#9CA3AF" }}>—</span>
                    <PriceInput type="number" placeholder="Max" min={0} />
                  </PriceRange>
                </FilterGroup>
              </Sidebar>

              <Main>
                <ToolBar>
                  <ResultCount>0 products</ResultCount>
                  <SortSelect value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="featured">Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="newest">Newest</option>
                    <option value="name">Name A-Z</option>
                  </SortSelect>
                </ToolBar>
                <EmptyBlock>
                  <EmptyIcon>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
                  </EmptyIcon>
                  <EmptyTitle>No products yet</EmptyTitle>
                  <EmptySub>
                    Products will appear here once added by an administrator.
                  </EmptySub>
                </EmptyBlock>
              </Main>
            </Layout>
          </Container>
        </Page>
      </main>
      <Footer />
    </>
  );
}
