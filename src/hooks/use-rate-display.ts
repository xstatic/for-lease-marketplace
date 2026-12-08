import { useSyncExternalStore } from "react";

export type RatePeriod = "year" | "month";
const KEY = "fl_rate_period";
const EVENT = "fl-rate-period-change";

function read(): RatePeriod {
  try {
    return window.localStorage.getItem(KEY) === "month" ? "month" : "year";
  } catch {
    return "year";
  }
}

function subscribe(listener: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) listener(); };
  window.addEventListener("storage", storage);
  window.addEventListener(EVENT, listener);
  return () => {
    window.removeEventListener("storage", storage);
    window.removeEventListener(EVENT, listener);
  };
}

export function useRateDisplay() {
  const period = useSyncExternalStore(subscribe, read, () => "year" as const);
  const setPeriod = (value: RatePeriod) => {
    try { window.localStorage.setItem(KEY, value); } catch { /* Storage may be disabled. */ }
    window.dispatchEvent(new Event(EVENT));
  };
  return { period, setPeriod };
}