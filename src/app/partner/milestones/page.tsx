"use client";

import { useState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/admin-mobile";
import { usePartner } from "@/components/partner/PartnerShell";
import {
  H2,
  Label,
  MILESTONE_LABEL,
  Muted,
  Page,
  Row,
  Stack,
  Text,
  Title,
  day,
  type Milestone,
} from "@/components/partner/kit";

export default function Milestones() {
  const { data } = usePartner();
  return (
    <Page>
      <div>
        <Title>Milestones</Title>
        <Muted>The steps agreed for your project. The foundation confirms each one when it is done.</Muted>
      </div>
      {data.milestones.length === 0 && (
        <EmptyState title="No milestones yet" description="The foundation will add them here." />
      )}
      {data.milestones.map((m) => (
        <One key={m.id} m={m} />
      ))}
    </Page>
  );
}

function One({ m }: { m: Milestone }) {
  const { act, busy } = usePartner();
  const [note, setNote] = useState(m.partner_note);
  const update = (status: "in_progress" | "ready", done: string) =>
    act(`${m.id}${status}`, `/milestones/${m.id}`, "PUT", { status, note }, done);
  const label = MILESTONE_LABEL[m.status];
  return (
    <Card padding="md">
      <H2>
        {m.title} <Badge tone={label.tone}>{label.label}</Badge>
      </H2>
      <Stack>
        {m.due_on && m.status !== "done" && <Muted>Planned for {day(m.due_on)}</Muted>}
        {m.done_at && <Muted>Confirmed {day(m.done_at)}</Muted>}
        {m.detail && <Text>{m.detail}</Text>}
        {m.staff_note && <Text>From the foundation: {m.staff_note}</Text>}
        {m.status !== "done" && (
          <>
            <Label>
              How is it going? (optional)
              <textarea maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Label>
            <Row>
              {m.status !== "ready" && (
                <Button loading={busy === `${m.id}ready`} onClick={() => update("ready", "Sent to be checked")}>
                  Ready to check
                </Button>
              )}
              <Button
                variant="secondary"
                loading={busy === `${m.id}in_progress`}
                onClick={() => update("in_progress", "Progress saved")}
              >
                {m.status === "planned" ? "We have started" : m.status === "ready" ? "Not ready yet" : "Save note"}
              </Button>
            </Row>
          </>
        )}
      </Stack>
    </Card>
  );
}
