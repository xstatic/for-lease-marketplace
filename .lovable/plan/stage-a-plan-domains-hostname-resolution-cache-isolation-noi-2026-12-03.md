# Stage A Plan: Domains, Hostname Resolution, Cache Isolation, Noindex

Scope: Stage A only. No sign-in, session binding, memberships, Resend, PostGIS or marketplace features. No new paid services.

## What gets built (minimum)

1. Lovable Cloud enabled, with two tables:
   - `markets`: id, slug, display name, brand color, active flag.
   - `market_domains`: hostname (unique, lowercase) → market. Seeded with:
     - daytonabeachforlease.com, www.daytonabeachforlease.com → DAB
     - miamibeachforlease.com, www.miamibeachforlease.com → MIA
     - poc.daytonabeachforlease.com → POC (third market, added later as a data-only row)
   - Read access only through server code. No public write access.
2. Server request step that reads the hostname of the request URL the server received, lowercases it, strips the port and looks it up. Unknown host → plain 404 page with noindex. No default market. Forwarded-host headers are never read.
3. One test page per domain at `/` and `/__poc` showing: resolved market, raw hostname seen by the server, a unique per-request ID and timestamp, and the market's name/color. Synthetic text only.
4. Response headers on every page and route:
   - `Cache-Control: private, no-store` (Stage A policy)
   - `X-Robots-Tag: noindex, nofollow, noarchive`
5. One extra page, `/__poc/cache-test`, sent with `Cache-Control: public, s-maxage=60` and `Vary: Host`, for the informational hostname-aware cache test.
6. Indexing protection, combined:
   - `X-Robots-Tag` header on every response (covers HTML, robots, sitemaps and errors).
   - `<meta name="robots" content="noindex, nofollow">` on every page.
   - robots.txt **allows** crawling, so crawlers can see the noindex signals; it contains no sitemap line.
   - No sitemap is published in Stage A.
   - No links to the test domains from anywhere public.
   - The `.lovable.app` and preview addresses get the same noindex headers.
7. A test script kept in the repository that runs all checks below against the live domains and writes a results file.

## Manual steps for you, in order

1. Confirm the workspace is on a paid plan that includes custom domains.
2. Approve the build. I enable Lovable Cloud, build the above, and publish the app (custom domains only serve the published version). I will ask you to click Publish if needed.
3. Project Settings → Domains → Connect Domain: `daytonabeachforlease.com`. Keep "Redirect www → root" on.
4. Same for `miamibeachforlease.com`.
5. Same for `poc.daytonabeachforlease.com` (subdomain).
6. Add the DNS records Lovable shows for each at your DNS provider (A records for root and www, TXT `_lovable` records; for the subdomain, its own A and TXT). If a domain uses Cloudflare proxying, tick "Uses Cloudflare or similar proxy" when connecting. Remove any old conflicting A records.
7. Wait until all three show **Active**. I can check their status from here.
8. Make sure **no domain is set as Primary** (⋯ → Unset as primary if one is), so none redirects to another.
9. Tell me when done. I then run the tests.

## Tests and pass criteria

T1 Independent hosting
- http and https on root and www of DAB and MIA, plus the POC subdomain.
- Pass: valid HTTPS certificate on each; http→https and www→root of the same market are the only redirects; every final page is 200 on its own host showing its own market; zero redirects to another market or to `.lovable.app`.

T2 Server-side hostname detection and database market resolution
- Fetch each domain with JavaScript off (raw HTML).
- Pass: the server-rendered HTML shows the right market for each host. Changing a market's display name in the database changes the page on the next request without a code change or republish.

T3 Hostname manipulation
- Send requests to each domain with forged `Host`, `X-Forwarded-Host`, `X-Original-Host` and `Forwarded` headers naming the other market or an unknown host; also request the `.lovable.app` URL and an unmapped hostname aimed at the Lovable edge.
- Pass: forwarded-style headers never change the market. A forged Host either is rejected by the edge or resolves only as a real mapped domain, never leaking another market under the wrong address. Unmapped hosts get 404 with noindex. Results recorded per header.
- Known limit: whether the edge itself rewrites or rejects forged Host values is undocumented [A]; this test establishes it.

T4a Cache isolation, caching off (required for Gate 1)
- 100 alternating requests DAB/MIA/POC, plus repeats with different query strings.
- Pass: zero responses showing another market; request IDs differ every time (proves no shared cached copy); `Cache-Control: private, no-store` on every page.

T4b Hostname-aware caching (informational, not a gate)
- Repeated requests to `/__poc/cache-test` on each domain; record cache headers returned by the edge and whether request IDs repeat.
- Result reported as evidence of how the edge caches by host. Not a guarantee.

T5 Indexing protection
- Pass on every host, including `.lovable.app` and error pages: `X-Robots-Tag` present, meta robots noindex present, robots.txt allows crawling and lists no sitemap, no sitemap URL returns content.

T6 Data-only market provisioning (light check for Stage A)
- POC market and its hostname exist only as database rows.
- Pass: the POC subdomain serves its own market with no code difference from DAB/MIA.

## Gate 1 report (delivered when Stage A ends, then I stop)

- Results table for T1–T6 with raw evidence (response headers, status codes, redirect chains, request IDs).
- Development credits used in this chat for Stage A, from the credit history.
- Unresolved issues, including the custom domain ceiling (no limit is documented; I'll state what was confirmed).
- Gate 1 pass/fail recommendation.

## Not in Stage A

Sign-in, sessions, memberships, Resend, email, PostGIS, per-market SEO metadata and sitemaps, branding beyond name and color, any marketplace pages.

## Technical details

- TanStack Start request middleware resolves the market from `new URL(request.url).hostname`; result passed to the page loader through request context. Server-only database read using the server client; tables have RLS on with no anon/authenticated policies.
- Headers set in the middleware for every response, including 404 and error pages.
- Root route head gets the meta robots tag; `public/robots.txt` becomes `User-agent: *` / `Allow: /` with no Sitemap line.
- Test script: Python or Bun with plain HTTP requests (no browser needed), output saved as a results file in the repository.
