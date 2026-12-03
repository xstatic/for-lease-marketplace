<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Multi-market architecture (Phase 0)
- Market is resolved only on the server from `new URL(request.url).hostname` via `market_domains`; never from forwarded headers or client input. Why: hostname manipulation must not switch markets.
- Unmapped hosts get 404; there is no default market. Why: avoids serving one market's content on an unknown address.
- `markets`/`market_domains` are server-only (RLS on, no client policies), read with the admin client in `src/lib/market.server.ts`. Why: config should not be enumerable from browsers.
- During the POC every response is `Cache-Control: private, no-store` + `X-Robots-Tag: noindex` (set in `src/start.ts`); robots.txt allows crawling so noindex is seen. Why: cache isolation and no indexing until launch.
- Work is authorized stage by stage; do not build beyond the authorized POC stage.
- A sign-in session is bound to exactly one market at creation (`session_markets`, by session_id claim); `test_records`-style market data needs binding + active membership + owner match in RLS. Why: multi-market users must not cross markets.
- Auth emails/links are generated server-side and sent through Resend from the market's `markets.email_from` (`no-reply@<market domain>`); links are single-use `email_actions` rows valid only on the issuing market's host. Why: regional sender and no cross-market link use.
- Host redirects (www → root) come from `market_domains.redirect_to_host` and are a 301 in request middleware (`src/start.ts`), same path and query. Why: data-driven, no hard-coded hosts.
- Market boundaries live in `markets.boundary` (PostGIS in the `extensions` schema); a security-definer trigger rejects out-of-boundary point writes in the database, and server code only maps that error to a message. Why: direct database writes must not bypass the boundary.
- Per-host SEO (title, description, canonical, robots Sitemap line, sitemap.xml) is built from the request hostname and the `markets` row; noindex stays on every response during the POC. Why: one host never references another.
