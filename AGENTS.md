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

## Multi-market architecture
- Market is resolved only on the server from `new URL(request.url).hostname` via `market_domains`; never from forwarded headers or client input. Why: hostname manipulation must not switch markets.
- Unmapped hosts get 404; there is no default market. Why: avoids serving one market's content on an unknown address.
- `markets`/`market_domains` are server-only (RLS on, no client policies), read with the admin client in `src/lib/market.server.ts`. Why: config should not be enumerable from browsers.
- During the POC every response is `Cache-Control: private, no-store` + `X-Robots-Tag: noindex` (set in `src/start.ts`); robots.txt allows crawling so noindex is seen. Why: cache isolation and no indexing until launch.
- Work is authorized phase by phase (Q72 sequence); do not build beyond the authorized phase. Why: owner approves each phase.
- A sign-in session is bound to exactly one market at creation (`session_markets`, by session_id claim); `test_records`-style market data needs binding + active membership + owner match in RLS. Why: multi-market users must not cross markets.
- Auth emails/links are generated server-side and sent through Resend from the market's `markets.email_from` (`no-reply@<market domain>`); links are single-use `email_actions` rows valid only on the issuing market's host. Why: regional sender and no cross-market link use.
- Each host has a `market_domains.role` (primary/redirect/reserved); redirect hosts 301 to the market's primary host (same path+query), reserved → 404, one primary per market. `redirect_to_host` is deprecated. Why: data-driven domain roles, no hard-coded hosts.
- Market boundaries live in `markets.boundary` (PostGIS in the `extensions` schema); a security-definer trigger rejects out-of-boundary point writes in the database, and server code only maps that error to a message. Why: direct database writes must not bypass the boundary.
- Per-host SEO (title, description, canonical, robots Sitemap line, sitemap.xml) is built from the request hostname and the `markets` row; noindex stays on every response during the POC. Why: one host never references another.
- Market lifecycle (`markets.status`) is enforced in `src/start.ts` via pure rules in `src/lib/market-rules.ts`: Draft/Archived 404, Suspended 503, Prelaunch only for verified testers except sign-in paths, Live public. `is_active` is deprecated. Why: status changes need no code.
- Session recovery, inactivity renewal and marketplace-switch rules: `src/lib/AGENTS.md`.
- Roles live only in `user_roles` (checked with `has_role`); account type (renter/landlord/brokerage + landlord-only licensed flag) lives on `market_memberships` and grants no commercial entitlement. Master Admins pass `has_active_membership` (and `hasActiveMembership`) in every market without a membership row, but still need a session bound to that market. Why: administrative access without weakening market isolation.
- Sender is always `formatSender(markets.email_from_name, markets.email_from_address)`; never the internal project name. Why: market-specific sender name and address are mandatory.
- New market-scoped tables: `market_id` + `owner_id` with defaults `current_market_id()`/`auth.uid()`, RLS `can_access_market_row(market_id, owner_id)`, `lock_market_and_owner()` update trigger, and `enforce_market_boundary('<geo column>')` for locations; add checks to `scripts/phase1/isolation.sql`. Why: one proven isolation pattern.
- `scripts/phase1/isolation.sql` is the permanent database regression gate: run it with the database SQL tool; it must end with "ALL ... CHECKS PASSED" (it raises to roll back). Why: no test data left behind.
- POC pages (`/poc-check*`) and test tables stay until removed or secured before commercial launch. Why: owner decision.

## Listings (Phase 2 Gate 1)
- `listings` follows the market-scoped pattern but `owner_id` may be NULL (= unclaimed, `is_claimed` is generated); owner changes (claims/transfers) are allowed only for privileged callers, never `authenticated`/`anon`. Why: PRD claims + ownership protection.
- Inside SECURITY DEFINER triggers, identify the caller with `current_setting('role')`, not `current_user`. Why: definer functions report the owner as current_user.
- Slugs are generated once from the full address (street, unit, city, state, ZIP), unique per market, and never from the title; browsers cannot change them. Why: stable `/l/:slug` URLs.
- Pricing lives only in `listing_arrangements` rows (one per arrangement, own price/basis/billing period/terms); `per_sq_ft` only on Commercial. Mixed-use = Commercial + `is_mixed_use`. Why: independent terms per arrangement.
- Lifecycle visibility comes from `listing_is_searchable()` (active only) and `listing_detail_visible()` (active/pending/leased/expired). Why: one source for search vs detail pages.
- Public listing reads go through server code with the admin client, filtered by the hostname's market; browsers get no anon access. Why: strict market compartmentalization.

## Server bootstrap
- No MFA/passkeys/WebAuthn (deferred by PRD v1.5); sensitive admin operations use action-scoped emailed codes in `src/lib/step-up.server.ts` (actions in `step-up-rules.ts`). Why: email step-up is required, login MFA is out of MVP.
- FLM password recovery reuses the regional `email_actions` flow, limited to the designated Master Admin email and recovery kind on the management host. Why: one host-bound single-use recovery path.
- The FLM homepage uses the scoped `.theme-command` tokens in `src/styles.css` (dark charcoal + golden yellow). Why: Executive Command Center styling without affecting regional sites.
- Run `scripts/production/smoke.py` with a fresh domain manifest and private per-host sessions after publishing. Why: real-host browser checks catch deployment-only failures while retaining lifecycle gates.
- Gate 2 admin editing rules: `src/lib/AGENTS.md`.
- FLM Command Center (`/admin`, `/admin/account`) uses `CommandShell`; sidebar items come from `NAV_ITEMS` in `src/lib/dashboard-rules.ts` and list only built modules; market context is the `market` search param, unknown values mean All Marketplaces. Why: owner rule, no placeholder modules or dashboard customization.
