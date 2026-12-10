# Master Admin Gate 2 — Regional administrative toolbar and contextual editing

## Implemented
- Slim Executive Command Center toolbar on regional domains, shown only to a verified Master Admin with a session bound to that domain: FLM link, Live/Prelaunch marketplace switcher (plain navigation; independent per-domain sessions retained), route-aware Edit Listing, View as Visitor, account menu with local and network-wide sign-out. Absent for anonymous and customer accounts and on ForLeaseManager.com.
- Contextual Edit controls on listing cards (homepage, search) and listing detail pages.
- One reusable listing editor: 90% desktop / full-screen mobile dialog, persistent header (title, address, status), accordion sections from existing fields (Property Basics, Address & Location, Space & Physical Specs, Listing Status & Availability, Rental Arrangements, Photos & Media), persistent Cancel/Save footer, discard confirmation, navigation and browser-close guards, 5-second toast and in-place refresh.
- Atomic save via database function `admin_save_listing`: listing, all arrangements and all photos commit together or not at all; server-only; Master Admin actor; listing must belong to the bound market; stale editor copies rejected. Market, slug, owner, parent and listing type are not editable; boundary, hierarchy, mixed-use and per-SF rules remain enforced by the database.
- View as Visitor: host-only cookie switches server reads to anonymous visibility rules (draft/inactive/archived and never-published pending listings return 404, child spaces filtered the same way); all admin chrome hidden except a "Return to Admin" pill; sign-in session untouched. Prelaunch markets remain reachable only with the verified tester session.
- Field & Filter Manager compatibility: data-driven field sections, `attributes` merged (unknown keys preserved), arrangement `terms` preserved.

## Corrections found during testing
- Saving any listing photo failed in the database (a shared rule read an arrangement-only field on photo rows). Fixed; protections unchanged.
- Child spaces on a listing page now use the same visibility rule as the listing itself (previously-published Pending spaces were missing).

## Acceptance evidence
- 71/71 automated tests (14 new Gate 2: visitor-mode visibility, structural-field and forged-id rejection, category pricing rules, photo rules, error messages).
- 34/34 permanent rollback database checks (7 new: browser role cannot call save, non-admin rejected, cross-market rejected, failed arrangement rolls back the whole save, out-of-boundary edit rejected with no change, stale save rejected, successful save replaces arrangements/photos while keeping structure and unknown attributes).
- Clean typecheck. Local browser check: signed-out visitors see no toolbar or pill and get 404 on the Prelaunch homepage, no page errors.

## Production (December 10, 2026, revision 95990dc)
- Published; new build confirmed served on daytonabeachforlease.com.
- Fresh six-host manifest: 6/6 anonymous smoke checks passed (three sign-in pages rendered, three www 301s preserving path and query); lovable.app returns 404. Authenticated checks remain outstanding (no genuine per-host sessions).
- Security scan: no findings.

## Outstanding limitations
- Signed-in toolbar, editor and View as Visitor UAT must be done by the owner: automation cannot create a genuine market-bound session.
- Photos are added by https address; file upload is not part of this gate.
- Location is edited as latitude/longitude; no address geocoding.
- Homepage and Search remain Active-only in admin mode; non-public listings are reached by their /l/ address.
- Obsolete passkey tables and custom development preview remain deferred as previously documented.

## Gate 2 corrections (owner UAT, Dec 10 2026)
- Toolbar: per-marketplace "Sign in" link in the switcher; removed the "Use Edit on any listing card" hint; dropdowns size to full names and emails; Edit Listing never wraps; toolbar fits mobile width (cause of the listing page's horizontal overflow).
- Editor: one section open at a time, Previous/Next section navigation, heavier section headings, human-readable option values, edge-to-edge full-screen on mobile.
- Mobile listing page: Edit Listing and Save sit on their own row above the title and address.

### Approved deferrals
- Parent building reassignment and structural listing conversion → FLM Listings Manager.
- Photo uploads, automatic geocoding, conditional field applicability, authenticated saved-listing sync → their respective development phases.

## Session recovery and marketplace switching (December 10, 2026)
- Expired access tokens are never trusted; the refresh token is spent once (single-flight) and the new token verified before the domain binding check.
- Browser and server cookies reconcile to the newest verified pair; other tabs follow via storage events; supabase-js serializes refreshes across tabs.
- Only page views renew inactivity; refreshes and background calls do not.
- Marketplace switcher links carry only `?fl_nav=admin`; unauthorized visitors without it still see the unavailable page; Live stays public; `return_to` is restricted to same-site paths.
- Results: 104/104 unit tests (32 new), 36/36 isolation checks.
