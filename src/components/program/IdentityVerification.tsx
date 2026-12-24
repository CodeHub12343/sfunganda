"use client";

import styled, { css, keyframes } from "styled-components";
import { Button } from "@/components/ui/Button";

// Shows where a representative's identity check stands. The state always comes
// from the server; only a reviewer's decision can make it "verified".
export type VerificationState =
  | "unconfigured"
  | "not_started"
  | "pending"
  | "processing"
  | "retake"
  | "verified"
  | "failed"
  | "expired";

const spin = keyframes`to { transform: rotate(360deg); }`;

const Panel = styled.section<{ $state: VerificationState }>`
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

const Badge = styled.div<{ $state: VerificationState }>`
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

const Message = styled.blockquote`
  margin: 0;
  padding: 0.85rem 1rem;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: #fff;
  font-size: 0.9rem;
  line-height: 1.6;
  white-space: pre-line;
  color: ${({ theme }) => theme.colors.ink};
`;

const Fineprint = styled.p`
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};
`;

const COPY: Record<VerificationState, { title: string; body: string }> = {
  unconfigured: {
    title: "Identity check not open yet",
    body: "We are not accepting identity checks at the moment. You can still complete and save your application. The check is needed before you can submit it.",
  },
  not_started: {
    title: "Verify your identity",
    body: "You will take photos of your ID and three selfies. It takes about three minutes. Our team then compares them and confirms your identity.",
  },
  pending: {
    title: "Finish your identity check",
    body: "You started but have not sent your photos yet. Continue where you left off.",
  },
  processing: {
    title: "Your identity check is being reviewed",
    body: "Your photos were sent. A member of our team will review them. The result will appear here, so please check back on this device. You can keep filling in your application.",
  },
  retake: {
    title: "We need new photos",
    body: "We could not confirm your identity from the photos you sent. Please read the note below and take them again.",
  },
  verified: {
    title: "Identity verified",
    body: "Our team has confirmed the authorised representative's identity.",
  },
  failed: {
    title: "Identity check declined",
    body: "Our team could not verify your identity. If you think this is a mistake, please contact the foundation.",
  },
  expired: {
    title: "Your identity check expired",
    body: "The check was not finished in time and its photos were deleted. You can start again. The rest of your application is not affected.",
  },
};

function Glyph({ state }: { state: VerificationState }) {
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

export function IdentityVerification({
  state,
  inquiryId,
  checkedAt,
  message,
  onStart,
  busy,
}: {
  state: VerificationState;
  inquiryId?: string;
  checkedAt?: string;
  /** The reviewer's note to the applicant. */
  message?: string | null;
  onStart?: () => void;
  busy?: boolean;
}) {
  const copy = COPY[state];
  const action = {
    not_started: "Start identity check",
    pending: "Continue identity check",
    retake: "Take new photos",
    expired: "Start again",
    unconfigured: null,
    processing: null,
    verified: null,
    failed: null,
  }[state];

  return (
    <Panel $state={state} aria-live="polite">
      <Head>
        <Badge $state={state}>
          <Glyph state={state} />
        </Badge>
        <Copy>
          <h3>{copy.title}</h3>
          <p>{copy.body}</p>
        </Copy>
      </Head>

      {message && (state === "retake" || state === "failed") && <Message>{message}</Message>}

      {inquiryId && (
        <Meta>
          <div>
            <dt>Check reference</dt>
            <dd>{inquiryId}</dd>
          </div>
          {checkedAt && (
            <div>
              <dt>Last updated</dt>
              <dd>{checkedAt}</dd>
            </div>
          )}
        </Meta>
      )}

      {action && onStart && (
        <Actions>
          <Button onClick={onStart} variant="primary" loading={busy}>
            {action}
          </Button>
        </Actions>
      )}

      {action && (
        <Fineprint>
          Your photos are encrypted, seen only by the staff who review identity checks, and
          deleted after the review.
        </Fineprint>
      )}
    </Panel>
  );
}
