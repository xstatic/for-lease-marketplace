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
