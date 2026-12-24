import { css, keyframes } from "styled-components";
import { amMedia } from "./tokens";

// What every signed-in area shares on phones: the light behind the title, the
// type, and how a page arrives. Used by the staff, home and supporter shells.

const rise = keyframes`
  from { opacity: 0; transform: translateY(14px); }
`;

/** For the outermost element, which must be positioned and isolated. */
export const dawnGlow = css`
  /* First light behind the page title. */
  &::before {
    content: "";
    position: absolute;
    inset: 0 0 auto 0;
    height: 340px;
    z-index: -1;
    pointer-events: none;
    background:
      radial-gradient(90% 70% at 88% 0%, rgba(247, 183, 51, 0.3), transparent 70%),
      radial-gradient(70% 60% at 0% 0%, rgba(120, 160, 219, 0.2), transparent 70%);
  }
  ${amMedia.lg} {
    &::before {
      display: none;
    }
  }
`;

/** For the element whose only child is the page. */
export const phonePage = css`
  padding: 8px 16px 16px;
  /* Room for the dock plus a floating button or action bar above it. */
  padding-bottom: calc(var(--am-above-dock) + 88px);
  outline: none;
  min-width: 0;

  ${amMedia.belowLg} {
    h1 {
      font-family: var(--font-playfair), "Playfair Display", Georgia, serif;
      font-size: clamp(28px, 8vw, 36px);
      font-weight: 700;
      line-height: 1.12;
      letter-spacing: -0.02em;
      text-wrap: balance;
      overflow-wrap: anywhere;
    }
    :where(small) {
      font-size: 13px;
    }
    /* Below 16px, iPhones zoom the whole page when a field is tapped. */
    input,
    select,
    textarea {
      font-size: 16px;
    }
    /* The header already has the way back. */
    [data-am-back] {
      display: none;
    }
    /* Each block of a screen settles in just after the one above it. */
    > * > * {
      animation: ${rise} 460ms var(--am-ease-standard) backwards;
    }
    > * > *:nth-child(2) { animation-delay: 50ms; }
    > * > *:nth-child(3) { animation-delay: 100ms; }
    > * > *:nth-child(4) { animation-delay: 150ms; }
    > * > *:nth-child(n + 5) { animation-delay: 190ms; }
  }
  ${amMedia.reduceMotion} {
    > * > * {
      animation: none;
    }
  }
`;
