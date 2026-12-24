"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import type { Layer, Map as LeafletMap, Marker } from "leaflet";

export type Pin = { id: string; name: string; lat: number; lng: number; count: number; underWay: boolean };
/** One country's homes helped another country's, by pin id. */
export type Line = { from: string; to: string };

const Host = styled.div`
  position: relative;
  z-index: 0; /* keeps Leaflet's own layers below the site menu */
  height: 100%;
  min-height: inherit;
  background: #cfe6f5;

  .leaflet-container {
    height: 100%;
    min-height: inherit;
    background: #cfe6f5;
    font: inherit;
  }
  /* Softer and brighter than the standard street map. */
  .leaflet-tile-pane {
    filter: saturate(0.7) brightness(1.07) contrast(0.92);
  }
  .leaflet-control-attribution {
    font-size: 11px;
  }
  .leaflet-control-zoom a {
    width: 44px;
    height: 44px;
    line-height: 44px;
    color: ${({ theme }) => theme.colors.trustBlue};
  }
  .pin {
    display: grid;
    place-items: center;
    border-radius: 50%;
    outline: none;
  }
  .pin span {
    position: relative;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 3px solid #fff;
    background: #b45309;
    color: #fff;
    font-weight: 700;
    font-size: 15px;
    box-shadow: 0 6px 18px rgba(11, 31, 58, 0.35);
    transition: transform 0.2s;
  }
  .pin.under-way span {
    background: #2f6f2a;
  }
  .pin span::before {
    content: "";
    position: absolute;
    inset: -3px;
    border-radius: 50%;
    border: 2px solid #b45309;
    animation: pin-pulse 2.6s ease-out infinite;
  }
  .pin.under-way span::before {
    border-color: #2f6f2a;
  }
  .pin:hover span,
  .pin.selected span {
    transform: scale(1.18);
  }
  .pin.selected span {
    background: ${({ theme }) => theme.colors.trustBlue};
  }
  .pin:focus-visible span {
    outline: 3px solid ${({ theme }) => theme.colors.trustBlue};
    outline-offset: 3px;
  }
  .arrow {
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .arrow svg {
    display: block;
    filter: drop-shadow(0 0 2px #fff);
  }
  @keyframes pin-pulse {
    from {
      transform: scale(1);
      opacity: 0.8;
    }
    to {
      transform: scale(2);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pin span::before {
      animation: none;
      opacity: 0;
    }
  }
`;

const label = (p: Pin) => `${p.name}: ${p.count} ${p.count === 1 ? "home" : "homes"}`;

type Point = [number, number];
/** A gentle curve, so lines in both directions between two countries do not overlap. */
function curve([y1, x1]: Point, [y2, x2]: Point): Point[] {
  const cy = (y1 + y2) / 2 + (x2 - x1) * 0.18;
  const cx = (x1 + x2) / 2 - (y2 - y1) * 0.18;
  return Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const u = 1 - t;
    return [u * u * y1 + 2 * u * t * cy + t * t * y2, u * u * x1 + 2 * u * t * cx + t * t * x2];
  });
}

/** One pin per country. The zoom limit keeps it a map of countries, not places. */
export default function WorldMap({
  pins,
  lines,
  selected,
  onSelect,
}: {
  pins: Pin[];
  lines: Line[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const drawn = useRef<Layer[]>([]);
  const select = useRef(onSelect);
  select.current = onSelect;
  const showAll = useRef(() => {});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void import("leaflet").then(({ default: L }) => {
      if (!alive || !host.current) return;
      const touch = window.matchMedia("(pointer: coarse)").matches;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const m = L.map(host.current, {
        center: [12, 20],
        zoom: 2,
        minZoom: 1,
        maxZoom: 5,
        scrollWheelZoom: false,
        // On a phone one finger scrolls the page; two fingers move the map.
        dragging: !touch,
        zoomAnimation: !calm,
        fadeAnimation: !calm,
        maxBounds: [[-70, -210], [85, 210]],
        maxBoundsViscosity: 1,
      });
      m.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      map.current = m;
      setReady(true);
    });
    return () => {
      alive = false;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    let alive = true;
    void import("leaflet").then(({ default: L }) => {
      if (!alive || map.current !== m) return;
      markers.current.forEach((x) => x.remove());
      markers.current.clear();
      drawn.current.forEach((x) => x.remove());
      drawn.current = [];
      for (const l of lines) {
        const from = pins.find((p) => p.id === l.from);
        const to = pins.find((p) => p.id === l.to);
        if (!from || !to || from === to) continue;
        const path = curve([from.lat, from.lng], [to.lat, to.lng]);
        const a = m.project(path[15]!, 4);
        const b = m.project(path[17]!, 4);
        const turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        // The list beside the map says the same in words, so this stays silent.
        const quiet = { interactive: false, keyboard: false };
        drawn.current.push(
          L.polyline(path, { color: "#fff", weight: 6, opacity: 0.9, ...quiet }).addTo(m),
          L.polyline(path, { color: "#c2410c", weight: 3, ...quiet }).addTo(m),
          L.marker(path[16]!, {
            ...quiet,
            icon: L.divIcon({
              className: "arrow",
              html: `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" style="transform:rotate(${turn}deg)"><path d="M3 2l13 7-13 7 3-7z" fill="#c2410c"/></svg>`,
              iconSize: [18, 18],
            }),
          }).addTo(m)
        );
      }
      for (const p of pins) {
        const marker = L.marker([p.lat, p.lng], {
          icon: L.divIcon({
            className: `pin${p.underWay ? " under-way" : ""}`,
            html: `<span>${p.count}</span>`,
            iconSize: [44, 44],
          }),
          title: label(p),
          alt: label(p),
          riseOnHover: true,
        })
          .on("click", () => select.current(p.id))
          .addTo(m);
        const el = marker.getElement();
        el?.setAttribute("aria-label", label(p));
        el?.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          select.current(p.id);
        });
        markers.current.set(p.id, marker);
      }
      showAll.current = () => {
        if (pins.length === 0) m.setView([12, 20], 2);
        else m.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])).pad(0.3), { maxZoom: 4 });
      };
      showAll.current();
      mark();
    });
    return () => {
      alive = false;
    };
    // `mark` only reads refs and the current selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pins, lines]);

  function mark() {
    markers.current.forEach((x, id) => x.getElement()?.classList.toggle("selected", id === selected));
  }
  useEffect(() => {
    mark();
    const at = selected ? markers.current.get(selected)?.getLatLng() : null;
    if (at) map.current?.setView(at, 4);
    else showAll.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  return (
    <Host>
      <div ref={host} role="region" aria-label="World map of homes in the programme" />
    </Host>
  );
}
