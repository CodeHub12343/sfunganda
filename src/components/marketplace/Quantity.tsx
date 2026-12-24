"use client";

import styled from "styled-components";

const Root = styled.div`
  display: inline-flex;
  align-items: center;
  border: 1.5px solid ${({ theme }) => theme.colors.borderStrong};
  border-radius: 16px;
  overflow: hidden;
  button {
    width: 46px;
    height: 48px;
    border: 0;
    background: ${({ theme }) => theme.colors.bgSoft};
    color: ${({ theme }) => theme.colors.ink};
    font-size: 1.25rem;
    cursor: pointer;
    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    &:focus-visible {
      outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
      outline-offset: -3px;
    }
  }
  output {
    min-width: 44px;
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
`;

export function Quantity({ value, max = 999, onChange, name }: { value: number; max?: number; onChange: (n: number) => void; name: string }) {
  return (
    <Root role="group" aria-label={`Quantity of ${name}`}>
      <button type="button" aria-label="One less" disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
      <output>{value}</output>
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </Root>
  );
}
