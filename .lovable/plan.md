# Phase 0 POC Plan: Two-Domain Multi-Market Validation

Markets: daytonabeachforlease.com (DAB) and miamibeachforlease.com (MIA). One Lovable project, one app, one Lovable Cloud database.

Labels used below: **[D]** documented platform capability, **[A]** assumption or empirical validation required.

## Order of work (highest risk first)

```text
Stage 1  Domains + hostname resolution + cache   (V1, V2, V4)   <- go/no-go gate
Stage 2  Auth sessions + email per domain         (V5, V9)       <- go/no-go gate
Stage 3  Market isolation in the database         (V6, V7)
Stage 4  PostGIS boundaries                       (V8)
Stage 5  Branding, SEO, sitemaps                  (V3, V10)
Stage 6  Provision a third test market from data  (V11)
```

Stages 1 and 2 decide whether one project can serve every market. If either fails, we stop and reassess before spending on the rest.

## Manual prerequisites (owner)

1. A paid Lovable plan with custom domains, and DNS access for both domains.
2. Connect both root domains in Project Settings → Domains, and clear Primary so neither redirects.
3. Publish the app (custom domains serve only the published build).
4. Email: set up a sender subdomain per domain (for example notify.daytonabeachforlease.com) in More → Emails, plus NS records at the DNS provider.
5. Approve Lovable Cloud being enabled at the start of Stage 2.
6. Create a hidden third test hostname for Stage 6 (a subdomain of an owned domain is fine).

## Validations

### V1. Multiple root domains, no redirect
- Approach: connect both domains to the one project with no Primary set. [D] Unsetting Primary lets every domain serve the app at its own address.
- Minimum build: a page that prints the request hostname.
- Test: request http and https on the root and `www` of both domains, and the `.lovable.app` URL.
- Pass: each returns 200 on its own host with a valid certificate and no 3xx to the other domain. `www` redirects only to its own root.
- Open: [A] how many custom domains one project can hold (need 15+). Confirm before Stage 2.

### V2. Server-side hostname → market resolution
- Approach: a `markets` table plus `market_domains` (hostname → market). Request middleware reads the Host header, looks up the market and puts it in request context. Unknown host returns a neutral 404, never a default market.
- Test: hit both domains, an unknown host via the `.lovable.app` URL, and a spoofed `X-Forwarded-Host`.
- Pass: correct market on every request with JavaScript disabled. Unknown host gives 404. Spoofed headers do not change the market. [A] Which header the edge actually trusts must be confirmed.

### V4. CDN and cache isolation
- Approach: no shared caching by default. Every HTML response sends `Cache-Control: private, no-store` during the POC, or `Vary: Host` if caching is enabled later.
- Test: load DAB, then MIA, 50 times each from a script, alternating, and through the cache. Compare market markers in the HTML.
- Pass: zero cross-domain markers across 100 requests. Header audit matches policy.
- Open: [A] the platform does not document whether edge caching is keyed by hostname. This is the main reason caching stays off for now.

### V5. Shared identity, separate regional sessions, market memberships
- Approach: one Lovable Cloud user table. Sessions live per browser origin, so signing in on DAB does not sign in on MIA. A `market_memberships` table (user, market, role) controls access. Signing in on a market where the user has no membership is allowed, but they get no access until they join.
- Test: test user A joins DAB only. Test user B joins both.
- Pass: A signed in on DAB is signed out on MIA. A signing in on MIA sees no DAB data. B has separate sessions on each and sees only that market's data on each.
- Open: [A] sign-in redirect allow-list for several root domains on Cloud. [A] Whether password reset links return to the domain that started them.

### V9. Region-specific auth email
- Approach: managed auth email templates. The template picks the brand name, colors and link host from the market of the domain that started the request.
- Test: sign up, magic link and password reset from each domain.
- Pass: each email shows the right brand, and its link lands on the originating domain.
- Open, highest risk in this stage: [A] the docs describe one sender domain per project. Different sender addresses per market (noreply@daytona… vs noreply@miami…) may not be supported. Fallback: one neutral sender with per-market display name and branding. **This needs your decision if it fails.**

