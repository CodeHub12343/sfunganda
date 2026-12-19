"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { motion } from "framer-motion";

const Card = styled(motion(NextLink))`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-decoration: none;
  color: inherit;
  padding: 24px 16px;
  border-radius: ${({ theme }) => theme.radius.card};
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  transition: box-shadow 0.3s ${({ theme }) => theme.ease.out},
    border-color 0.3s ${({ theme }) => theme.ease.out},
    transform 0.3s ${({ theme }) => theme.ease.out};
  &:hover {
    box-shadow: ${({ theme }) => theme.shadow.soft};
    border-color: ${({ theme }) => theme.colors.borderStrong};
    transform: translateY(-4px);
  }
`;

const IconWrap = styled.div<{ $color?: string }>`
  width: 56px;
  height: 56px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  background: ${({ $color }) => $color ?? "#F0F4FF"};
  font-size: 1.6rem;
`;

const Label = styled.span`
  font-size: 0.9rem;
  font-weight: 600;
  text-align: center;
  color: ${({ theme }) => theme.colors.ink};
`;

const Count = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

export type CategoryCardProps = {
  slug: string;
  name: string;
  icon: string;
  color?: string;
  productCount?: number;
};

export function CategoryCard({ slug, name, icon, color, productCount }: CategoryCardProps) {
  return (
    <Card
      href={`/marketplace/category/${slug}`}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35 }}
    >
      <IconWrap $color={color}>{icon}</IconWrap>
      <Label>{name}</Label>
      {productCount !== undefined && (
        <Count>
          {productCount} {productCount === 1 ? "product" : "products"}
        </Count>
      )}
    </Card>
  );
}
