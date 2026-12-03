# Phase 1 — Foundational Architecture (plan)

PRD reference: Q72 Phase 1 "foundational architecture / database / isolation". Builds on the validated POC; Phase 2 (design / public marketplace) and later phases are out of scope.

## Goal
Turn the POC's proven market, session and boundary mechanisms into the permanent data foundation every later phase builds on, without building listings, search, maps UI, billing, admin console or content features.

## What is reused unchanged
- Hostname → market resolution on the server, unknown host 404, no default market.
- Session-to-market binding, active-membership checks, immediate revocation.
- Regional Resend email flow with single-use, host-bound links.
- PostGIS boundary column and database-level boundary trigger.
- Per-host SEO, sitemap, robots; no-store and noindex on every response.
- www → root 301 (now expressed through domain roles, below).

## Work items (build order, cheapest risk first)

1. Market model completion
   - Market lifecycle status: Draft, Prelaunch, Live, Suspended, Archived (Q64), replacing the POC on/off flag. Draft/Prelaunch are not publicly served; Suspended shows a temporary-unavailable page; Archived is not served. noindex stays on every market regardless of status until launch.
   - Domain roles: primary, redirect, reserved. Redirect domains 301 to the market's primary domain; reserved domains return 404. Replaces the POC redirect column with the same behaviour.
   - Market sender identity: separate sender display name and address per market (mandatory rule: "Daytona Beach For Lease <no-reply@daytonabeachforlease.com>"). The internal project name never appears in consumer output.
   - Local areas: a market may contain multiple cities/local areas (name, slug, optional boundary). Structure only; no landing pages.
   - Related-market referrals: configurable links between markets. Structure only.

2. Accounts and roles foundation
   - Profiles table created on sign-up.
   - Roles in a protected user_roles table with a Master Admin role, checked by a security-definer function; never from editable profile data.
   - Account type on each market membership: Renter, Landlord, Brokerage (Q-approved account architecture). Licensed broker/agent designation is a flag only; no verification workflow.
   - Master Admin can read all markets through authorized server-side access only; privileged keys never reach browsers.

3. Reusable isolation pattern
   - One set of database helper functions (current bound market, active membership, owner, Master Admin) used by every future market-scoped table's row-level policies.
   - The boundary trigger becomes a reusable function any future location-bearing table can attach.
   - A written table template in AGENTS.md: every market-scoped table carries market_id, uses the helpers, and must pass the isolation test suite.

4. Production sign-in flows (regional)
   - Promote the POC account flow into permanent per-market sign-up, confirm, sign-in, sign-out, password reset and join-this-market, reusing the existing server functions and Resend sending. Plain, unstyled pages; branded design is Phase 2.
   - U3 stays a documented limitation; no change to the platform default recovery email in this phase.

5. Isolation test suite (kept permanently)
   - Automated tests covering: market resolution and lifecycle serving rules, domain roles, cross-market read/write denial, same-market cross-owner denial, revocation, Master Admin access, boundary rejection on the reusable trigger, sender identity per market.
   - Replaces ad hoc POC scripts as the regression gate for later phases.

6. Configuration seed
   - Daytona and Miami updated to the new model (status Prelaunch, primary/redirect domains, sender names). Boundaries keep their POC values; exact boundaries remain an open PRD item configured before launch.

## Not in this phase
Listings and listing editing, Field & Filter Manager, search, map UI and geocoding providers, renter features, AI, landlord dashboard, claims, Stripe and entitlements, Master Admin console UI, setup wizard UI, content, ads, SEO Manager, social sign-in, caching, U3 resolution, any Future Roadmap item.
POC pages and POC test tables stay untouched in this phase (no POC cleanup authorized); their retirement is proposed at the start of Phase 2.

## Manual actions for you
- None expected before build. No DNS, Resend, domain or paid-service changes.
- After build: publish once so live tests can run.

## Unverified items
- Whether the hosting layer serves a Draft/Suspended response distinctly enough for UAT on a live domain (validated by setting Miami temporarily to Suspended during testing, then restoring).
- No other new platform capability is required.

## Phase 1 acceptance criteria (UAT)
1. Each lifecycle status produces its defined public behaviour on a live domain; changing status needs no code change.
2. Redirect domain → one 301 to primary; reserved domain → 404; unknown host → 404.
3. Every consumer email in the regional flows shows the market's own sender name and address.
4. Isolation suite passes in full: zero cross-market or cross-owner reads/writes; revocation immediate; Master Admin reads all markets only via server.
5. Boundary rejection works through the reusable trigger on the existing point table.
6. Sign-up, confirm, sign-in, reset, sign-out and join work on both domains with host-bound single-use links.
7. noindex and no-store remain on every response.
8. Build passes; no POC regression.

## Technical details
- Migration: `market_status` enum + `markets.status`, `markets.email_from_name`; `market_domains.role` (`primary|redirect|reserved`) with one-primary-per-market unique index, backfilled from `redirect_to_host`; `market_local_areas`, `market_referrals`; `profiles`, `user_roles` + `app_role` enum + `has_role()`; `market_memberships.account_type` enum + `is_licensed_agent`.
- Helpers: `app_current_market()`, `app_is_active_member(market)`, `app_is_master_admin()` (security definer, fixed search_path); reusable `enforce_market_boundary()` trigger function parameterised by column name.
- `src/lib/market.server.ts` extended to return status and domain role; `src/start.ts` middleware applies role/status rules; Resend sender built as `"{email_from_name} <{email_from}>"`.
- New tables follow RLS + explicit grants; market config tables stay server-only.
- Tests: vitest for pure rules; database isolation checks as a scripted suite under `scripts/` run against Cloud with temporary accounts removed afterward.
