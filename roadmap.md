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
- [ ] Signed-in homepage end-to-end verification (test tool lacks session_id; needs owner regional sign-in)
- [ ] Owner visual review (after implementation; no later gates authorized)

## Carried-forward items
- Pending detail eligibility must require previous publication and PRD eligibility; address corrections must remain available to Master Admin when editing is developed
- Actual listing editing geographic validation; no temporary interface
- Authorized real imagery and geographic boundaries before launch; current inventory/images and boundaries are test-only
