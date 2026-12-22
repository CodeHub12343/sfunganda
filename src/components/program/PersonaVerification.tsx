"use client";

import styled, { css, keyframes } from "styled-components";
import { Button } from "@/components/ui/Button";

// Identity verification is performed by Persona, not by this UI. The component
// only reflects a state the server has recorded against a real Persona inquiry
// and launches the hosted flow. It can never move someone to "verified" on its
// own — there is deliberately no client-side path to that state.
export type PersonaState =
  | "unconfigured"
  | "not_started"
  | "pending"
  | "processing"
  | "verified"
  | "failed"
  | "expired";

const spin = keyframes`to { transform: rotate(360deg); }`;

const Panel = styled.section<{ $state: PersonaState }>`
  border-radius: ${({ theme }) => theme.radius.md};
  border: 1.5px solid;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;

  ${({ $state, theme }) => {
    if ($state === "verified")
      return css`
        background: #f0fdf4;
        border-color: #bbf7d0;
      `;
    if ($state === "failed" || $state === "expired")
      return css`
        background: #fef2f2;
        border-color: #fecaca;
      `;
    if ($state === "unconfigured")
      return css`
        background: ${theme.colors.bgSoft};
        border-color: ${theme.colors.border};
      `;
    return css`
      background: #fffbeb;
      border-color: #fde68a;
    `;
  }}
`;

const Head = styled.div`
  display: flex;
  gap: 1rem;
  align-items: flex-start;
`;

const Badge = styled.div<{ $state: PersonaState }>`
  flex-shrink: 0;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #fff;
  box-shadow: ${({ theme }) => theme.shadow.ring};

  ${({ $state, theme }) => {
    if ($state === "verified")
      return css`
        color: #15803d;
      `;
    if ($state === "failed" || $state === "expired")
      return css`
        color: #b91c1c;
      `;
    if ($state === "unconfigured")
      return css`
        color: ${theme.colors.inkMuted};
      `;
    return css`
      color: #b45309;
    `;
  }}

  svg.spin {
    animation: ${spin} 0.9s linear infinite;
  }
`;

const Copy = styled.div`
  flex: 1;
  min-width: 0;

  h3 {
    margin: 0 0 0.3rem;
    font-size: 1.05rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.ink};
  }
  p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Meta = styled.dl`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.75rem;
  margin: 0;
  padding-top: 0.25rem;
  border-top: 1px solid rgba(16, 61, 122, 0.08);

  dt {
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.inkMuted};
    margin-bottom: 3px;
  }
  dd {
    margin: 0;
    font-size: 0.86rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.ink};
    word-break: break-all;
  }
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
`;

const Fineprint = styled.p`
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const COPY: Record<PersonaState, { title: string; body: string }> = {
  unconfigured: {
    title: "Identity verification not yet available",
    body:
      "Persona identity verification has not been configured for this environment yet. You can still complete and save your application as a draft — verification will be required before it can be submitted for review.",
  },
  not_started: {
    title: "Verify your identity with Persona",
    body:
      "The authorised representative must verify their identity before an application can be reviewed. Persona will ask for a government-issued ID and a short selfie check. It usually takes two or three minutes.",
  },
  pending: {
    title: "Verification in progress",
    body:
      "You have started a Persona check but have not finished it. Reopen the flow to complete the remaining steps.",
  },
  processing: {
    title: "Persona is reviewing your documents",
    body:
      "Your check has been submitted and is being processed. This normally completes within a few minutes, and we will email you as soon as the result arrives.",
  },
  verified: {
    title: "Identity verified",
    body:
      "Persona has confirmed the authorised representative's identity. This verification is recorded against your application.",
  },
  failed: {
    title: "Verification was not successful",
    body:
      "Persona could not confirm the representative's identity from the documents provided. This is often a photo quality or expiry issue rather than a problem with the ID itself. You can start a new check.",
  },
  expired: {
    title: "Verification session expired",
    body:
      "The Persona session timed out before it was completed. Starting a new check will not affect the rest of your application.",
  },
};

function Glyph({ state }: { state: PersonaState }) {
  if (state === "verified")
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    );
  if (state === "failed" || state === "expired")
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M15 9l-6 6M9 9l6 6" />
      </svg>
    );
  if (state === "processing")
    return (
      <svg className="spin" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M21 12a9 9 0 1 1-6.22-8.56" />
      </svg>
    );
  if (state === "unconfigured")
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 16v-4M12 8h.01" />
      </svg>
    );
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="M15 9h3M15 13h3M5.5 17c.7-1.7 2-2.5 3.5-2.5s2.8.8 3.5 2.5" />
    </svg>
  );
}

export function PersonaVerification({
  state,
  inquiryId,
  checkedAt,
  onStart,
  busy,
}: {
  state: PersonaState;
  /** The Persona inquiry reference, once one exists. */
  inquiryId?: string;
  checkedAt?: string;
  onStart?: () => void;
  busy?: boolean;
}) {
  const copy = COPY[state];
  const canStart = state === "not_started" || state === "failed" || state === "expired";
  const canResume = state === "pending";

  return (
    <Panel $state={state}>
      <Head>
        <Badge $state={state}>
          <Glyph state={state} />
        </Badge>
        <Copy>
          <h3>{copy.title}</h3>
          <p>{copy.body}</p>
        </Copy>
      </Head>

      {(inquiryId || checkedAt) && (
        <Meta>
          {inquiryId && (
            <div>
              <dt>Persona reference</dt>
              <dd>{inquiryId}</dd>
            </div>
          )}
          {checkedAt && (
            <div>
              <dt>Last updated</dt>
              <dd>{checkedAt}</dd>
            </div>
          )}
        </Meta>
      )}

      {(canStart || canResume) && onStart && (
        <Actions>
          <Button onClick={onStart} variant="primary" loading={busy}>
            {canResume
              ? "Resume verification"
              : state === "not_started"
                ? "Start identity verification"
                : "Start a new check"}
          </Button>
        </Actions>
      )}

      {state !== "unconfigured" && (
        <Fineprint>
          Persona handles the document capture and checks directly. Sarah&rsquo;s Foundation
          receives only the verification result and a reference number — we never store
          your identity documents.
        </Fineprint>
      )}
    </Panel>
  );
}
