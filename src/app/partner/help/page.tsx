"use client";

import { useState } from "react";
import { Badge, Button, Card } from "@/components/admin-mobile";
import { usePartner } from "@/components/partner/PartnerShell";
import {
  Conversation,
  H2,
  Label,
  Muted,
  Page,
  REQUEST_LABEL,
  Stack,
  Title,
  type HelpRequest,
  type RequestKind,
} from "@/components/partner/kit";

export default function Help() {
  const { data, act, busy } = usePartner();
  const [writing, setWriting] = useState(false);
  const [kind, setKind] = useState<RequestKind>("question");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const open = writing || data.requests.length === 0;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (await act("request", "/requests", "POST", { kind, subject, message }, "Sent to the foundation")) {
      setSubject("");
      setMessage("");
      setKind("question");
      setWriting(false);
    }
  }

  return (
    <Page>
      <div>
        <Title>Help and messages</Title>
        <Muted>Ask the foundation for help, or just ask a question.</Muted>
      </div>
      {open ? (
        <Card padding="md">
          <form onSubmit={send}>
            <Stack>
              <Label>
                What do you need?
                <select value={kind} onChange={(e) => setKind(e.target.value as RequestKind)}>
                  {Object.entries(REQUEST_LABEL).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
                {kind === "urgent" && (
                  <small>If a child is in danger now, call your local emergency services first.</small>
                )}
              </Label>
              <Label>
                Subject
                <input required maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} />
              </Label>
              <Label>
                Message
                <textarea required maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} />
              </Label>
              <Button type="submit" fullWidth loading={busy === "request"}>
                Send
              </Button>
              {data.requests.length > 0 && (
                <Button type="button" variant="ghost" onClick={() => setWriting(false)}>
                  Cancel
                </Button>
              )}
            </Stack>
          </form>
        </Card>
      ) : (
        <Button fullWidth onClick={() => setWriting(true)}>
          New message
        </Button>
      )}
      {data.requests.map((r) => (
        <Thread key={r.id} r={r} />
      ))}
    </Page>
  );
}

function Thread({ r }: { r: HelpRequest }) {
  const { act, busy } = usePartner();
  const [text, setText] = useState("");
  return (
    <Card padding="md">
      <H2>
        {r.subject}
        <Badge tone={r.closed ? "neutral" : r.kind === "urgent" ? "danger" : "info"}>
          {r.closed ? "Closed" : REQUEST_LABEL[r.kind]}
        </Badge>
      </H2>
      <Stack>
        <Conversation request={r} side="partner" />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(r.id, `/requests/${r.id}/replies`, "POST", { message: text }, "Reply sent")) setText("");
          }}
        >
          <Stack>
            <Label>
              {r.closed ? "Reply to open this again" : "Reply"}
              <textarea required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
            </Label>
            <div>
              <Button type="submit" variant="secondary" loading={busy === r.id} disabled={!text.trim()}>
                Send reply
              </Button>
            </div>
          </Stack>
        </form>
      </Stack>
    </Card>
  );
}
