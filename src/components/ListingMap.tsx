import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapPin = { id: string; slug: string; lat: number; lng: number; label: string; title: string };

/** Interactive map with price pills (Leaflet + OpenStreetMap tiles; browser only). */
export default function ListingMap({
  pins,
  highlightedId = null,
  onSelect,
  zoom = 12,
  interactive = true,
}: {
  pins: MapPin[];
  highlightedId?: string | null;
  onSelect?: (slug: string) => void;
  zoom?: number;
  interactive?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { scrollWheelZoom: interactive, dragging: interactive, zoomControl: interactive });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    markers.current.clear();
    for (const p of pins) {
      const icon = L.divIcon({
        className: "",
        html: `<span class="map-pill" data-testid="map-pill">${p.label.replace(/[<>&"]/g, "")}</span>`,
        iconSize: undefined,
        iconAnchor: [28, 14],
      });
      const marker = L.marker([p.lat, p.lng], { icon, title: p.title, keyboard: true, riseOnHover: true });
      marker.on("click", () => onSelectRef.current?.(p.slug));
      marker.addTo(g);
      markers.current.set(p.id, marker);
    }
    if (pins.length === 1) m.setView([pins[0]!.lat, pins[0]!.lng], zoom);
    else if (pins.length > 1) m.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [48, 48], maxZoom: 14 });
    else m.setView([27.5, -81.5], 6);
  }, [pins, zoom]);

  useEffect(() => {
    markers.current.forEach((mk, id) => {
      const node = mk.getElement()?.querySelector(".map-pill");
      node?.classList.toggle("map-pill-active", id === highlightedId);
      mk.setZIndexOffset(id === highlightedId ? 1000 : 0);
    });
  }, [highlightedId, pins]);

  return <div ref={el} className="h-full w-full" role="region" aria-label="Map of listings" />;
}
