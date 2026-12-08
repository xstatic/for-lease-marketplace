# Roadmap (Phase 1 — Foundational Architecture)
- [x] Market lifecycle, domain roles, sender name/address, local areas, referrals
- [x] Profiles, protected roles (Master Admin, UAT Tester), account types per membership
- [x] Reusable isolation helpers and boundary trigger; permanent isolation suite (10/10 passed)
- [x] Permanent regional sign-in pages (/account, /auth/confirm)
- [x] UAT Tester granted to the 3 Gmail test accounts
- [x] Master Admin granted to admin@forleasemanager.com
- [x] Live UAT: Prelaunch gate, redirects, Suspended status, noindex verified on both domains

## Pre-launch items (not Phase 1)
- Resolve platform default recovery email (U3) and validate a real platform recovery session
- Remove or secure public POC diagnostic pages
- Full new-market provisioning test; max custom-domain capacity; cache isolation if caching is enabled

## Phase 2 Gate 2 — Design system and Daytona homepage only
- [x] Shared design tokens, typography, logo, property cards, homepage, truthful copy and attribution
- [x] Market-scoped inventory read and Live-only directory without changing security or schema
- [x] 23 automated tests and isolated desktop/mobile visual checks
- [x] Signed-in Master Admin homepage access manually verified by owner
- [x] Owner visual review approved for Daytona Beach and Miami Beach

## Phase 2 Gate 3 corrections — authorized December 8, 2026
- [x] Replace Leaflet/raster tiles with MapLibre GL JS/OpenFreeMap
- [x] Persist annual/monthly commercial per-SF display preference; preserve advertised terms
- [x] Retain leased/expired saved listings with unavailable labels
- [x] Use only listing-associated gallery images with adaptive layouts
- [x] Regression tests and Gate 3 acceptance documentation (42 automated + 22 database checks passed)
- [ ] Final owner UAT and Gate 3 acceptance (owner review required)

## Master Admin & Operations Gate 1 — authorized December 8, 2026
- [ ] ForLeaseManager.com primary/www routing as a dedicated management domain
- [ ] Public management login and data-driven Live/upcoming market directory
- [ ] Independent per-domain sessions with rolling 30-day inactivity expiry
- [ ] Optional passkey MFA, action-scoped email step-up, local/network sign-out
- [ ] Correct authenticated /account initialization without weakening session binding
- [ ] Regression, security and acceptance evidence; owner real-domain UAT

## Later gates (not authorized)
- Gate 2: regional administrative toolbar and contextual editing
- Gate 3: FLM dashboard, market operations, launch readiness, maintenance and email marketing

## Carried-forward items
- Pending detail eligibility must require previous publication and PRD eligibility; address corrections must remain available to Master Admin when editing is developed
- Actual listing editing geographic validation; no temporary interface
- Authorized real imagery and geographic boundaries before launch; current inventory/images and boundaries are test-only
- Account login-form flash deferred to account dashboard development
- ForLeaseManager.com/MFA/SSO/network-wide sign-out deferred to Master Admin & Operations
- Signed-in regional correction UAT is blocked for automation by missing session_id in test-tool sessions; owner verification required
