import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { confirmLink } from "@/lib/account.functions";

export const Route = createFileRoute("/auth/confirm")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({ a: typeof s["a"] === "string" ? s["a"] : "" }),
  head: () => ({ meta: [{ title: "Confirm Regional Marketplace Email" }, { name: "description", content: "Confirm your regional rental marketplace email link." }, { property: "og:title", content: "Confirm Regional Marketplace Email" }, { property: "og:description", content: "Confirm your regional rental marketplace email link." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Confirm,
});

function Confirm() {
  const { a } = Route.useSearch();
  const confirm = useServerFn(confirmLink);
  const navigate = useNavigate();
  const [msg, setMsg] = useState(""), [needsPassword, setNeedsPassword] = useState(false), [pw, setPw] = useState("");

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    try {
      const r = await confirm({ data: { actionId: a, newPassword: needsPassword ? pw : undefined } });
      if ("needsPassword" in r && r.needsPassword) { setNeedsPassword(true); setMsg("Choose a new password."); return; }
      if ("session" in r && r.session) {
        await supabase.auth.setSession({ access_token: r.session.accessToken, refresh_token: r.session.refreshToken });
        if ("management" in r && r.management) { await navigate({ to: "/admin", search: {}, replace: true }); return; }
        setMsg("Done. You're signed in on this market."); setNeedsPassword(false); return;
      }
      setMsg(("message" in r && r.message) || "Done.");
    } catch { setMsg("This link isn't valid."); }
  };

  return (
    <main className="min-h-screen bg-background px-6 py-10 text-foreground">
      <div className="mx-auto max-w-md space-y-4">
        <h1 className="text-2xl font-semibold">Confirm</h1>
        {msg && <p role="status" className="text-sm">{msg}</p>}
        {needsPassword ? (
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1 text-sm">New password<input className="rounded border border-border px-3 py-2" type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
            <button className="rounded bg-primary px-4 py-2 text-primary-foreground" type="submit">Save password</button>
          </form>
        ) : !msg && (
          <button className="rounded bg-primary px-4 py-2 text-primary-foreground" onClick={() => void submit()}>Confirm</button>
        )}
        <Link className="block text-sm underline" to="/account">Go to your account</Link>
      </div>
    </main>
  );
}
