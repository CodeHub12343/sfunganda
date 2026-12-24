"use client";

import { useState } from "react";
import styled from "styled-components";
import { Figures, costsOf, incomeOf, money, month, type Report } from "./kit";

// Income beside costs, one pair of bars per month that has been sent.

const SERIES = [
  { key: "income", label: "Money in", color: "#1f5aa6" },
  { key: "costs", label: "Money out", color: "#d9730d" },
] as const;

const Legend = styled.div`
  display: flex;
  gap: 16px;
  font-size: 13px;
  color: var(--am-ink-muted);
  span::before {
    content: "";
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 3px;
    background: var(--c);
  }
`;
const Plot = styled.div`
  display: flex;
  gap: 4px;
  height: 180px;
  margin-top: 14px;
`;
const Group = styled.button<{ $on: boolean }>`
  flex: 1 1 0;
  max-width: 110px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px 2px 0;
  border: 0;
  border-radius: 8px;
  background: ${({ $on }) => ($on ? "var(--am-brand-50)" : "transparent")};
  font: inherit;
  font-size: 12.5px;
  color: var(--am-ink-muted);
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid var(--am-brand-600);
  }
  > div {
    flex: 1;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 2px;
    border-bottom: 1px solid var(--am-border-strong);
  }
  i {
    width: 34%;
    max-width: 22px;
    min-height: 2px;
    border-radius: 4px 4px 0 0;
  }
  > span {
    padding-bottom: 6px;
  }
`;
const Reading = styled.p`
  margin: 10px 0 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--am-ink);
`;
const Table = styled.details`
  margin-top: 10px;
  font-size: 14px;
  summary {
    padding: 8px 0;
    color: var(--am-brand-600);
    cursor: pointer;
  }
`;

export function IncomeChart({ reports, currency }: { reports: Report[]; currency: string }) {
  const rows = reports
    .filter((r) => r.status === "submitted" || r.status === "approved")
    .slice(0, 6)
    .reverse()
    .map((r) => ({ period: r.period, income: incomeOf(r.data), costs: costsOf(r.data) }));
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = rows.find((r) => r.period === picked) ?? rows.at(-1);
  if (!chosen) return null;
  const top = Math.max(1, ...rows.flatMap((r) => [r.income, r.costs]));
  const left = chosen.income - chosen.costs;

  return (
    <div>
      <Legend>
        {SERIES.map((s) => (
          <span key={s.key} style={{ "--c": s.color } as React.CSSProperties}>
            {s.label}
          </span>
        ))}
      </Legend>
      <Plot role="group" aria-label="Money in and out by month">
        {rows.map((r) => (
          <Group
            key={r.period}
            type="button"
            $on={r === chosen}
            aria-pressed={r === chosen}
            aria-label={`${month(r.period)}: in ${money(r.income, currency)}, out ${money(r.costs, currency)}`}
            onClick={() => setPicked(r.period)}
            onMouseEnter={() => setPicked(r.period)}
            onFocus={() => setPicked(r.period)}
          >
            <div>
              {SERIES.map((s) => (
                <i key={s.key} style={{ height: `${(r[s.key] / top) * 100}%`, background: s.color }} />
              ))}
            </div>
            <span>{month(r.period, "short")}</span>
          </Group>
        ))}
      </Plot>
      <Reading aria-live="polite">
        <strong>{month(chosen.period)}:</strong> {money(chosen.income, currency)} in, {money(chosen.costs, currency)} out.{" "}
        {left >= 0 ? `${money(left, currency)} left over.` : `${money(-left, currency)} short.`}
      </Reading>
      <Table>
        <summary>See the numbers</summary>
        <Figures>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">In</th>
              <th scope="col">Out</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.period}>
                <th scope="row">{month(r.period)}</th>
                <td>{money(r.income, currency)}</td>
                <td>{money(r.costs, currency)}</td>
              </tr>
            ))}
          </tbody>
        </Figures>
      </Table>
    </div>
  );
}
