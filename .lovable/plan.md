# Stage C plan — spatial isolation, per-host SEO, Stage A follow-ups

Scope: Stage C only. Reuses the Stage A market lookup, Stage B session/membership model, test pages, Resend connection and test scripts. Markets: Daytona Beach and Miami Beach only; no third market, domain or subdomain. The full new-market provisioning test is deferred to the real rollout of the next market and does not block POC completion. Out of scope: listings, search, map UI, POIs, Stripe, admin console, social sign-in, production marketplace pages, caching changes, Future Roadmap items.

## Step 0 — Carry-overs (first in the Build session)

1. Cleanup: remove the 5 synthetic Stage B accounts and their test records, sessions, links and memberships. Keep the three martytrue+ identities.
2. U3 closeout: send one password-reset request directly to the sign-in service (bypassing our server) for martytrue+daytona@gmail.com. Check the auth log and the inbox for a platform-default email. If one arrives, check whether it can be switched off by a sign-in setting. If not, record it as a known limitation for your decision; no workaround is built.

## Step 1 — Stage A follow-ups

- www → root: requests to www.<market domain> get a 301 to the same path on the root domain. Decided on the server from the request hostname, driven by a per-row flag in `market_domains` (no hard-coded hosts).
- Test script: drop the unconnected POC host from the default host list, fix hostname and request-ID parsing, add the www-redirect checks. Saved in the repository.

## Step 2 — Spatial isolation (PostGIS)

- Enable the PostGIS extension (included in Lovable Cloud; no new service).
- Add a boundary column to `markets` (simple polygon per market) and a synthetic point table with the same binding + membership + owner RLS as `test_records`.
- Database-level rule: a check on the point table rejects any insert or update whose point lies outside its market's boundary, whoever makes the change (app server, direct database interface or admin). The server keeps the same check so users get a clear message.
- A spatial "within radius" read returns only the session market's points.
- No maps, geocoding or POIs.

## Step 3 — Per-host SEO metadata (kept non-indexable)

- Per-market title, description and canonical URL from the `markets` row and the request host.
- Per-host robots.txt and sitemap.xml listing only that host's test URLs.
- noindex stays on every response; robots.txt keeps allowing crawling. Nothing becomes indexable in the POC.

## Unverified platform capabilities

- V1: PostGIS available and usable from RLS policies on Lovable Cloud.
- V2: Server-side 301 for www works with the hosting layer's own www handling (no redirect loop).
- V3: Direct password-reset requests and platform-default email (U3).

## Manual actions (in order)

1. Approve this plan (Build).
2. After Step 1 is published: republish when I ask.
3. During U3: check martytrue+daytona@gmail.com and report any email from a non-regional sender.

## External services

None new. Resend stays on the Free tier with the two existing root-domain senders; no Resend or DNS changes by me.

## Gate 3 acceptance criteria

- C1 www: each www URL returns one 301 to the identical root-domain path; no loops; the root domain serves 200.
- C2 Spatial (server): 100% of out-of-boundary inserts and updates through the app server are rejected.
- C3 Spatial (database): 100% of out-of-boundary inserts and updates sent directly to the database interface with a signed-in session are rejected, including moving an existing point outside its boundary; in-boundary writes succeed. Radius reads return 0 rows from the other market.
- C4 SEO: each host's title, description, canonical, robots.txt and sitemap reference only that host; noindex header and meta present on all of them, including 404s.
- C5 Regression: Stage A T1–T5 and Stage B B1–B11 pass with the updated script.
- C6 U3 recorded with evidence and a decision item if unresolved.
- C7 Cleanup verified: 5 synthetic accounts gone, 3 owner identities intact.

## Report

Results per criterion with evidence, V1–V3 findings, the deferred new-market test noted as non-blocking, credits used, open issues and a Gate 3 pass/fail recommendation, then stop.
