"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { motion } from "framer-motion";
import { media } from "@/styles/theme";

const Card = styled(motion.article)`
  position: relative;
  border-radius: ${({ theme }) => theme.radius.card};
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  overflow: hidden;
  transition: box-shadow 0.3s ${({ theme }) => theme.ease.out},
    border-color 0.3s ${({ theme }) => theme.ease.out};
  &:hover {
    box-shadow: ${({ theme }) => theme.shadow.lift};
    border-color: ${({ theme }) => theme.colors.borderStrong};
  }
`;

const ImageWrap = styled.div`
  position: relative;
  aspect-ratio: 4 / 3;
  background: ${({ theme }) => theme.colors.bgSoft};
  overflow: hidden;
`;

const Img = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.5s ${({ theme }) => theme.ease.out};
  ${Card}:hover & {
    transform: scale(1.05);
  }
`;

const Placeholder = styled.div`
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: ${({ theme }) => theme.colors.inkMuted};
  font-size: 2.5rem;
`;

const SaleBadge = styled.span`
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: #DC2626;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const Body = styled.div`
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Category = styled.span`
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.sunriseOrange};
`;

const Name = styled.h3`
  margin: 0;
  font-family: ${({ theme }) => theme.font.body};
  font-size: 1rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.ink};
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const PriceRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 4px;
`;

const Price = styled.span`
  font-size: 1.15rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.ink};
  font-variant-numeric: tabular-nums;
`;

const OldPrice = styled.span`
  font-size: 0.9rem;
  color: #9CA3AF;
  text-decoration: line-through;
  font-variant-numeric: tabular-nums;
`;

const StockLabel = styled.span<{ $low?: boolean; $out?: boolean }>`
  font-size: 0.75rem;
  font-weight: 500;
  color: ${({ $out, $low }) =>
    $out ? "#9CA3AF" : $low ? "#F59E0B" : "#16A34A"};
`;

const Link = styled(NextLink)`
  text-decoration: none;
  color: inherit;
  display: block;
`;

export type ProductCardProps = {
  slug: string;
  name: string;
  image?: string | null;
  category?: string;
  price: number;
  comparePrice?: number | null;
  currency?: string;
  stockStatus?: "in_stock" | "low_stock" | "out_of_stock";
  onSale?: boolean;
};

export function ProductCard({
  slug,
  name,
  image,
  category,
  price,
  comparePrice,
  currency = "USD",
  stockStatus = "in_stock",
  onSale,
}: ProductCardProps) {
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);

  return (
    <Link href={`/marketplace/${slug}`}>
      <Card
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <ImageWrap>
          {image ? (
            <Img src={image} alt={name} loading="lazy" />
          ) : (
            <Placeholder aria-hidden>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
                <rect x="2" y="7" width="20" height="14" rx="2" />
                <path d="M16 7V5a4 4 0 00-8 0v2" />
              </svg>
            </Placeholder>
          )}
          {onSale && <SaleBadge>Sale</SaleBadge>}
        </ImageWrap>
        <Body>
          {category && <Category>{category}</Category>}
          <Name>{name}</Name>
          <PriceRow>
            <Price>{fmt(price)}</Price>
            {comparePrice && comparePrice > price && (
              <OldPrice>{fmt(comparePrice)}</OldPrice>
            )}
          </PriceRow>
          <StockLabel
            $low={stockStatus === "low_stock"}
            $out={stockStatus === "out_of_stock"}
          >
            {stockStatus === "in_stock"
              ? "In stock"
              : stockStatus === "low_stock"
                ? "Low stock"
                : "Out of stock"}
          </StockLabel>
        </Body>
      </Card>
    </Link>
  );
}