### V6. Server and database market isolation
- Approach: every market-owned table has `market_id`. Row-level security allows reads and writes only where the caller is a member of that market and the request's market matches. Server functions take the market from the hostname, never from the client.
- Minimum build: synthetic `properties` table, 10 rows per market, a list page and a create/edit form with one or two fields.
- Test: with user A on DAB, try to read, edit and insert MIA rows by changing IDs, request bodies and the `market_id` field, and by calling the database API directly with A's token.
- Pass: every cross-market attempt is denied or returns zero rows. An automated test suite of at least 12 cases passes.

### V7. Users in multiple markets
- Test: user B creates a property on DAB, then tries to move it to MIA or read it from the MIA domain.
- Pass: B sees DAB rows only on DAB and MIA rows only on MIA. No record changes market through a normal request.
- Decision noted: membership-aware but domain-bound. Having both memberships never merges the views.

### V8. PostGIS boundary enforcement
- Approach: [D] PostGIS on Cloud, installed in the `extensions` schema. `market_boundaries` stores a polygon per market. A database check rejects any property whose point falls outside its market's boundary.
- Test: 5 points inside and 5 outside each boundary, plus edge points. Then edit a boundary and re-test.
- Pass: 100% correct accept and reject results. A boundary change takes effect without code changes.
- Open: boundary source data (county or city shapes). Simple hand-drawn polygons are enough for the POC.

### V3 and V10. Branding, SEO, sitemaps
- Approach: brand name, colors, logo text, page title, description and canonical host come from the `markets` row. `/robots.txt` and `/sitemap.xml` are generated per host.
- Pass, with JavaScript disabled: each domain's HTML has its own title, description and canonical URL. robots.txt points to its own sitemap. Sitemaps list only that market's synthetic listings on its own host. No cross-domain canonicals.

### V11. Provisioning a market from data
- Approach: inserting rows into `markets`, `market_domains`, `market_boundaries` and branding brings a third market online.
- Pass: the third test hostname serves its own branding, isolation and sitemap with zero code changes and no redeploy. Only DNS, domain connection and email setup are manual.

## Costs and limits (estimated, to confirm)
- Lovable: paid plan for custom domains. Cloud and AI usage is billed by usage. The POC should stay within small usage.
- Domains: already owned. No extra registrar cost.
- Email: managed sending is included with the plan's allowances. No third-party provider.
- No map, payment, AI or inventory data services in the POC.
- Effort: about 6 stages, each roughly one to three working sessions.

## Hard-to-reverse decisions
1. One project and one database for all markets, isolated by `market_id` plus row-level security.
2. Market resolved only from the hostname on the server.
3. One user identity with per-market memberships, and sessions kept separate per domain.
4. Caching policy: off or keyed by host.
5. Geography stored as PostGIS polygons and points.
6. Email sender strategy: per-domain or a shared neutral sender.

## Kept for production if the POC passes
Markets, domains, boundaries and memberships tables, hostname middleware, row-level security patterns, the isolation test suite and per-host SEO routes. Test pages and synthetic data are thrown away.

## Decisions needed from you
1. Approve this stage order and the go/no-go gates after Stages 1 and 2.
2. If separate sender addresses per market are not supported, is a shared neutral sender with per-market branding acceptable?
3. Is signing in on a market where you have no membership acceptable, with no access until joined, or should it be blocked?
4. Which hostname to use for the third test market.

## Technical details
- Stack: TanStack Start on Lovable hosting, Lovable Cloud (Postgres, Auth, row-level security, PostGIS).
- Tables: markets, market_domains, market_boundaries, market_memberships, properties (synthetic). Roles in a separate roles table, never on profiles.
- Isolation tests: run against the database with real user tokens, kept in the repository.
