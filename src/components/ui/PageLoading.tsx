"use client";

import styled, { keyframes } from "styled-components";

// Shown while the next page is being prepared, so a tap always gets an answer.
const turn = keyframes`
  to { transform: rotate(360deg); }
`;

const Wrap = styled.div`
  min-height: 70vh;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 1rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const Ring = styled.span`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 4px solid ${({ theme }) => theme.colors.border};
  border-top-color: ${({ theme }) => theme.colors.sunriseOrange};
  animation: ${turn} 0.9s linear infinite;
`;

export function PageLoading() {
  return (
    <Wrap role="status">
      <Ring aria-hidden />
      <span>Loading…</span>
    </Wrap>
  );
}
