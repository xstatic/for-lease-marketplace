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
- [x] Final owner UAT and Gate 3 acceptance (both markets approved)

## Master Admin & Operations Gate 1 — authorized December 8, 2026
- [x] ForLeaseManager.com primary/www routing as a dedicated management domain
- [x] Public management login and data-driven Live/upcoming market directory
- [x] Independent per-domain sessions with rolling 30-day inactivity expiry
- [x] Action-scoped email step-up, local sign-out and Master Admin-only network-wide sign-out
- [x] Correct authenticated /account initialization without weakening session binding
- [x] 51 automated tests, 26 rollback database checks, clean typecheck/build and local real-host browser checks
- [ ] Owner real-domain sign-in, reset email, persistence and sign-out UAT after publishing

## Gate 1 final corrections — authorized December 9, 2026
- [x] Global authentication-provider logout with the validated user JWT and strict 204-only success handling
- [x] Successful network-wide sign-out returns to the appropriate sign-in experience
- [ ] Remove the three empty, dependency-free obsolete passkey tables — the updated agent permission still rejects the removal
- [x] FLM tiles use configured marketplace names and golden-yellow “NEW MARKET COMING SOON!” status
- [x] 57/57 automated regressions and all 27 permanent rollback isolation checks passed
- [x] Published; all six anonymous production smoke checks passed, including three sign-in pages and three www redirects
- [x] Default development-preview hostname: deferred; no supported secure project setting is available

## Master Admin Gate 2 — regional toolbar and contextual editing — authorized December 10, 2026
- [x] Master Admin-only toolbar: FLM link, Live/Prelaunch marketplace switcher, route-aware Edit, account menu with local and network-wide sign-out
- [x] Reusable listing editor (existing fields, data-driven sections) with dirty-state guard and atomic listing + arrangements + photos save
- [x] View as Visitor enforces anonymous detail visibility; Prelaunch access still requires the verified tester session
- [x] 71 automated tests and 34 permanent rollback database checks
- [ ] Owner signed-in UAT of the toolbar, editor and View as Visitor on both regional domains

## Later gates (not authorized)
- Gate 3: FLM dashboard, market operations, launch readiness, maintenance and email marketing

## Gate 1 production correction — authorized December 8, 2026
- [x] Explicit reflect-metadata dependency, sequenced bootstrap and standalone production metadata vendor group
- [x] 53 automated regressions and 26 permanent rollback database checks
- [x] Published correction; rendered sign-in pages on all three primary hosts and correct redirects on all three www aliases
- [x] Permanent production smoke testing acceptance procedure for every development gate
- [ ] Authenticated production homepages on all three domains — blocked by unavailable genuine per-host sessions; owner sign-in UAT required

## Carried-forward items
- Pending detail eligibility must require previous publication and PRD eligibility; address corrections must remain available to Master Admin when editing is developed
- Actual listing editing geographic validation; no temporary interface
- Authorized real imagery and geographic boundaries before launch; current inventory/images and boundaries are test-only
- SSO remains deferred to Future Roadmap under PRD v1.4; independent domain sessions are the MVP architecture
- Signed-in regional correction UAT is blocked for automation by missing session_id in test-tool sessions; owner verification required

## Gate 2 corrections — authorized December 10, 2026
- [x] Toolbar sign-in path, hint removed, wider dropdowns, no-wrap Edit Listing, mobile fit
- [x] Editor single section, Previous/Next, heavier headings, readable values, full-screen mobile
- [x] Mobile listing action row; horizontal overflow fixed
- Deferred: parent reassignment & structural conversion → FLM Listings Manager; photo uploads, geocoding, conditional fields, account saved-listing sync → respective phases

## Session recovery and marketplace switching — authorized December 10, 2026
- [x] Shared silent recovery (HttpOnly access + refresh cookies, single-flight refresh, verified before access)
- [x] Browser/cookie token reconciliation across tabs, hydration and concurrent requests
- [x] Only page views renew the 30-day inactivity window
- [x] Switcher: no Sign in links; credential-free `fl_nav=admin` intent; validated `return_to`
- [x] Permanent tests (session-recovery.test.ts) and isolation checks 35–36
- [ ] Owner UAT on the live domains (needs owner sign-in)

## Switcher authentication badges (done)
- Green SWITCH / red SIGN IN badges per browser; checkmark for current marketplace; browser id stripped from URL.

## Gate 3A — FLM Command Center shell (authorized December 10, 2026)
- [x] Fixed responsive Executive Command Center layout, collapsible mobile sidebar showing only available modules
- [x] All Marketplaces / single-market context selector kept in the URL across Overview and Security
- [x] Overview cards from real data: marketplace status, listing inventory, members and inquiries, recent security events
- [x] 112 automated tests and the full 37-check isolation suite passed
- [ ] Owner UAT of the signed-in Command Center on forleasemanager.com

## Gate 3A UAT corrections — authorized December 10, 2026
- [x] Dashboard grid: three desktop columns, two tablet columns, one mobile column
- [x] Geographic-only market names in administration; consumer branding unchanged
- [x] Dark-only administrative presentation and restored desktop sidebar collapse
- [x] Restored palm-tree logos and regional subtitles on public FLM tiles
- [x] 115 automated tests and the complete 37-check rollback database suite passed
- [ ] Production smoke checks and publish

## Gate 3B — Market Manager (authorized December 11, 2026)
- [x] Market Manager table + domain-only Add New Marketplace
- [x] Tabs: General (status validation, domains), Geography, Branding, Email, SEO
- [x] Geoapify Primary Location, 25-mile discovery, neighborhoods with parents, import, edit, bulk paste
- [x] Boundary generation from community outlines + GeoJSON fallback, MapLibre preview
- [x] "Local Area" retired (market_locations); FLM tile brand headings; sidebar chevron spacing
- [x] 38-check database suite + automated tests
- [x] UAT fixes: City/County/Region search, county-wide discovery, unchecked results, no duplicates, primary city as parent, outlines recovered, Primary-based boundaries, per-parent neighborhood names, marketplace switch reset; 39-check suite
- [ ] Owner UAT (signed-in Master Admin)

## Gate 3C/3D — Coming Soon, Maintenance, Email Marketing & FLIF (authorized December 13, 2026)
- [x] Reusable centrally managed Coming Soon pages with native MailerLite double opt-in
- [x] Marketplace and network maintenance controls with 503 responses and Master Admin access
- [x] Email Marketing Manager, shared subscription sync, signed webhooks and subscriber export
- [x] Dedicated FLIF directory hostname, branding, canonical metadata and subscriptions
- [x] Registration consent and Account Email Preferences
- [x] Approved account-menu, domain, status-color and footer housekeeping
- [x] 148 automated regressions, all 46 permanent isolation checks, clean builds, security scan and connected-host smoke tests
- [x] Published and live FLIF, Coming Soon, redirect and maintenance restoration verified
- [ ] Owner signed-in FLM UAT; register the webhook in Email Marketing and verify live confirmation/unsubscribe delivery (test-tool sessions lack domain binding)
- [ ] Brevard external DNS remains unresolved; configure DNS before its domain can provision
