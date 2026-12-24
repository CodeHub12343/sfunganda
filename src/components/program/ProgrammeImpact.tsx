"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import styled from "styled-components";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { StatCounter } from "@/components/ui/StatCounter";
import { api } from "@/lib/api";
import { media } from "@/styles/theme";
import { STATUS_META, StatusBadge, type AppStatus } from "./StatusBadge";

const WorldMap = dynamic(() => import("./WorldMap"), { ssr: false });

type Home = { slug: string; name: string; project_title: string; status: AppStatus; partner: boolean };
type Place = { code: string | null; name: string; lat: number | null; lng: number | null; homes: Home[] };
/** `cents` is null when so few homes are in it that it would show one home's figures. */
type Total = { homes: number; cents: number | null };
type End = { slug: string; name: string; place: string };
type Impact = {
  totals: {
    homes: number;
    children: number;
    homes_reporting: number;
    countries: number;
    awaiting_funding: number;
    supported: number;
    earning: number;
    self_sustaining: number;
  };
  /** Null while our records and the ledger are being checked. */
  money: { currency: string; minimum_homes: number; released: Total; repaid: Total; passed_on: Total } | null;
  links: { from: End; to: End; passed_on: string }[];
  places: Place[];
  stories: { title: string; story: string; happened_on: string; home: string; slug: string; country: string }[];
};

