"use client";

import Link from "next/link";
import styled from "styled-components";
import { Badge, Card } from "@/components/admin-mobile";
import { usePartner } from "@/components/partner/PartnerShell";
import { Items, Muted, Page, REPORT_LABEL, Row, Title, day, month } from "@/components/partner/kit";

const Open = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 4px;
  font-size: 15px;
  font-weight: 600;
  color: var(--am-brand-600);
`;

export default function Reports() {
  const { data } = usePartner();
  return (
    <Page>
      <div>
        <Title>Monthly reports</Title>
        <Muted>Send one report for each month. It takes about ten minutes.</Muted>
      </div>
      <Card padding="md">
        <Items>
          {data.periods.map(({ period, due_on }) => {
            const report = data.reports.find((r) => r.period === period);
            const late = data.overdue.includes(period);
            const editable = !report || report.status === "draft" || report.status === "changes_requested";
            const label = report ? REPORT_LABEL[report.status] : REPORT_LABEL.draft;
            return (
              <li key={period}>
                <div>
                  <strong>{month(period)}</strong>
                  <small>
                    {report?.submitted_at && !editable ? `Sent ${day(report.submitted_at)}` : `Due ${day(due_on)}`}
                  </small>
                </div>
                <Row>
                  {late && <Badge tone="danger">Late</Badge>}
                  {(!late || report?.status === "changes_requested") && <Badge tone={label.tone}>{label.label}</Badge>}
                  <Open href={`/partner/reports/${period}`} aria-label={`${editable ? "Fill in" : "View"} ${month(period)}`}>
                    {editable ? (report ? "Continue" : "Start") : "View"}
                  </Open>
                </Row>
              </li>
            );
          })}
        </Items>
      </Card>
    </Page>
  );
}
