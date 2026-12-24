"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { motion } from "framer-motion";
import { STOCK_TEXT, price, type ShopCard } from "./shop";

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
  padding: 14px 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Category = styled.span`
  font-size: 0.8rem;
  font-weight: 600;
  color: #A85708;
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
  flex-wrap: wrap;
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
  color: ${({ theme }) => theme.colors.inkMuted};
  text-decoration: line-through;
  font-variant-numeric: tabular-nums;
`;

const StockLabel = styled.span<{ $low?: boolean; $out?: boolean }>`
  font-size: 0.8rem;
  font-weight: 600;
  color: ${({ $out, $low }) => ($out ? "#6B7280" : $low ? "#B45309" : "#15803D")};
`;

const Link = styled(NextLink)`
  text-decoration: none;
  color: inherit;
  display: block;
  min-width: 0;
  border-radius: ${({ theme }) => theme.radius.card};
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 3px;
  }
`;

export function ProductCard({ product: p }: { product: ShopCard }) {
  return (
    <Link href={`/marketplace/${p.slug}`}>
      <Card
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <ImageWrap>
          {p.image ? <Img src={p.image} alt="" loading="lazy" /> : <Placeholder aria-hidden>📦</Placeholder>}
          {p.was_cents !== null && <SaleBadge>Sale</SaleBadge>}
        </ImageWrap>
        <Body>
          {p.category && <Category>{p.category.name}</Category>}
          <Name>{p.name}</Name>
          <PriceRow>
            <Price>{price(p.price_cents, p.currency)}</Price>
            {p.was_cents !== null && (
              <OldPrice aria-label={`Was ${price(p.was_cents, p.currency)}`}>{price(p.was_cents, p.currency)}</OldPrice>
            )}
          </PriceRow>
          <StockLabel $low={p.stock_status === "low_stock"} $out={p.stock_status === "out_of_stock"}>
            {STOCK_TEXT[p.stock_status]}
          </StockLabel>
        </Body>
      </Card>
    </Link>
  );
}