const Band = styled.section<{ $soft?: boolean }>`
  padding: clamp(2.5rem, 6vw, 5rem) 0;
  background: ${({ theme, $soft }) => ($soft ? theme.colors.warmCream : "transparent")};
  h2 {
    margin: 0.75rem 0 0.5rem;
    font-size: clamp(1.7rem, 4vw, 2.5rem);
    line-height: 1.12;
  }
`;
const Lead = styled.p`
  max-width: 62ch;
  margin: 0;
  line-height: 1.65;
  color: ${({ theme }) => theme.colors.inkSoft};
`;
const Tiles = styled.dl<{ $wide?: boolean }>`
  display: grid;
  grid-template-columns: ${({ $wide }) => ($wide ? "repeat(auto-fit, minmax(240px, 1fr))" : "repeat(2, minmax(0, 1fr))")};
  gap: 1rem;
  margin: 0;
  ${media.lg} {
    grid-template-columns: repeat(${({ $wide }) => ($wide ? 3 : 4)}, minmax(0, 1fr));
  }
  div {
    display: flex;
    flex-direction: column;
    padding: 1.4rem 1.25rem;
    border-radius: ${({ theme }) => theme.radius.card};
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-top: 4px solid ${({ theme }) => theme.colors.hopeGold};
    background: #fff;
    box-shadow: ${({ theme }) => theme.shadow.soft};
  }
  dt {
    order: 1;
    margin-top: 0.5rem;
    font-weight: 600;
    line-height: 1.3;
    color: ${({ theme }) => theme.colors.ink};
  }
  dd {
    margin: 0;
  }
  .n {
    font-family: ${({ theme }) => theme.font.heading};
    font-size: clamp(2.2rem, 6vw, 3.2rem);
    font-weight: 700;
    line-height: 1;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  .how {
    order: 2;
    margin-top: 0.3rem;
    font-size: 0.85rem;
    line-height: 1.45;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;
const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 1.5rem 0 1rem;
`;
const Chip = styled.button<{ $dot?: string }>`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  padding: 0 1rem;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colors.borderStrong};
  background: #fff;
  color: ${({ theme }) => theme.colors.ink};
  font: inherit;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
  &::before {
    content: ${({ $dot }) => ($dot ? '""' : "none")};
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: ${({ $dot }) => $dot ?? "none"};
  }
  &[aria-pressed="true"] {
    background: ${({ theme }) => theme.colors.trustBlue};
    border-color: ${({ theme }) => theme.colors.trustBlue};
    color: #fff;
  }
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 2px;
  }
`;
const Explorer = styled.div`
  display: grid;
  border-radius: 24px;
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: #fff;
  box-shadow: ${({ theme }) => theme.shadow.lift};
  ${media.lg} {
    grid-template-columns: minmax(0, 1fr) 360px;
  }
`;
const MapBox = styled.div`
  position: relative;
  min-height: 340px;
  background: #cfe6f5;
  ${media.lg} {
    min-height: 540px;
  }
`;
const Note = styled.div`
  position: absolute;
  z-index: 1;
  left: 50%;
  bottom: 2.5rem;
  transform: translateX(-50%);
  width: min(88%, 420px);
  padding: 1rem 1.25rem;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: ${({ theme }) => theme.shadow.soft};
  text-align: center;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.ink};
`;
const Side = styled.div`
  padding: 1.25rem;
  ${media.lg} {
    max-height: 540px;
    overflow-y: auto;
  }
  > h3 {
    margin: 0 0 0.25rem;
    font-size: 1.25rem;
  }
  ul {
    list-style: none;
    margin: 0.75rem 0 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid ${({ theme }) => theme.colors.border};
  }
`;
const Row = styled.button`
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-height: 48px;
  padding: 0.5rem 0;
  border: 0;
  background: none;
  font: inherit;
  font-weight: 600;
  text-align: left;
  color: ${({ theme }) => theme.colors.trustBlue};
  cursor: pointer;
  span {
    font-weight: 400;
    font-size: 0.9rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
  }
`;
const HomeItem = styled.li`
  display: grid;
  justify-items: start;
  gap: 0.35rem;
  padding: 0.9rem 0;
  overflow-wrap: anywhere;
  a {
    font-weight: 700;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  p {
    margin: 0;
    font-size: 0.92rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;
const Stories = styled.div`
  display: grid;
  gap: 1.25rem;
  margin-top: 1.75rem;
  ${media.md} {
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  }
  article {
    display: flex;
    flex-direction: column;
    padding: 1.5rem;
    border-radius: ${({ theme }) => theme.radius.card};
    border: 1px solid ${({ theme }) => theme.colors.border};
    background: #fff;
    box-shadow: ${({ theme }) => theme.shadow.soft};
    overflow-wrap: anywhere;
  }
  time {
    font-size: 0.85rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  h3 {
    margin: 0.35rem 0 0.5rem;
    font-size: 1.25rem;
  }
  p {
    margin: 0 0 1rem;
    line-height: 1.6;
    white-space: pre-line;
    display: -webkit-box;
    -webkit-line-clamp: 7;
    -webkit-box-orient: vertical;
    overflow: hidden;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
  a {
    margin-top: auto;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
`;
const Chain = styled.ul`
  list-style: none;
  display: grid;
  gap: 1rem;
  margin: 1.75rem 0 0;
  padding: 0;
  ${media.md} {
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 0.75rem;
    padding: 1.1rem 1.25rem;
    border-radius: ${({ theme }) => theme.radius.card};
    border: 1px solid ${({ theme }) => theme.colors.border};
    background: #fff;
    box-shadow: ${({ theme }) => theme.shadow.soft};
    overflow-wrap: anywhere;
  }
  a {
    font-weight: 700;
    line-height: 1.3;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  svg {
    color: #c2410c;
  }
  small {
    grid-column: 1 / -1;
    font-size: 0.88rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;
const Later = styled.div`
  display: grid;
  gap: 0.5rem;
  margin-top: 2.5rem;
  padding: 1.5rem;
  border-radius: ${({ theme }) => theme.radius.card};
  border: 1px dashed ${({ theme }) => theme.colors.borderStrong};
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkSoft};
  strong {
    color: ${({ theme }) => theme.colors.ink};
  }
`;

const KINDS: { status: AppStatus; dot: string }[] = [
  { status: "awaiting_funding", dot: "#b45309" },
  { status: "funding_allocated", dot: "#2f6f2a" },
  { status: "development_active", dot: "#2f6f2a" },
];
const homes = (n: number) => `${n} ${n === 1 ? "home" : "homes"}`;
const day = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { dateStyle: "long", timeZone: "UTC" });

const cash = (cents: number, currency: string) =>
  new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);

export function ProgrammeImpact() {
  const [data, setData] = useState<Impact | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<AppStatus | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData(await api<Impact>("/applications/impact"));
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const places = useMemo(
    () =>
      (data?.places ?? [])
        .map((p) => ({ ...p, id: p.code ?? p.name, homes: p.homes.filter((h) => !kind || h.status === kind) }))
        .filter((p) => p.homes.length > 0),
    [data, kind]
  );
  const lines = useMemo(() => {
    const seen = new Set<string>();
    const shown = new Set(places.flatMap((p) => p.homes.map((h) => h.slug)));
    return (data?.links ?? []).flatMap((l) => {
      const key = `${l.from.place}>${l.to.place}`;
      if (l.from.place === l.to.place || seen.has(key) || !shown.has(l.from.slug) || !shown.has(l.to.slug)) return [];
      seen.add(key);
      return [{ from: l.from.place, to: l.to.place }];
    });
  }, [data, places]);
  const pins = useMemo(
    () =>
      places.flatMap((p) =>
        p.lat === null || p.lng === null
          ? []
          : [{
              id: p.id, name: p.name, lat: p.lat, lng: p.lng, count: p.homes.length,
              underWay: p.homes.some((h) => h.status !== "awaiting_funding"),
            }]
      ),
    [places]
  );

  if (failed) {
    return (
      <Band>
        <Container>
          <div role="alert">
            <Lead>We could not load the programme numbers just now.</Lead>
          </div>
          <div style={{ marginTop: "1rem" }}>
            <Button type="button" variant="secondary" onClick={load}>
              Try again
            </Button>
          </div>
        </Container>
      </Band>
    );
  }

  const t = data?.totals;
  const place = places.find((p) => p.id === selected);
  const kinds = KINDS.filter((k) => data?.places.some((p) => p.homes.some((h) => h.status === k.status)));
  const tiles = t && [
    { n: t.homes, label: t.homes === 1 ? "home in the programme" : "homes in the programme", how: "Approved, checked and running their own dashboard." },
    { n: t.children, label: "children living in these homes", how: t.homes_reporting > 0 ? `From approved monthly reports by ${homes(t.homes_reporting)}.` : "Counted once the first monthly report is approved." },
    { n: t.countries, label: t.countries === 1 ? "country taking part" : "countries taking part", how: "Where the homes in the programme are." },
    { n: t.awaiting_funding, label: t.awaiting_funding === 1 ? "home waiting for funding" : "homes waiting for funding", how: "Verified homes on the public lineup." },
  ];
  const links = data?.links ?? [];
  const money = data?.money;
  const started = !!t && (t.supported > 0 || (money ? money.passed_on.homes > 0 : false));
  const country = (id: string) => data?.places.find((p) => (p.code ?? p.name) === id)?.name ?? id;
  const sums = money && [
    { x: money.released, label: "given to homes", how: `Received by ${homes(money.released.homes)}.` },
    { x: money.repaid, label: "repaid by homes", how: `Repaid by ${homes(money.repaid.homes)}, ready to help others.` },
    { x: money.passed_on, label: "passed on to the next home", how: `Given by ${homes(money.passed_on.homes)}.` },
  ];

  return (
    <div aria-busy={!data}>
      <Band style={{ paddingTop: "1.5rem" }}>
        <Container $wide>
          <Tiles>
            {(tiles ?? Array.from({ length: 4 }, () => null)).map((x, i) => (
              <div key={i}>
                <dt>{x?.label ?? "Loading…"}</dt>
                <dd className="n">{x ? <StatCounter value={x.n} /> : "–"}</dd>
                <dd className="how">{x?.how ?? " "}</dd>
              </div>
            ))}
          </Tiles>
        </Container>
      </Band>

      <Band $soft>
        <Container $wide>
          <SectionLabel>World map</SectionLabel>
          <h2>Where homes are becoming self-sustaining</h2>
          <Lead>
            Each pin stands for a whole country, never an address. This keeps the children safe. Only homes that agreed to
            be public are named.
            {lines.length > 0 && " An arrow points from a home that gave to the home it helped."}
          </Lead>
          {kinds.length > 0 && (
            <Chips role="group" aria-label="Show homes by stage">
              <Chip type="button" aria-pressed={kind === null} onClick={() => setKind(null)}>
                All homes
              </Chip>
              {kinds.map((k) => (
                <Chip key={k.status} type="button" $dot={k.dot} aria-pressed={kind === k.status} onClick={() => setKind(k.status)}>
                  {STATUS_META[k.status].label}
                </Chip>
              ))}
            </Chips>
          )}
          <Explorer style={{ marginTop: kinds.length ? 0 : "1.5rem" }}>
            <MapBox>
              <WorldMap pins={pins} lines={lines} selected={selected} onSelect={setSelected} />
              {data && data.places.length === 0 && (
                <Note>
                  <strong>The map is ready for its first home.</strong>
                  <br />A pin appears when a verified home agrees to be shown.
                </Note>
              )}
            </MapBox>
            <Side aria-live="polite">
              {place ? (
                <>
                  <Row type="button" onClick={() => setSelected(null)}>
                    ← All countries
                  </Row>
                  <h3>{place.name}</h3>
                  <ul>
                    {place.homes.map((h) => (
                      <HomeItem key={h.slug}>
                        <Link href={`/lineup/${h.slug}`}>{h.name}</Link>
                        {h.project_title && <p>{h.project_title}</p>}
                        <StatusBadge status={h.status} />
                        {links
                          .filter((l) => l.from.slug === h.slug || l.to.slug === h.slug)
                          .map((l) => (
                            <p key={`${l.from.slug}>${l.to.slug}`}>
                              {l.from.slug === h.slug ? `Helped ${l.to.name}` : `Helped by ${l.from.name}`}
                            </p>
                          ))}
                      </HomeItem>
                    ))}
                  </ul>
                </>
              ) : places.length > 0 ? (
                <>
                  <h3>Countries</h3>
                  <ul>
                    {places.map((p) => (
                      <li key={p.id}>
                        <Row type="button" onClick={() => setSelected(p.id)}>
                          {p.name} <span>{homes(p.homes.length)}</span>
                        </Row>
                      </li>
                    ))}
                  </ul>
                </>
              ) : data ? (
                <>
                  <h3>Know a home that could take part?</h3>
                  <Lead style={{ marginBottom: "1.25rem" }}>
                    Any registered orphanage can apply. We check each one before it appears here.
                  </Lead>
                  <Button href="/apply">Apply for a home</Button>
                </>
              ) : (
                <Lead>Loading…</Lead>
              )}
            </Side>
          </Explorer>
        </Container>
      </Band>

      <Band>
        <Container $wide>
          <SectionLabel>Success stories</SectionLabel>
          <h2>In the homes&rsquo; own words</h2>
          {data && data.stories.length === 0 && (
            <Lead>The first stories will appear here when partner homes share them and our directors approve them.</Lead>
          )}
          {data && data.stories.length > 0 && (
            <Stories>
              {data.stories.map((s) => (
                <article key={`${s.slug}${s.happened_on}${s.title}`}>
                  <time dateTime={s.happened_on}>{day(s.happened_on)}</time>
                  <h3>{s.title}</h3>
                  <p>{s.story}</p>
                  <Link href={`/lineup/${s.slug}`}>
                    {s.home}, {s.country}
                  </Link>
                </article>
              ))}
            </Stories>
          )}
        </Container>
      </Band>

      <Band $soft>
        <Container $wide>
          <SectionLabel>From one home to the next</SectionLabel>
          <h2>Receive, grow, repay, give back</h2>
          <Lead>Money comes back and helps again. These figures are read from our accounts, never typed in.</Lead>
          {started && t ? (
            <>
              <Tiles $wide style={{ marginTop: "1.75rem" }}>
                {sums?.map(({ x, label, how }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd className="n">{x.cents === null ? "–" : cash(x.cents, money!.currency)}</dd>
                    <dd className="how">
                      {x.homes === 0
                        ? "None so far."
                        : x.cents === null
                          ? `Shown once ${money!.minimum_homes} homes are included, to keep each home’s figures private.`
                          : how}
                    </dd>
                  </div>
                ))}
                <div>
                  <dt>{t.supported === 1 ? "home funded" : "homes funded"}</dt>
                  <dd className="n">
                    <StatCounter value={t.supported} />
                  </dd>
                  <dd className="how">Homes that have received at least one payment.</dd>
                </div>
                <div>
                  <dt>{t.earning === 1 ? "home earning from its project" : "homes earning from their project"}</dt>
                  <dd className="n">
                    <StatCounter value={t.earning} />
                  </dd>
                  <dd className="how">From each home&rsquo;s newest approved report.</dd>
                </div>
                <div>
                  <dt>{t.self_sustaining === 1 ? "self-sustaining home" : "self-sustaining homes"}</dt>
                  <dd className="n">
                    <StatCounter value={t.self_sustaining} />
                  </dd>
                  <dd className="how">Passed their latest review, with a surplus and a safe reserve.</dd>
                </div>
              </Tiles>
              {!money && <Lead style={{ marginTop: "1rem" }}>We are checking the money totals. They will be back soon.</Lead>}
            </>
          ) : (
            data && (
              <Later>
                <strong>No funding has been given yet</strong>
                <span>
                  The funding programme opens after legal review. The money given, repaid and passed on will then be
                  counted here, with every home that helped another.
                </span>
              </Later>
            )
          )}
          {links.length > 0 && (
            <Chain aria-label="Homes that helped another home">
              {links.map((l) => (
                <li key={`${l.from.slug}>${l.to.slug}`}>
                  <Link href={`/lineup/${l.from.slug}`}>{l.from.name}</Link>
                  <svg role="img" aria-label="helped" width="28" height="16" viewBox="0 0 28 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 8h23M18.5 2l6.5 6-6.5 6" />
                  </svg>
                  <Link href={`/lineup/${l.to.slug}`}>{l.to.name}</Link>
                  <small>
                    {l.from.place === l.to.place ? country(l.from.place) : `${country(l.from.place)} to ${country(l.to.place)}`} · {day(l.passed_on)}
                  </small>
                </li>
              ))}
            </Chain>
          )}
        </Container>
      </Band>
    </div>
  );
}
