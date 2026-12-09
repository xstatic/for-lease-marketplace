# ForLeaseManager.com — Gate 1 Acceptance Record

Date: 2026-12-08  
Scope: Notion PRD v1.4, Master Admin & Operations Gate 1 only.

## Implemented

- Added `forleasemanager.com` as a dedicated management host and `www.forleasemanager.com` as its redirect host. It is not a geographic market and has no geographic boundary.
- Public homepage has the plain “For Lease Manager” heading, centered Master Admin email/password form, no registration or password-reset flow, and a database-driven regional marketplace directory.
- Directory includes Live markets as full-color primary-domain links and Being Provisioned/Prelaunch markets as muted, non-clickable “New Market Coming Soon!” tiles. Live sorts first, then alphabetical groups. Suspended/Archived are omitted. Coverage appears when local areas are configured.
- Removed the obsolete, unconnected `POC Test Market` configuration so it cannot appear publicly. Daytona Beach, Miami Beach, POC diagnostic pages, and regression infrastructure remain.
- Only the designated `admin@forleasemanager.com` identity with the protected `master_admin` role can sign in on the management host. No SSO, cross-domain cookies, or automatic cross-domain session provisioning were introduced.
- Existing regional authentication remains available. Regional signup/recovery/listing functions reject the management host.
- Sessions are independent per domain and bound through `session_markets`. HttpOnly `fl_at` cookies now use a 30-day lifetime; authenticated visits renew `last_active_at`. Database access rejects sessions at 30 days of inactivity or after revocation.
- Added local sign-out and Master Admin network-wide sign-out. Local sign-out revokes the current domain binding. Network sign-out revokes every domain binding and calls global authentication sign-out. Existing access tokens cannot retain protected database access after revocation.
- Added optional SimpleWebAuthn passkeys, scoped to each exact domain. Once enrolled on a domain, a new password sign-in there requires a single-use, five-minute passkey grant. Touch ID/platform authenticators are supported through WebAuthn user verification.
- Passkey addition/removal requires an action- and resource-scoped, single-use six-digit email verification grant. Codes expire in five minutes; attempts and requests are throttled. Security events and passkey-change notifications are recorded/sent server-side.
- Authentication tables are server-only: anonymous and authenticated browser table privileges were explicitly revoked; RLS remains enabled.
- `/account` now has an explicit initialization state, so the login form is not rendered while existing session status is resolving.
- Added a minimal `/admin/account` security landing page for session and passkey management. The full dashboard remains Gate 3; the regional toolbar and contextual editing remain Gate 2.

## Test evidence

- **51/51 automated tests passed** across nine files, including the previous 43 regressions and new session expiration, directory ordering, management-path, and route tests.
- **26/26 database isolation checks passed** in the permanent rollback suite. New checks prove expired sessions and revoked sessions receive no market context, the management mapping is non-geographic and correctly configured, and anonymous browsers cannot read passkeys, challenges, grants, or security events.
- An initial suite run identified inherited anonymous table privileges. Migration `0009_lock_down_gate1_authentication_tables.sql` revoked them; focused privilege checks and then the complete 26-check suite passed.
- Typecheck passes. The latest preview build entry is `build OK`.
- Chromium acceptance used the real management hostname against the local server:
  - Homepage title/heading and centered sign-in rendered.
  - Exactly two current regional tiles rendered, Daytona Beach then Miami Beach, both non-clickable and marked coming soon.
  - No registration control appeared; unauthorized credentials were rejected and no `fl_at` cookie was created.
  - `/account` on the management host returned 404; unauthenticated `/admin/account` returned to `/`.
  - `www` returned one 301 to the apex with path and query preserved.
  - Management responses retained `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow, noarchive`.
  - Mobile 390px layout had no horizontal overflow; desktop and mobile screenshots were inspected. No browser page errors occurred.
  - Regional `/account` sign-in remained reachable and the anonymous Prelaunch homepage remained blocked.
- Domain checks report both management hostnames connected. Resend reports `forleasemanager.com`, `daytonabeachforlease.com`, and `miamibeachforlease.com` verified with sending enabled.

## Outstanding owner validation

Tooling does not have the owner’s Master Admin password, email inbox, or authenticator. After publishing, the owner should verify:

1. Sign in at `https://forleasemanager.com/` and confirm the temporary Gate 1 security page loads without the login form flashing.
2. Add a passkey using the emailed six-digit code; confirm the sender is **For Lease Manager `<no-reply@forleasemanager.com>`**. Complete Touch ID/WebAuthn, sign out, and confirm the next new sign-in requires that passkey.
3. Confirm valid sessions survive a browser restart. The rolling expiry boundary is automated-tested, but a real 30-day elapsed-time test has not been performed.
4. On regional domains, sign in independently as Master Admin and confirm `/account` no longer briefly shows the login form.
5. Exercise local sign-out and network-wide sign-out with sessions open on more than one domain; confirm every other domain session and outstanding protected request loses access immediately.
6. Confirm the live `www` redirect and noindex response headers after publication.

No Resend or DNS configuration remains required. No Gate 2 or Gate 3 functionality was implemented.

## Recommendation

**Gate 1 is implementation-complete and technically ready for owner UAT.** Formal acceptance should follow the real-domain sign-in, passkey, persistence, and sign-out checks above.

## Production bootstrap correction — December 8, 2026

The first published Gate 1 version failed during WebAuthn dependency initialization because `tsyringe` required the missing Reflect metadata polyfill. The correction adds explicit `reflect-metadata` dependency, awaits its `lite` entry before loading SSR, and imports it first in the passkey server module. Production testing proved imports alone were insufficient: recursive vendor grouping placed the polyfill with X.509/WebAuthn dependencies and evaluated those dependencies before the polyfill. `nitro.config.ts` now reserves a higher-priority standalone metadata vendor group. Authentication and market isolation behavior are unchanged.

