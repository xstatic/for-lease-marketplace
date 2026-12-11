import { lazy, Suspense, useMemo, useState, type ChangeEvent } from "react";
import { ClientOnly, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  addLocations, discoverLocations, editLocation, generateMarketBoundary, importLocations, removeLocation,
  savePrimaryLocation, searchPrimaryLocation, uploadMarketBoundary, type MarketConfig,
} from "@/lib/market-manager.functions";
import { DEFAULT_RADIUS_MILES, parseBulkNames } from "@/lib/market-manager-rules";
import { Panel, field } from "./SettingsTabs";

const ListingMap = lazy(() => import("@/components/ListingMap"));

type Place = { placeId: string; name: string; lat: number; lng: number; detail: string; category: string; distanceMiles: number | null };
type Loc = MarketConfig["geography"]["locations"][number];
type Kind = "community" | "neighborhood";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async <T,>(id: string, fn: () => Promise<T>, ok?: (r: T) => string | null) => {
    if (busy) return undefined;
    setBusy(id);
    try {
      const r = await fn();
      if (r && typeof r === "object" && "error" in r && typeof (r as { error: unknown }).error === "string") { toast.error((r as { error: string }).error); return r; }
      const msg = ok?.(r);
      if (msg) toast.success(msg);
      await router.invalidate();
      return r;
    } catch { toast.error("Request could not be completed"); return undefined; } finally { setBusy(null); }
  };
  return { busy, run };
}

export function GeographyTab({ data }: { data: MarketConfig }) {
  const slug = data.market.slug;
  const locs = data.geography.locations;
  const communities = locs.filter((l) => l.kind === "community");
  const neighborhoods = locs.filter((l) => l.kind === "neighborhood");
  return <>
    <PrimaryLocation data={data} />
    <LocationSection slug={slug} kind="community" title="Nearby Cities & Communities" rows={communities} communities={communities}
      note={`Discovers cities, towns, villages and hamlets within ${data.market.discovery_radius_miles} miles of the Primary Location.`} />
    <LocationSection slug={slug} kind="neighborhood" title="Neighborhoods / Districts" rows={neighborhoods} communities={communities}
      note="Each neighborhood or district belongs to one parent city or community. Discovery returns named points only; review and add missing names by bulk paste." />
    <BoundarySection data={data} />
  </>;
}

