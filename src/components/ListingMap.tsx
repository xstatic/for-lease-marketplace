import { useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { Button } from "./ui/button";

export type MapPin = { id: string; slug: string; lat: number; lng: number; label: string; title: string };

/** Browser-only module, dynamically imported behind ClientOnly by every caller. */
/** All [lng, lat] positions inside a GeoJSON geometry. */
function positions(g: unknown, out: [number, number][] = []): [number, number][] {
  if (Array.isArray(g)) {
    if (typeof g[0] === "number" && typeof g[1] === "number") out.push([g[0], g[1]]);
    else g.forEach((c) => positions(c, out));
  } else if (g && typeof g === "object" && "coordinates" in g) positions((g as { coordinates: unknown }).coordinates, out);
  return out;
}

export default function ListingMap({ pins, highlightedId = null, onSelect, zoom = 12, interactive = true, boundary = null, label = "Map of listings" }: {
  pins: MapPin[];
  /** Optional Polygon/MultiPolygon outline (Market Manager boundary preview). */
  boundary?: unknown;
  label?: string;
  highlightedId?: string | null;
  onSelect?: (slug: string) => void;
  zoom?: number;
  interactive?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, { marker: maplibregl.Marker; root: Root }>());
  const geometry = useRef("");
  const fitVisible = useRef<() => void>(() => {});
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!el.current) return;
    maplibregl.setWorkerUrl(workerUrl);
    const m = new maplibregl.Map({
      container: el.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [-81.5, 27.5], zoom: 6,
      interactive,
      attributionControl: { compact: true },
    });
    if (interactive) m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    m.on("load", () => { el.current?.setAttribute("data-map-loaded", "true"); setFailed(false); });
    m.on("error", () => setFailed(true));
    map.current = m;
    geometry.current = "";
    const ro = new ResizeObserver(() => { m.resize(); fitVisible.current(); });
    ro.observe(el.current);
    const entries = markers.current;
    return () => {
      ro.disconnect();
      entries.forEach(({ root, marker }) => { root.unmount(); marker.remove(); });
      entries.clear();
      m.remove();
      map.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const data = { type: "FeatureCollection" as const, features: boundary ? [{ type: "Feature" as const, properties: {}, geometry: boundary as maplibregl.GeoJSONSourceSpecification["data"] as never }] : [] };
    const apply = () => {
      const src = m.getSource("boundary") as maplibregl.GeoJSONSource | undefined;
      if (src) { src.setData(data); return; }
      m.addSource("boundary", { type: "geojson", data });
      m.addLayer({ id: "boundary-fill", type: "fill", source: "boundary", paint: { "fill-color": "#eab308", "fill-opacity": 0.18 } });
      m.addLayer({ id: "boundary-line", type: "line", source: "boundary", paint: { "line-color": "#ca8a04", "line-width": 2 } });
    };
    if (m.isStyleLoaded()) apply(); else m.once("load", apply);
  }, [boundary]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const ids = new Set(pins.map((p) => p.id));
    markers.current.forEach((entry, id) => {
      if (!ids.has(id)) { entry.root.unmount(); entry.marker.remove(); markers.current.delete(id); }
    });
    for (const p of pins) {
      let entry = markers.current.get(p.id);
      if (!entry) {
        const node = document.createElement("div");
        const root = createRoot(node);
        const marker = new maplibregl.Marker({ element: node }).setLngLat([p.lng, p.lat]).addTo(m);
        entry = { marker, root };
        markers.current.set(p.id, entry);
      }
      entry.marker.setLngLat([p.lng, p.lat]);
      entry.root.render(
        <Button size="sm" data-testid="map-pill" aria-label={`${p.title}: ${p.label}`} title={p.title}
          className={`map-pill ${p.id === highlightedId ? "map-pill-active" : ""}`}
          onClick={() => onSelectRef.current?.(p.slug)}>{p.label}</Button>,
      );
      entry.marker.getElement().style.zIndex = p.id === highlightedId ? "10" : "0";
    }
    // Labels/highlighting must never reset a user's zoom or pan.
    const outline = positions(boundary);
    const signature = JSON.stringify([zoom, pins.map((p) => [p.id, p.lng, p.lat]), outline.length, outline[0]]);
    fitVisible.current = () => {
      if (!el.current?.clientWidth || !el.current.clientHeight) return;
      if (geometry.current === signature) return;
      geometry.current = signature;
      const first = pins[0] ?? (outline[0] ? { lng: outline[0][0], lat: outline[0][1] } : undefined);
      if (first && pins.length + outline.length === 1) m.jumpTo({ center: [first.lng, first.lat], zoom });
      else if (first) {
        const bounds = new maplibregl.LngLatBounds([first.lng, first.lat], [first.lng, first.lat]);
        pins.forEach((p) => bounds.extend([p.lng, p.lat]));
        outline.forEach((c) => bounds.extend(c));
        // Mobile: keep pills clear of the zoom control (top-left) and the floating Map/List button (bottom).
        const narrow = el.current.clientWidth < 1024;
        const padding = narrow ? { top: 80, bottom: 112, left: 72, right: 72 } : 48;
        m.fitBounds(bounds, { padding, maxZoom: 14, duration: 0 });
      } else m.jumpTo({ center: [-81.5, 27.5], zoom: 6 });
    };
    fitVisible.current();
  }, [pins, zoom, highlightedId, interactive, boundary]);

  return <div className="relative h-full w-full"><div ref={el} className="h-full w-full" role="region" aria-label={label} />
    {failed && <p role="status" className="absolute inset-x-4 bottom-9 bg-background px-3 py-2 text-xs text-muted-foreground">Some map tiles could not load. Listings remain available.</p>}
  </div>;
}