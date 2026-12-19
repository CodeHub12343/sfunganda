"use client";

import NextLink from "next/link";
import styled from "styled-components";
import { motion, AnimatePresence } from "framer-motion";
import { useCart } from "./CartContext";

const Wrap = styled(NextLink)`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: ${({ theme }) => theme.radius.pill};
  color: ${({ theme }) => theme.colors.inkSoft};
  text-decoration: none;
  transition: color 0.2s, background 0.2s;
  &:hover {
    color: ${({ theme }) => theme.colors.trustBlue};
    background: rgba(16, 61, 122, 0.06);
  }
`;

const Badge = styled(motion.span)`
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: ${({ theme }) => theme.gradients.sunrise};
  color: #fff;
  font-size: 0.65rem;
  font-weight: 700;
  display: grid;
  place-items: center;
  line-height: 1;
  pointer-events: none;
`;

export function CartIcon() {
  const { count } = useCart();
  return (
    <Wrap href="/marketplace/cart" aria-label={`Shopping cart, ${count} items`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="21" r="1" />
        <circle cx="20" cy="21" r="1" />
        <path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6" />
      </svg>
      <AnimatePresence>
        {count > 0 && (
          <Badge
            key="badge"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 25 }}
          >
            {count > 99 ? "99+" : count}
          </Badge>
        )}
      </AnimatePresence>
    </Wrap>
  );
}