Every development gate now also requires the post-publication checks in `PRODUCTION-GATE-ACCEPTANCE.md`. Anonymous sign-in rendering is not a substitute for authenticated Prelaunch homepage verification.

### Correction validation

- **53/53 automated tests passed** across 11 files. Includes a real Rolldown bundle exercising production-style recursive vendor grouping and verifying metadata initialization before WebAuthn, with no X.509 modules in the metadata chunk.
- **26/26 permanent database checks passed**, ending with `ALL 26 CHECKS PASSED (rolled back, no data kept)`; no test data retained.
- Preview build `build OK`; basic security checks reported no findings, and dependency scan reported no known vulnerabilities. A deep security audit was not requested or run.
- Correction revision **5ae5064** was published; real production Chromium checks succeeded on **2026-12-08 at approximately 22:48–22:49 UTC**. Screenshots were inspected, not merely HTTP responses.

| Domain | Production result |
| --- | --- |
| forleasemanager.com | `/` 200; For Lease Manager heading, Master Admin sign-in form, and two upcoming regional tiles rendered |
| daytonabeachforlease.com | `/account` 200 with rendered sign-in form; anonymous `/` correctly remains Prelaunch 404 |
| miamibeachforlease.com | `/account` 200 with rendered sign-in form; anonymous `/` correctly remains Prelaunch 404 |
| www.forleasemanager.com | 301 to apex preserving path/query |
| www.daytonabeachforlease.com | 301 to apex preserving path/query |
| www.miamibeachforlease.com | 301 to apex preserving path/query |

All three primary hosts retain no-store/noindex; no browser page errors occurred during successful anonymous checks. The smoke report correctly marks `full_gate_passed: false`: genuine per-domain authenticated sessions were unavailable, so protected regional homepages and the authenticated management security page still require owner UAT. No lifecycle status, role, membership, or session binding was changed to bypass that limitation. Existing passkey/email/persistence/sign-out owner UAT remains outstanding. No Gate 2 work was performed.

## PRD v1.5 Gate 1 corrections (2026-12-08)
- Removed passkeys/WebAuthn/MFA code, UI and dependencies (`@simplewebauthn/*`, `reflect-metadata`) and the metadata bootstrap. Passkey tables are empty and marked deprecated; dropping them needs the "backward incompatible database migrations" agent permission (outstanding).
- Emailed six-digit step-up retained (`src/lib/step-up.server.ts`) for the approved sensitive operations.
- FLM Forgot Password: host-bound single-use recovery link from For Lease Manager <no-reply@forleasemanager.com>, designated Master Admin email only, generic response otherwise.
- Network-wide sign-out enforced by the `requireMasterAdmin` server middleware.
- FLM homepage: Executive Command Center dark charcoal/golden-yellow theme, "Sign In", no subtitle or registration text, centered directory including incomplete rows.
- Evidence: 51 automated tests, 26/26 isolation checks, build OK; production smoke on all six hosts passed (3 sign-in pages rendered, 3 www 301s); live Forgot Password request created an FLM recovery action.
- Owner UAT outstanding: receive/use the FLM reset email, Master Admin sign-in, persistence after restart, local + network-wide sign-out.

## Final Gate 1 corrections (2026-12-09)
- Network-wide sign-out captures the exact user bearer JWT validated by authentication middleware before asynchronous work, sends it directly to the provider's global logout endpoint, and accepts only HTTP 204 as success. HTTP 400/401/403/500 and malformed tokens are explicit failures; no 403 suppression is treated as revocation. A successful provider logout revokes all sessions and refresh tokens, after which the existing client flow returns FLM to its sign-in homepage and regional accounts to their sign-in form.
- FLM marketplace tiles now use the configured marketplace display name as their top heading. Upcoming markets show “NEW MARKET COMING SOON!” in the approved golden-yellow primary token; tile layout, coverage, sorting, links and lifecycle behavior are unchanged.
- Evidence: **57/57 automated tests passed**, including six strict global-logout tests; **all 27 permanent rollback isolation checks passed** with `ALL 27 CHECKS PASSED (rolled back, no data kept)`. Chromium verified both dynamic marketplace headings, exact upcoming status text and golden-yellow computed color with no browser errors; the screenshot was inspected. Latest preview build: `build OK`.
- The three obsolete passkey tables were reconfirmed empty and dependency-free. Their removal was attempted after the owner updated the requested agent permission, but the migration gate still rejected every DROP TABLE; all three remain empty, deprecated and unused. No alternative bypass was used.
- Lovable exposes no supported project setting to select FLM as the default development-preview hostname. No hostname fallback or preview-host mapping was added; production routing, market isolation, primary hosting and public lovable.app restrictions remain unchanged.
- Published correction: production Chromium verified both configured marketplace names, exact uppercase upcoming labels and the golden-yellow `oklch(0.83 0.16 88)` computed color on FLM, with no browser errors. All six anonymous production smoke checks passed: FLM, Daytona and Miami sign-in pages rendered, and every www alias returned its path/query-preserving 301. The public Lovable hosting address still returns 404. Authenticated homepages remain outstanding because genuine per-host sessions were unavailable.
- Authenticated production global logout and refresh-token revocation still require a genuine Master Admin session; automated evidence verifies the provider contract and failure handling, not a real owner sign-out. Owner UAT must confirm the provider returns 204, the FLM sign-in page appears, and all domains' sessions/refresh tokens are revoked.
