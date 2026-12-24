"use client";

import Link from "next/link";
import { useState } from "react";
import styled from "styled-components";
import { Button } from "@/components/ui/Button";
import { setPublicListing, type ApplicationView } from "@/lib/application";
import { media } from "@/styles/theme";

const STATUS: Record<string, [title: string, text: string]> = {
  submitted: ["We have your application", "It is waiting for our team to review it."],
  under_review: ["We are reviewing your application", "Our team is checking your details. We may contact you."],
  additional_info_required: ["We need something more from you", "Read the message below, update your application, then send it again from the last step."],
  approved: ["Your application is approved", "This is not yet a promise of funding. We will contact you about the next step."],
  awaiting_funding: ["You are waiting for funding", "No amount or date is promised yet. We will contact you when funding is found."],
  rejected: ["We could not accept your application", "Our message to you is below."],
};

const EVENTS: Record<string, string> = {
  submitted: "You sent your application",
  resubmitted: "You sent your application again",
  start_review: "Review started",
  request_information: "We asked for more information",
  approve: "Application approved",
  reject: "Application not accepted",
  mark_awaiting_funding: "In line for funding",
  identity_verified: "Identity verified",
  identity_retake: "We asked for new identity photos",
  identity_failed: "Identity check declined",
  org_verified: "Organisation verified",
  published: "Added to the public lineup",
  unpublished: "Removed from the public lineup",
  listing_allowed: "You agreed to be shown publicly",
  listing_withdrawn: "You asked not to be shown publicly",
};

const Card = styled.section<{ $attention: boolean }>`
  margin-bottom: 2rem;
  padding: clamp(1.25rem, 4vw, 2rem);
  border-radius: ${({ theme }) => theme.radius.md};
  background: #fff;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-top: 5px solid
    ${({ $attention, theme }) => ($attention ? theme.colors.sunriseOrange : theme.colors.foundationGreen)};
  display: grid;
  gap: 2rem;
  ${media.lg} {
    grid-template-columns: 1fr 1fr;
    gap: 3rem;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.6rem;
    line-height: 1.2;
  }
  a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  h3 {
    margin: 0 0 1rem;
    font-size: 1.05rem;
  }
  p {
    margin: 0;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Listing = styled.div`
  margin-top: 1.5rem;
  padding-top: 1.25rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  display: grid;
  gap: 0.9rem;
  justify-items: start;
  font-size: 0.95rem;
`;

const Timeline = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    position: relative;
    padding: 0 0 1.25rem 1.6rem;
    border-left: 2px solid ${({ theme }) => theme.colors.border};
    margin-left: 6px;
  }
  li:last-child {
    border-color: transparent;
    padding-bottom: 0;
  }
  li::before {
    content: "";
    position: absolute;
    left: -7px;
    top: 5px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.foundationGreen};
  }
  strong {
    display: block;
    color: ${({ theme }) => theme.colors.ink};
  }
  time {
    font-size: 0.85rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  p {
    margin-top: 0.4rem;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
`;

type Props = {
  status: string;
  updates: ApplicationView["updates"];
  publicSlug: string | null;
  consent: boolean;
  onChange: (v: ApplicationView) => void;
};

export function ApplicationStatus({ status, updates, publicSlug, consent, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [title, text] = STATUS[status] ?? [status.replace(/_/g, " "), ""];
  const closed = status === "rejected" || status === "withdrawn";

  async function toggle() {
    setBusy(true);
    setProblem(null);
    try {
      onChange(await setPublicListing(!consent));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card $attention={status === "additional_info_required"} aria-label="Application status">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
        {!closed && (
          <Listing>
            <p>
              {publicSlug ? (
                <>Your home is in the public lineup. <Link href={`/lineup/${publicSlug}`}>See your page</Link></>
              ) : consent ? (
                "You agreed to be shown in the public lineup. We will tell you if we publish your home."
              ) : (
                "You have not agreed to be shown in the public lineup. This does not affect our decision."
              )}
            </p>
            <Button variant="secondary" loading={busy} onClick={toggle}>
              {publicSlug ? "Remove us from the lineup" : consent ? "Withdraw permission" : "Allow public listing"}
            </Button>
            {problem && <p role="alert">{problem}</p>}
          </Listing>
        )}
      </div>
      <div>
        <h3>What has happened so far</h3>
        <Timeline>
          {[...updates].reverse().map((u, i) => (
            <li key={`${u.at}-${i}`}>
              <strong>{EVENTS[u.action] ?? u.action.replace(/_/g, " ")}</strong>
              <time dateTime={u.at}>
                {new Date(u.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
              </time>
              {u.note && <p>{u.note}</p>}
            </li>
          ))}
        </Timeline>
      </div>
    </Card>
  );
}
