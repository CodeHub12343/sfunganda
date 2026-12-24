"use client";

import styled from "styled-components";
import { amMedia } from "./tokens";

type Props = {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
};

const Root = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 48px 16px;
  color: var(--am-ink-muted);
  gap: 12px;
`;

const IconWrap = styled.div`
  width: 72px;
  height: 72px;
  border-radius: var(--am-radius-pill);
  background: var(--am-bg-soft);
  color: var(--am-brand-500);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
`;

/* A small sunrise over a hill: nothing here yet, but it is coming. */
const Dawn = styled.svg`
  width: 112px;
  height: 72px;
  overflow: hidden;
  .sun {
    animation: am-dawn 900ms var(--am-ease-standard) backwards;
  }
  @keyframes am-dawn {
    from {
      transform: translateY(26px);
    }
  }
  ${amMedia.reduceMotion} {
    .sun {
      animation: none;
    }
  }
`;

const Title = styled.h3`
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--am-ink);
`;

const Desc = styled.p`
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  color: var(--am-ink-muted);
  max-width: 36ch;
`;

const Action = styled.div`
  margin-top: 8px;
`;

const DefaultIcon = () => (
  <Dawn viewBox="0 0 112 72" aria-hidden="true">
    <g className="sun">
      <circle cx="56" cy="40" r="28" fill="#f7b733" opacity="0.2" />
      <circle cx="56" cy="40" r="18" fill="#f7b733" />
    </g>
    <path d="M0 60C22 40 42 46 60 54s36 8 52-4v22H0z" fill="#3d8b37" opacity="0.35" />
    <path d="M0 66c26-14 50-10 72-6s30 2 40-2v14H0z" fill="#3d8b37" />
  </Dawn>
);

export function EmptyState({ icon, title, description, action, className }: Props) {
  return (
    <Root className={className} role="status">
      {icon ? <IconWrap>{icon}</IconWrap> : <DefaultIcon />}
      <Title>{title}</Title>
      {description && <Desc>{description}</Desc>}
      {action && <Action>{action}</Action>}
    </Root>
  );
}
