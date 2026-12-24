"use client";

import styled from "styled-components";
import { motion, useReducedMotion } from "framer-motion";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Button } from "@/components/ui/Button";
import { roadmap, type RoadmapState } from "@/data/programme";
import { media } from "@/styles/theme";

const Wrap = styled.section`
  padding: ${({ theme }) => theme.space.section} 0;
  background: ${({ theme }) => theme.gradients.dawn};
`;

const Head = styled.div`
  max-width: 720px;
  h2 {
    margin: 1rem 0;
    font-size: ${({ theme }) => theme.type.h2};
    line-height: 1.08;
  }
  p {
    margin: 0;
    font-size: 1.08rem;
    line-height: 1.7;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Layout = styled.div`
  display: grid;
  gap: 2.5rem;
  align-items: center;
  margin-top: 2.5rem;
  ${media.lg} {
    grid-template-columns: 1.05fr 0.95fr;
    gap: 4rem;
  }
`;

const Figure = styled.figure`
  margin: 0;
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  figcaption {
    margin-top: 0.75rem;
    font-size: 0.9rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`;

const List = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.2rem 1rem;
    align-items: start;
    padding: 1.1rem 0;
    border-top: 1px solid ${({ theme }) => theme.colors.borderStrong};
  }
  strong {
    font-size: 1.05rem;
    color: ${({ theme }) => theme.colors.ink};
  }
  p {
    grid-column: 1;
    margin: 0;
    font-size: 0.95rem;
    line-height: 1.55;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const STATE: Record<RoadmapState, { label: string; bg: string; fg: string }> = {
  first: { label: "Opening first", bg: "#DDF0DA", fg: "#1E5D35" },
  next: { label: "Next", bg: "#FFE9BF", fg: "#7A4300" },
  later: { label: "Later", bg: "#E6ECF5", fg: "#103D7A" },
};

const Tag = styled.span<{ $s: RoadmapState }>`
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 700;
  white-space: nowrap;
  background: ${({ $s }) => STATE[$s].bg};
  color: ${({ $s }) => STATE[$s].fg};
`;

const HOUSE = "M-15 2 0-12 15 2V16H-15Z";
const FIRST = { x: 80, y: 210 };
const SECOND = [{ x: 270, y: 110 }, { x: 270, y: 310 }];
const THIRD = [{ x: 470, y: 50 }, { x: 470, y: 160 }, { x: 470, y: 260 }, { x: 470, y: 370 }];
type P = { x: number; y: number };
const curve = (a: P, b: P) => {
  const m = (a.x + b.x) / 2;
  return `M${a.x} ${a.y}C${m} ${a.y} ${m} ${b.y} ${b.x} ${b.y}`;
};
const LINKS = [
  ...SECOND.map((s) => ({ d: curve(FIRST, s), at: 0.2 })),
  ...THIRD.map((t, i) => ({ d: curve(SECOND[Math.floor(i / 2)]!, t), at: 1 })),
];

function Home({ p, r, at, fill, stroke, ink }: { p: P; r: number; at: number; fill: string; stroke: string; ink: string }) {
  return (
    <g transform={`translate(${p.x} ${p.y})`}>
      <motion.g
        initial={{ opacity: 0, scale: 0.6 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5, delay: at }}
      >
        <circle r={r} fill={fill} stroke={stroke} strokeWidth="2.5" strokeDasharray={at > 0 ? "6 5" : undefined} />
        <path d={HOUSE} fill={ink} transform={`scale(${(r / 38).toFixed(2)})`} />
      </motion.g>
    </g>
  );
}

export function ChainRoadmap() {
  const reduce = useReducedMotion();
  const t = (n: number) => (reduce ? 0 : n);
  return (
    <Wrap id="chain">
      <Container $wide>
        <Head>
          <SectionLabel>The bigger vision</SectionLabel>
          <h2>It starts with one home in Uganda.</h2>
          <p>
            Each home that succeeds helps others begin. We will show the real chain here as it
            grows, home by home. This is what we are building, and in what order.
          </p>
        </Head>
        <Layout>
          <Figure>
            <svg viewBox="0 0 540 440" role="img" aria-label="Sarah's Foundation helps two homes, and each of those helps two more.">
              {LINKS.map((l) => (
                <motion.path
                  key={l.d}
                  d={l.d}
                  fill="none"
                  stroke="#F28C28"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  whileInView={{ pathLength: 1, opacity: 0.75 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: t(0.8), delay: t(l.at) }}
                />
              ))}
              <Home p={FIRST} r={56} at={0} fill="#F7B733" stroke="#F28C28" ink="#0B1F3A" />
              {SECOND.map((p) => <Home key={p.y} p={p} r={40} at={0.8} fill="#FFFFFF" stroke="#3D8B37" ink="#3D8B37" />)}
              {THIRD.map((p) => <Home key={p.y} p={p} r={28} at={1.6} fill="#FFFFFF" stroke="#103D7A" ink="#103D7A" />)}
              <text x="80" y="296" textAnchor="middle" fontSize="17" fontWeight="700" fill="#0B1F3A">Sarah&rsquo;s</text>
              <text x="80" y="317" textAnchor="middle" fontSize="17" fontWeight="700" fill="#0B1F3A">Foundation</text>
            </svg>
            <figcaption>An illustration of the idea. Dashed homes are still to come.</figcaption>
            <div style={{ marginTop: "1.5rem" }}>
              <Button href="/impact" variant="secondary">
                See the real map and numbers
              </Button>
            </div>
          </Figure>
          <List>
            {roadmap.map((r) => (
              <li key={r.name}>
                <strong>{r.name}</strong>
                <Tag $s={r.state}>{STATE[r.state].label}</Tag>
                <p>{r.line}</p>
              </li>
            ))}
          </List>
        </Layout>
      </Container>
    </Wrap>
  );
}
