# Admin editing (Gate 2)
- Listing edits go only through `admin_save_listing` (service_role-only, Master Admin actor, bound market, optimistic `updated_at`), called by `saveListingAdmin`. Why: listing, arrangements and media save atomically and structural fields (market, slug, owner, parent, node type) stay protected.
- Editor fields come from `EDITOR_SECTIONS` in `src/lib/listing-editor-rules.ts`; `attributes` are merged, never replaced, and arrangement `terms` round-trip untouched. Why: the future Field & Filter Manager can supply definitions without editor rework.
- Admin vs visitor presentation comes from `requestViewerMode` (verified cookie session + `fl_view` cookie); every public read applies `detailVisibleFor(row, mode)`. Why: View as Visitor must enforce anonymous data rules, not just hide controls.

# Session recovery and marketplace switching
- Cookie sessions (Prelaunch gate, SSR admin, server fns) go through `verifyOrRecoverSession` in `src/lib/session-recovery.server.ts`: HttpOnly host-only `fl_at` + `fl_rt`; an expired access token is never trusted, the refresh token is spent single-flight (`session_refresh_flights`) and the new token verified before the `session_markets` check; the browser and cookies are reconciled to the newest pair by `reconcileSession`. Why: silent recovery without SSO or reliance on the provider's refresh grace period.
- Only page views (document requests, in-app navigation via `recordActivity`) renew the 30-day inactivity window; refreshes and background calls never do. Why: owner rule.
- Marketplace switching uses `?fl_nav=admin` only as a routing hint (sign-in redirect / strip), never authorization; `return_to` passes `safeReturnTo`. Why: no credentials in URLs, no open redirects.
- Switcher badges come from `fl_cid` (HttpOnly host-only cookie, adopted from `?fl_cid=` on a switch link then stripped by a 302) matched to `session_markets.client_instance_id`; it is informational only and never authorizes. Why: browser-specific SWITCH/SIGN IN without SSO or user-only DB inference.

# FLM Command Center (Gate 3A)
- FLM Command Center (`/admin`, `/admin/markets`, `/admin/account`) uses `CommandShell`; sidebar items come from `NAV_ITEMS` in `src/lib/dashboard-rules.ts` and list only built modules; market context is the `market` search param, unknown values mean All Marketplaces. Why: owner rule, no placeholder modules or dashboard customization.

# Market Manager (Gate 3B)
- Market configuration goes through `market-manager.server.ts` behind `requireCommandAdmin` (management host + Master Admin session bound to FLM); geography writes use the service_role-only `admin_*` SQL helpers. Why: browsers never touch market config tables.
- Cities/communities and neighborhoods/districts live in `market_locations` (`kind`, neighborhood `parent_id` must be a community in the same market); `market_local_areas` and the term "Local Area" are retired. Why: owner terminology and explicit parent associations.
- Status changes are validated by `transitionBlockers` in `market-manager-rules.ts`; draft displays as "Being Provisioned" via `marketStatusLabel`. Why: simple transition validation instead of a readiness UI.
- Geoapify is called only from `geoapify.server.ts` with `GEOAPIFY_API_KEY`; boundary previews reuse `ListingMap` (MapLibre) with its `boundary` prop. Why: one map stack, key stays server-side.
- A city Primary Location is also the marketplace's `is_primary` community row (set atomically by `admin_set_primary_place`); counties discover cities via the Boundaries API, regions rely on GeoJSON. Why: one record per place and a neighborhood parent without duplicates.
- Neighborhood uniqueness is per parent (`market_id, kind, parent, slug`); discovery/import screening lives in `screenDiscovery`. Why: same names under different cities, no duplicate imports.
- Geography components ignore responses after unmount and the config page remounts per marketplace (`key` = slug). Why: switching marketplaces must not leak state or late API results.

- Domain provisioning is checked by `domain-verify.server.ts`: public hostname only, DNS-over-HTTPS must return only public addresses, HTTPS with runtime certificate validation, `redirect: "manual"` (any 3xx fails), and an HMAC proof (key = market id, over host + nonce) from `VERIFY_PATH`, answered in `src/start.ts` before lifecycle gates. Creation records the result but never blocks; Prelaunch/Live run a fresh primary check inside `setStatus`. Why: verify DNS, TLS and correct marketplace without SSRF or leaking market ids.
- Confirmations use `useConfirm` (`components/admin/ConfirmDialog.tsx`), never `window.confirm`; native selects get the global chevron rule at the end of `src/styles.css`. Why: owner UI standard.

# Gate 3C/3D
- FLIF hosts live in server-only `directory_hosts`, never `markets`/`market_domains`; `lookupDirectoryHost` handles primary/www before unknown-host routing. Why: a marketing directory has no marketplace identity or inventory.
- Coming Soon copy/network maintenance/statewide group are in `network_settings`; per-market maintenance/group mappings stay on `markets`. Middleware returns branded 503 maintenance before lifecycle serving, with verified Master Admin and webhook exceptions. Why: centralized controls without weakening host isolation.
- All marketing writes use `subscription.server.ts` and native MailerLite account double opt-in; no status/double_optin override, Resend confirmation, or custom tokens. Subscriber/group/consent/webhook tables are service-role-only. Why: one consent and synchronization contract across every source.
- MailerLite webhook HMAC uses the raw body and generated secret in server-only settings; identical bodies dedupe by SHA-256. Group removal never changes global status, and activation excludes explicitly removed groups. Why: reliable synchronization without loops or re-subscription.
- Client-reachable functions import session middleware from `domain-session.middleware.ts`; its stripped server callbacks dynamically load `domain-session.server.ts`. Why: static server imports block browser hydration.
- Marketplace IDs from browsers are validated with `marketIdSchema` (`subscription-input.ts`), never `z.string().uuid()`; consumer subscription functions parse with `parseSubscriptionInput` and return through `safeSubscription`. Why: seeded IDs are valid PostgreSQL uuids but not RFC-versioned, and consumers must never see validation objects, database or provider errors.
- Consumer-facing copy never names the email provider; the 503 maintenance page and Coming Soon carry the FLIF network attribution. Why: owner copy standard.
