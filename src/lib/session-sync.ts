import { supabase } from "@/integrations/supabase/client";
import { reconcileSession } from "./account.functions";

/**
 * Browser half of session synchronization. One run at a time per tab (later triggers coalesce into
 * one more run); supabase-js already serializes refreshes across tabs with a navigator lock. Each
 * run makes the browser and the HttpOnly cookies hold the same, newest verified token pair.
 */
let running: Promise<void> | null = null;
let again = false;
let pendingRetries = 0;

async function runOnce(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const s = data.session;
  const r = await reconcileSession({ data: s?.refresh_token ? { refreshToken: s.refresh_token } : {} });
  if (r.status === "adopt") {
    await supabase.auth.setSession({ access_token: r.accessToken, refresh_token: r.refreshToken });
  } else if (r.status === "none" && s) {
    await supabase.auth.signOut({ scope: "local" });
  } else if (r.status === "pending" && pendingRetries < 3) {
    pendingRetries++;
    await new Promise((res) => setTimeout(res, 800));
    again = true;
  }
  if (r.status !== "pending") pendingRetries = 0;
}

export function synchronizeSession(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; await runOnce(); } while (again);
    } catch {
      /* network failure: next trigger retries */
    } finally {
      running = null;
    }
  })();
  return running;
}
