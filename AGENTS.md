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