function PrimaryLocation({ data }: { data: MarketConfig }) {
  const m = data.market;
  const search = useServerFn(searchPrimaryLocation);
  const save = useServerFn(savePrimaryLocation);
  const { busy, run } = useAction();
  const [text, setText] = useState(m.primary_location_name ?? "");
  const [results, setResults] = useState<Place[]>([]);
  const [chosen, setChosen] = useState<Place | null>(null);
  const [radius, setRadius] = useState(m.discovery_radius_miles ?? DEFAULT_RADIUS_MILES);
  const [searching, setSearching] = useState(false);
  const p = data.geography.primary;

  const lookup = async () => {
    if (text.trim().length < 2 || searching) return;
    setSearching(true);
    try {
      const r = await search({ data: { text } });
      if (r.error) toast.error(r.error);
      setResults(r.results);
    } catch { toast.error("Search failed"); } finally { setSearching(false); }
  };
  const current = chosen ?? (p && m.primary_location_place_id ? { placeId: m.primary_location_place_id, name: m.primary_location_name ?? "", lat: p.lat, lng: p.lng } : null);

  return (
    <Panel title="Primary Location" note={m.primary_location_name ? `Saved: ${m.primary_location_name}` : "Not set"}>
      <div className="grid max-w-xl gap-3">
        <div className="grid gap-2 sm:flex sm:items-end">
          <label className={`${field} min-w-0 flex-1`}>City
            <Input value={text} placeholder="Start typing a city" onChange={(e) => { setText(e.target.value); setChosen(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookup(); } }} />
          </label>
          <Button type="button" variant="secondary" onClick={() => void lookup()} disabled={searching}>{searching ? "Searching…" : "Search"}</Button>
        </div>
        {results.length > 0 && (
          <ul role="listbox" aria-label="Location suggestions" className="grid gap-1 rounded-md border border-border p-1">
            {results.map((r) => (
              <li key={r.placeId}><button type="button" role="option" aria-selected={chosen?.placeId === r.placeId}
                className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
                onClick={() => { setChosen(r); setText(r.name); setResults([]); }}>{r.detail || r.name}</button></li>
            ))}
          </ul>
        )}
        <label className={`${field} max-w-[12rem]`}>Discovery radius (miles)
          <Input type="number" min={1} max={100} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
        </label>
        <div>
          <Button type="button" disabled={busy !== null || !current || radius < 1 || radius > 100}
            onClick={() => current && void run("primary", () => save({ data: { slug: m.slug, place: { placeId: current.placeId, name: current.name, lat: current.lat, lng: current.lng }, radius: Math.round(radius) } }), () => "Primary Location saved")}>
            Save Primary Location
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function LocationSection({ slug, kind, title, note, rows, communities }: { slug: string; kind: Kind; title: string; note: string; rows: Loc[]; communities: Loc[] }) {
  const discover = useServerFn(discoverLocations);
  const importFn = useServerFn(importLocations);
  const add = useServerFn(addLocations);
  const { busy, run } = useAction();
  const [found, setFound] = useState<Place[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState("");
  const [parent, setParent] = useState<string>(communities[0]?.id ?? "");
  const known = useMemo(() => new Set(rows.map((r) => r.place_id).filter(Boolean)), [rows]);
  const parentId = kind === "neighborhood" ? (parent || null) : null;
  const needsParent = kind === "neighborhood" && !parentId;

  const runDiscover = async () => {
    const r = await run("discover", () => discover({ data: { slug, kind, parentId } }));
    if (r && !("error" in r && r.error)) {
      setFound([...r.results]);
      setPicked(new Set(r.results.filter((x) => !known.has(x.placeId)).map((x) => x.placeId)));
      if (!r.results.length) toast.message("Nothing found");
    }
  };
  const runImport = async () => {
    const items = (found ?? []).filter((f) => picked.has(f.placeId)).map(({ placeId, name, lat, lng }) => ({ placeId, name, lat, lng }));
    if (!items.length) return;
    const r = await run("import", () => importFn({ data: { slug, kind, parentId, items } }),
      (x) => "imported" in x ? `Imported ${x.imported}${"outlines" in x && kind === "community" ? ` (${x.outlines} with outlines)` : ""}` : null);
    if (r && !("error" in r)) { setFound(null); setPicked(new Set()); }
  };
  const runBulk = async () => {
    const names = parseBulkNames(bulk);
    if (!names.length) return;
    const r = await run("bulk", () => add({ data: { slug, kind, parentId, names } }), () => `Added ${names.length}`);
    if (r && !("error" in r)) setBulk("");
  };

  return (
    <Panel title={title} note={note}>
      {kind === "neighborhood" && (
        <label className={`${field} mb-4 max-w-sm`}>Parent city or community
          <select value={parent} onChange={(e) => setParent(e.target.value)} className="h-9 rounded-md border border-input bg-card px-2 text-sm">
            <option value="">Choose…</option>
            {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={busy !== null || needsParent} onClick={() => void runDiscover()}>{busy === "discover" ? "Discovering…" : "Discover"}</Button>
      </div>
      {found && found.length > 0 && (
        <div className="mt-4 rounded-lg border border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-sm">
            <span>{found.length} found · {picked.size} selected</span>
            <span className="flex gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setPicked(new Set(found.map((f) => f.placeId)))}>Select all</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setPicked(new Set())}>Clear</Button>
              <Button type="button" size="sm" disabled={!picked.size || busy !== null} onClick={() => void runImport()}>{busy === "import" ? "Importing…" : "Import selected"}</Button>
            </span>
          </div>
          <ul className="max-h-72 divide-y divide-border overflow-y-auto">
            {found.map((f) => (
              <li key={f.placeId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-sm">
                <Checkbox aria-label={`Select ${f.name}`} checked={picked.has(f.placeId)}
                  onCheckedChange={(v) => setPicked((s) => { const n = new Set(s); if (v) n.add(f.placeId); else n.delete(f.placeId); return n; })} />
                <span className="min-w-0 truncate">{f.name} <span className="text-xs text-muted-foreground">{f.category}{f.detail ? ` · ${f.detail}` : ""}{known.has(f.placeId) ? " · already added" : ""}</span></span>
                <span className="text-xs tabular-nums text-muted-foreground">{f.distanceMiles !== null ? `${f.distanceMiles} mi` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 grid max-w-xl gap-2">
        <label className={field}>Bulk paste (one name per line)
          <Textarea rows={3} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={kind === "community" ? "Ormond Beach\nPort Orange" : "South of Fifth\nWest Avenue"} />
        </label>
        <div><Button type="button" variant="secondary" disabled={busy !== null || needsParent || !bulk.trim()} onClick={() => void runBulk()}>Add names</Button></div>
      </div>
      <LocationList slug={slug} kind={kind} rows={rows} communities={communities} />
    </Panel>
  );
}

function LocationList({ slug, kind, rows, communities }: { slug: string; kind: Kind; rows: Loc[]; communities: Loc[] }) {
  const edit = useServerFn(editLocation);
  const remove = useServerFn(removeLocation);
  const { busy, run } = useAction();
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  if (!rows.length) return <p className="mt-4 text-sm text-muted-foreground">None added yet.</p>;
  return (
    <ul className="mt-5 divide-y divide-border rounded-lg border border-border">
      {rows.map((r) => (
        <li key={r.id} className="grid gap-2 px-3 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          {editing?.id === r.id ? (
            <form className="flex min-w-0 gap-2" onSubmit={(e) => { e.preventDefault(); const name = editing.name.trim(); if (name) void run(`e${r.id}`, () => edit({ data: { slug, id: r.id, name } }), () => "Renamed").then(() => setEditing(null)); }}>
              <Input aria-label="Name" value={editing.name} onChange={(e) => setEditing({ id: r.id, name: e.target.value })} maxLength={120} className="h-8" autoFocus />
              <Button type="submit" size="sm">Save</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            </form>
          ) : (
            <span className="min-w-0 truncate">{r.name} <span className="text-xs text-muted-foreground">{r.source === "geoapify" ? "Geoapify" : "Manual"}{kind === "community" ? (r.has_boundary ? " · outline" : " · no outline") : ""}</span></span>
          )}
          <span className="flex flex-wrap items-center gap-2">
            {kind === "neighborhood" && (
              <select aria-label={`Parent of ${r.name}`} value={r.parent_id ?? ""} disabled={busy !== null}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => void run(`p${r.id}`, () => edit({ data: { slug, id: r.id, parentId: e.target.value || null } }), () => "Parent updated")}
                className="h-8 rounded-md border border-input bg-card px-2 text-xs">
                <option value="">No parent</option>
                {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing({ id: r.id, name: r.name })}>Rename</Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy !== null}
              onClick={() => { if (window.confirm(`Remove ${r.name}?`)) void run(`d${r.id}`, () => remove({ data: { slug, id: r.id } }), () => "Removed"); }}>Remove</Button>
          </span>
        </li>
      ))}
    </ul>
  );
}

function BoundarySection({ data }: { data: MarketConfig }) {
  const slug = data.market.slug;
  const generate = useServerFn(generateMarketBoundary);
  const upload = useServerFn(uploadMarketBoundary);
  const { busy, run } = useAction();
  const [geojson, setGeojson] = useState("");
  const outlined = data.geography.locations.filter((l) => l.kind === "community" && l.has_boundary).length;
  const p = data.geography.primary;
  const pins = p ? [{ id: "primary", slug: "primary", lat: p.lat, lng: p.lng, label: "Primary", title: data.market.primary_location_name ?? "Primary Location" }] : [];

  const submitGeojson = () => {
    let parsed: unknown;
    try { parsed = JSON.parse(geojson); } catch { toast.error("That is not valid JSON"); return; }
    void run("upload", () => upload({ data: { slug, geojson: parsed } }), () => "Boundary saved").then((r) => { if (r && !("error" in r)) setGeojson(""); });
  };
  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 4_000_000) { toast.error("File is too large (4 MB max)"); return; }
    setGeojson(await f.text());
  };

  return (
    <Panel title="Marketplace Boundary" note={data.geography.boundary ? "A boundary is set. Listings must fall inside it." : "No boundary set yet."}>
      <div className="h-80 overflow-hidden rounded-lg border border-border bg-muted">
        <ClientOnly fallback={<div className="h-full w-full bg-muted" />}>
          <Suspense fallback={<div className="h-full w-full bg-muted" />}>
            <ListingMap pins={pins} boundary={data.geography.boundary} zoom={10} label="Marketplace boundary preview" />
          </Suspense>
        </ClientOnly>
      </div>
      <div className="mt-4 grid gap-2">
        <p className="text-sm">{outlined} imported {outlined === 1 ? "community has" : "communities have"} an outline.</p>
        <div><Button type="button" disabled={busy !== null || outlined === 0}
          onClick={() => { if (!data.geography.boundary || window.confirm("Replace the current boundary?")) void run("generate", () => generate({ data: { slug } }), (r) => "combined" in r ? `Boundary generated from ${r.combined} outlines` : null); }}>
          {busy === "generate" ? "Generating…" : "Generate boundary from communities"}
        </Button></div>
      </div>
      <div className="mt-6 grid max-w-xl gap-2">
        <p className="text-sm font-medium">GeoJSON fallback</p>
        <input type="file" accept=".json,.geojson,application/geo+json,application/json" onChange={(e) => void readFile(e)} className="text-sm" aria-label="GeoJSON file" />
        <Textarea rows={4} value={geojson} onChange={(e) => setGeojson(e.target.value)} placeholder='{"type":"Polygon","coordinates":[...]}' className="font-mono text-xs" aria-label="GeoJSON" />
        <div><Button type="button" variant="secondary" disabled={busy !== null || !geojson.trim()}
          onClick={() => { if (!data.geography.boundary || window.confirm("Replace the current boundary?")) submitGeojson(); }}>Save GeoJSON boundary</Button></div>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Location data © OpenStreetMap contributors · Powered by Geoapify</p>
    </Panel>
  );
}
