# Stage B Plan: Session-Bound Market Security, Memberships, Regional Emails

Scope: Stage B only (V5, V6, V7, V9). It reuses the Stage A market lookup, test pages and headers. Out of scope: listings, search, maps, PostGIS, Stripe, admin console, social sign-in, Stage C items (www redirect, test-script fixes, third market).

## What gets built (minimum)

1. **Accounts:** email + password only, with email confirmation required. Public sign-up through the standard sign-in service is turned off, so accounts are created only by our server on a market's domain.
2. **Tables** (all locked to the server; browsers reach data only through the rules below):
   - `market_memberships` (user, market, joined_at, revoked_at): one row per market a user belongs to; setting revoked_at ends access immediately.
   - `session_markets` (session_id, user, market): written once at sign-in by the server and never changed.
   - `test_records` (id, market, owner, text): synthetic data used to prove isolation.
3. **Sign-in on a market domain (server):** the server reads the market from the address (Stage A code), checks the password, checks membership and creates the session plus its single market binding in one step. The browser receives the session for that domain only.
4. **Database rule:** a row is visible or writable only when (a) its market equals the market bound to the caller's current session, (b) the user currently has an active membership in that market, checked on every request so a revoked membership loses access at once, and (c) the caller owns the row (owner-level isolation inside a market). New rows get that market automatically, any market the browser sends is rejected, and a row's market can't be changed. A session with no binding (for example one created some other way) sees nothing.
5. **No membership:** signing in works, but no private data is shown, only a "Join this market" prompt. Joining sends a confirmation email from that market. The membership is created only when the link is opened on that market's domain. Nothing is copied between markets.
6. **Emails through Resend, one sender per market:** mail.daytonabeachforlease.com and mail.miamibeachforlease.com. Our server creates the one-time links for sign-up confirmation, password reset and the join confirmation, and sends them from the matching market's sender and branding. Each link points back to that market's domain, and opening it there finishes the action and binds the session.
7. **Test page `/poc-check/account`:** minimal sign-up, sign-in, sign-out, reset and join forms. It shows the bound market, memberships and the user's `test_records`. Synthetic text only.
8. **Test script** (kept in the repository) that uses real accounts and direct calls to the database interface, plus an email-header check.

## Genuinely unverified platform capabilities (checked first, before most of the build)

- U1: The sign-in token carries a stable session ID, including after token refresh. If not, fallback: all market data goes through server functions and direct table access is removed. That fallback changes the design, so I stop and report first.
- U2: With public sign-up off, the server can still create users and generate confirmation, reset and magic links without the platform sending its own email.
- U3: Password-reset requests made directly to the sign-in service, bypassing our server, may still send the platform's default email. I'll test whether they can be blocked. If they can't, I'll record it as a known limitation for your decision; it won't be patched with a workaround.
- U4: Lovable Cloud's own email sending is left switched off, so it doesn't conflict with the Resend DNS records.

## External service setup

- Resend Free tier (you've confirmed it covers the two sending domains needed). No paid subscription is used. If the free tier blocks a test, I stop and report instead of upgrading.
- Two sending subdomains verified in Resend, with SPF, DKIM and a DMARC record.

## Manual steps for you, in order

1. Approve this plan.
2. Create the Resend account on the Free tier.
3. In Resend, add the domains mail.daytonabeachforlease.com and mail.miamibeachforlease.com.
4. Add the DNS records Resend shows for each domain at your DNS provider, plus a DMARC record (`_dmarc.mail…`, `v=DMARC1; p=none`). Don't change the existing website records.
5. Wait until both show Verified in Resend.
6. Connect Resend when I show the connect card in chat.
7. Give me the 3 dedicated test email addresses on your domain: one Daytona-only user, one Miami-only user and one user in both markets.
8. Open the confirmation emails when I ask, or forward me their links, because some steps need a real inbox.

## Gate 2 acceptance criteria (each needs measured evidence)

Session and isolation (direct database-interface calls with real tokens):
- B1: A Daytona session reads 0 Miami rows; a Miami session reads 0 Daytona rows.
- B2: Inserting a row with a forged market ID is rejected, or the row is stored under the bound market.
- B3: Updating a row to move it to another market is rejected.
- B4: A Daytona session token sent to the Miami domain or to Miami data gives no Miami access.
- B5: A user in both markets gets two separate sessions, and each sees only its own market's rows.
- B6: Signing in on a market without membership gives a session that reads 0 rows, plus the Join prompt.
- B7: A session created outside our server (no binding) reads 0 rows.
- B8: After a token refresh, the session keeps the same single market.
- B10: With membership revoked (session still valid), the next request reads 0 rows and writes are rejected; restoring the membership restores access.
- B11: Two users in the same market: user A can't read, update or delete user B's records (0 rows returned / affected).
- B9: Signing out on one domain leaves the other domain's session as it was. Browser storage is per domain, with no shared login.

Email:
- E1: Every email type (confirm, reset, join) comes from the correct market's sender, with the correct name and branding, and its links point only to that market's domain.
- E2: SPF, DKIM and DMARC all show pass in the received message headers, for both markets.
- E3: A Daytona link opened on the Miami domain fails without changing anything. Used or expired links fail.
- E4: Joining a second market creates that membership only after its own email confirmation.
- E5: No platform-default email is sent through our flows. U3 result recorded.

Regression: Stage A T1–T5 still pass (headers, noindex, hostname resolution).

Gate 2 passes when B1–B11 and E1–E5 pass, or a limitation is documented and you accept it.

## Gate 2 report (then I stop)
Results with raw evidence (status codes, row counts, email headers), U1–U4 findings, development credits used, open issues and a pass/fail recommendation.

## Order of work (cheapest risk first)
1. U1/U2 spike with the tables and one test account, no email. If U1 fails, I stop and report.
2. Server sign-in + binding + database rules, then B1–B11.
3. Resend sending + links, then E1–E5.
4. Report.

## Technical details
- Helper `current_market_id()` (security definer, fixed search_path) returns the market from `session_markets` where session_id = `auth.jwt()->>'session_id'`. RLS on `test_records`: `market_id = current_market_id() AND owner_id = auth.uid() AND has_active_membership(auth.uid(), market_id)` (security-definer helper reading `market_memberships` where revoked_at is null), for select/insert/update/delete. A column default sets it, and an update trigger blocks market changes. `session_markets` and `market_memberships` get no client policies; they're written with the admin client in server functions only.
- Sign-in server function: anon server client `signInWithPassword` → decode session_id → check membership via the admin client → insert binding → return tokens; the browser calls `setSession`. Hostname comes from `hostnameFromUrl(getRequest().url)` (Stage A).
- Links: `auth.admin.generateLink` (signup / recovery) → our URL `/<market domain>/auth/confirm?token_hash&type` → the server runs `verifyOtp` and binds. Join tokens are a signed, single-use row checked against the current host.
- Resend via the connector gateway from server functions. The sender is chosen from a per-market sender field added to `markets` (a data column, so new markets need no code).
- Auth config: email confirmations on, public signups off, no anonymous users.
