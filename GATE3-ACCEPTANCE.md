# Phase 2 Gate 3 — correction acceptance report

Date: December 8, 2026. Baseline: reconciled PRD v1.1 and approved Daytona Beach/Miami Beach visual designs.

## Implemented corrections

| Requirement | Result |
| --- | --- |
| Approved mapping architecture | MapLibre GL JS 6.21.0, OpenFreeMap Positron vector style, explicit Vite worker URL, attribution retained. Leaflet and its types removed. No tile API key or paid map service added. |
| Commercial rate display | Shared $/SF/YR and $/SF/MO control on commercial search, featured commercial section, saved commercial listings and commercial detail pricing. Default annual; localStorage preference is per browser origin and survives reload. Cards and all map price pills use the same preference. |
| Accurate conversions | Monthly per-SF × 12; annual per-SF ÷ 12. Precision retained until two-decimal display. Each simultaneous arrangement converts independently. Total/non-per-SF amounts remain unchanged. Unsupported billing periods are not converted. Sorting and advertised-period filters remain based on existing rules, independent of display preference. |
| Preserve advertised terms | No pricing/arrangement database writes. Detail Policies tab retains explicitly labelled advertised rates, original billing periods, lease structures, deposits and term limits. |
| Saved unavailable inventory | Saved lookup uses public detail visibility, not active-search eligibility. Leased and expired saves remain visible and have “Unavailable · Leased/Expired” labels. Previously published pending listings remain eligible; unpublished pending, draft, inactive and archived listings are excluded. Active search still excludes unavailable inventory. |
| Listing-only galleries | Galleries read only listing_media associations for the exact listing and market, with cover-first/sort ordering. No type-based or unrelated fallback gallery images. Layout supports zero through five preview images and all associated images in the photo dialog. |
| Design/security preservation | Existing tokens, layouts, category filters, 50/50 desktop search structure and mobile Map/List toggle retained. Hostname-derived market resolution, Prelaunch gate, RLS, session binding, ownership protections, noindex and no-store protections unchanged. |

## Evidence and regression results

- **42 tests passed in seven test files** using `bunx vitest run --maxWorkers=2`.
- New regression cases cover annual/monthly conversions, no total-rate conversion, independent arrangements, original terms, saved lifecycle visibility, listing/market photo association, remembered preference, and saved-server query scoping/refusal.
- Saved-server tests execute the real function handler with mocked database/market dependencies; both market IDs are asserted. These are not live signed-in acceptance tests.
- **Permanent database regression gate passed:** the body of `scripts/phase1/isolation.sql` was executed through the database SQL tool and returned `ALL 22 CHECKS PASSED (rolled back, no data kept)`. The final exception is intentional rollback evidence, not a failing test. No schema or policy changes were made.
- **Compilation:** latest observed build entry reports `build OK`.
- **Browser controls:** isolated tests of the actual map/gallery/rate controls passed at 1440×1000 and 390×844. OpenFreeMap style/tiles loaded; map zoom and marker selection worked; annual/monthly marker and price values agreed; original advertised rate stayed unchanged; preference survived reload; photo counts 0–5 and dialog image counts were verified. No page errors observed.
- Screenshots were inspected for the loaded desktop map, five-image gallery, and mobile gallery. Temporary harness/scripts/screenshots remain outside the app under `/tmp/browser/gate3`; no diagnostic route or fixture was added to the application.
- Database read confirmed zero existing listing_media rows. Current listing galleries therefore correctly show “No listing photos available”; no images were generated, assigned to inventory, or added to the database. Existing explicitly illustrative card/neighborhood placeholders remain.

## Acceptance limitation and owner UAT

**Implementation and available regressions passed; final Gate 3 acceptance remains with the owner.**

An attempted temporary test-user session was authenticated but had no `session_id` claim. It cannot satisfy the existing session-market binding/Prelaunch gate. No fake binding, role elevation, market-status change, or access bypass was introduced. Therefore updated regional homepage → search → listing → saved flows have **not** been verified end-to-end under a valid signed-in regional session this turn. Browser control fixtures are not a substitute for that check.

After publishing the corrections, verify while signed in on each actual regional domain:

1. Open commercial search. Annual is the initial default; change to monthly, open a listing, return to search and reload. Cards, detail prices and map pills should agree and remember the selection.
2. Daytona `900-industrial-way-daytona-beach-fl-32117`: advertised $1.10/SF/MO → $13.20/SF/YR. `210-main-st-daytona-beach-fl-32118`: advertised $24.00/SF/YR → $2.00/SF/MO. Independent arrangements for Beville Suite 210 show $27.00 and $22.00/SF/YR respectively.
3. Save Daytona leased `77-seabreeze-blvd-daytona-beach-fl-32118`, expired `1500-beville-rd-unit-bldg-a-suite-120-daytona-beach-fl-32114`, and Miami leased `1500-bay-rd-miami-beach-fl-33139`. Each remains in its domain's Saved Listings with an unavailable label, opens its detail, and is absent from active search.
4. Confirm current listing galleries have no unrelated photographs; open the map on desktop and via mobile Map/List toggle. Verify tiles/attribution, price-pill selection and the unchanged page layout.

Current media projection accepts associated absolute HTTPS image URLs. No storage bucket/upload workflow exists yet; object-path URL resolution belongs with the authorized listing-media workflow, not an invented bucket in this correction.

## Carry-forward items and boundaries

- Final owner UAT/acceptance of these corrections is outstanding. No subsequent phase or ForLeaseManager.com implementation began; no publication was performed in this turn.
- Centralized Master Admin domain, MFA/SSO/network sign-out remain in Master Admin & Operations with separate authorization.
- Account login-form flash remains deferred to account dashboard development.
- Default auth recovery email hardening and actual platform-recovery-session validation remain mandatory before commercial launch.
- Retain POC diagnostics until their removal/security is authorized before launch; permanent regression suite retained.
- New-market provisioning, maximum domain capacity and cache isolation if caching is enabled remain deferred.
- Real imagery, actual geographic boundaries, listing editing geographic validation and Geoapify workflows remain in their authorized phases. Temporary neighborhood names/imagery are unchanged.
- Development credit usage was not measured; no new image-generation credits or additional paid map service were used.
## Final UX refinements (post owner UAT, December 8, 2026)

| Refinement | Result |
| --- | --- |
| Platform toast system | One shared `Toaster` mounted in the root layout and a `notify.success/error/warning/info` helper (`src/lib/notify.ts`). Bottom-right on desktop, bottom-center on mobile (<768px), auto-dismiss after 5 seconds, no close button. |
| Inquiry submission | Success and send-failure now show toasts. Layout unchanged ("Your inquiry was sent." status remains). Empty-message validation stays inline under the field. Duplicate submission blocked by a disabled button plus an in-flight guard. |
| Mobile category selector | On search below the desktop breakpoint, Residential/Commercial sits in its own full-width row with two equal 50% options; all other filters follow below. Desktop row unchanged. |
| Mobile map padding | Below the desktop breakpoint the map fits pins with extra padding (top 80, bottom 112, sides 72 px) so price markers clear the zoom control and the floating Map/List button. Desktop padding unchanged. |

Evidence: 43 tests passed in eight files (new: every toast kind uses a 5-second duration). Build OK. Browser harness at 1440×1000 and 390×844: toast centered on mobile and right-aligned on desktop, no close button, gone after 5 seconds; mobile tabs 169px each in a 350px row with filters below; all four mobile price markers fully inside the padded map area; no page errors. As before, signed-in inquiry sending on the live domains is verified by the owner, not by tooling.
