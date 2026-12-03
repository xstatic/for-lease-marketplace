import { useCallback, useSyncExternalStore } from "react";

/**
 * Anonymous favorites and recently viewed listings, kept in this browser only. localStorage is
 * per-origin, so each market domain keeps its own lists automatically. No account required.
 */
const FAVORITES = "fl_favorites";
const RECENT = "fl_recent";
const RECENT_LIMIT = 12;
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: string[] }>();

function read(key: string): string[] {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return EMPTY;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value;
  let value: string[] = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) value = parsed.filter((s): s is string => typeof s === "string").slice(0, 50);
  } catch {
    value = EMPTY;
  }
  cache.set(key, { raw, value });
  return value;
}

function write(key: string, value: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: keep working without persistence */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAVORITES || e.key === RECENT) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, () => read(FAVORITES), () => EMPTY);
  const toggle = useCallback((slug: string) => {
    const cur = read(FAVORITES);
    write(FAVORITES, cur.includes(slug) ? cur.filter((s) => s !== slug) : [slug, ...cur].slice(0, 50));
  }, []);
  return { favorites, isFavorite: (slug: string) => favorites.includes(slug), toggle };
}

export function useRecentlyViewed() {
  const recent = useSyncExternalStore(subscribe, () => read(RECENT), () => EMPTY);
  const record = useCallback((slug: string) => {
    const cur = read(RECENT);
    if (cur[0] === slug) return;
    write(RECENT, [slug, ...cur.filter((s) => s !== slug)].slice(0, RECENT_LIMIT));
  }, []);
  const clear = useCallback(() => write(RECENT, []), []);
  return { recent, record, clear };
}
