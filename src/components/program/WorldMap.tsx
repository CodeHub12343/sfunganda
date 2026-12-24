"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import type { Map as LeafletMap, Marker } from "leaflet";

export type Pin = { id: string; name: string; lat: number; lng: number; count: number; underWay: boolean };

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

/** One pin per country. The zoom limit keeps it a map of countries, not places. */
export default function WorldMap({
  pins,
  selected,
  onSelect,
}: {
  pins: Pin[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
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
  }, [ready, pins]);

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
