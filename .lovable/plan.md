# Phase 0 POC Plan (Revision 2): Two-Domain Multi-Market Validation

Markets: daytonabeachforlease.com (DAB) and miamibeachforlease.com (MIA). One Lovable project, one app, one Lovable Cloud database.

Labels: **[D]** documented capability. **[A]** assumption that must be proven by test. **[O]** owner decision.

Scope restrictions are unchanged: synthetic data, test accounts, simple test pages only. No listing forms, search, maps UI, AI, Stripe, brokerage, ads, applications or full admin console.

## Revised sequence: 3 stages, 2 go/no-go gates

```text
Stage A  Domains, hostname resolution, cache, noindex      (V1 V2 V4 V10-noindex)   GATE 1
Stage B  Session-bound market security + memberships       (V5 V6 V7)               GATE 2
         + regional email (Resend spike, auth + app emails) (V9)
Stage C  PostGIS boundaries, per-host SEO/sitemaps,         (V3 V8 V10 V11)
         provisioning a third market from data
```

Shared infrastructure across all stages: one `markets` and `market_domains` table, one hostname middleware, one diagnostic page per domain ("/__poc") showing resolved market, session, membership and test results, and one scripted test suite run against both domains. Stages B and C reuse it rather than building new interfaces.

## 1. Secure active-market enforcement (V6, V7)

Problem: membership alone cannot decide the active market for a user in both DAB and MIA, and the client cannot be trusted to say which one it is using.

Approach: **bind each sign-in session to exactly one market, server-side, at the moment the session is created.**

- Every Lovable Cloud access token carries a `session_id` claim identifying the sign-in session. [D for the underlying auth system; A that it is present and stable across token refresh on Lovable Cloud, tested first in Stage B.]
- Table `session_markets (session_id, market_id, user_id, created_at)`. Only server code can write to it. Rows are insert-once and never updated, so a session cannot be moved to another market.
- Sessions are created only through server functions served on a market's domain (password sign-in, and the server-side callback that completes magic-link and reset links). The server resolves the market from the request's own hostname, checks it against `market_domains`, checks the user has a membership there, then creates the session and writes the binding in the same step.
- Row-level security on every market-owned table: allow the row only when its `market_id` equals the market bound to the caller's current `session_id`, and the caller holds a membership in that market. A token with no binding sees nothing.
- Writes: `market_id` on insert is set by a database default from the session binding; any client-supplied value is rejected by a check. Updates that change `market_id` are blocked.

Result: user B (member of both) gets two separate sessions, one per domain. Each token can only ever read or write its own market, even when used directly against the database API from any tool.

What this does not rely on: client-supplied market IDs, request headers at database level, or membership alone.

Limitations and unknowns:
- [A] `session_id` claim availability and stability on Lovable Cloud. Fallback if absent: move all market data access behind server functions and revoke direct table access for signed-in users (database still enforces it through a server-only role). This is less flexible but still secure.
- [A] The edge must route each custom domain correctly. The binding step trusts the hostname of the request URL the server received, never a forwarded header; Stage A tests confirm spoofed headers are ignored.
- Sign-in methods that create sessions in the browser (social sign-in) are excluded from the POC; they would need the same server-side callback binding.

Direct database API tests (scripted, using real tokens):
1. B signs in on DAB, uses that token directly against the database API: reads DAB rows, gets zero MIA rows.
2. Same token: insert with `market_id` = MIA → rejected.
3. Same token: update a DAB row to MIA → rejected.
4. Same token: read MIA row by known ID → zero rows.
5. Same token: try to insert or change a `session_markets` row → rejected.
6. B signs in on MIA: mirror of tests 1–4.
7. Token refreshed: binding still applies.
8. User A (DAB only) attempts to sign in on MIA → no session bound to MIA, zero private data.
9. Token with no binding (created outside the server flow) → zero rows everywhere.
Pass: all cases pass, 100%, with the suite kept in the repository.

## 2. Regional email infrastructure (V9)

[D] Lovable's managed email describes one sender domain per project; multiple regional sender domains are not documented. Per your direction, a shared neutral sender is **not** a fallback.

Evaluation: **Resend**, with each market's sender domain verified in Resend (e.g. mail.daytonabeachforlease.com, mail.miamibeachforlease.com).

- Transactional (app) emails: server code picks the sender, branding and link host from the market of the request. [D] Resend supports multiple verified sender domains per account; the number allowed depends on the Resend plan [A, confirm plan].
- Authentication emails (sign-up confirmation, magic link, password reset): the built-in Cloud auth emails cannot be sent through Resend by us. Approach: these flows run through our server functions, which create the one-time auth link server-side and send it through Resend from the correct regional domain, with the link pointing to that domain's server callback (which also performs the session binding in section 1). [A, the main risk in this stage.]
- The Lovable managed email domain is not set up, to avoid DNS conflicts with Resend on the same names.

Tests per domain: sign-up, magic link, reset, and one app email.
Pass: correct From domain, brand and link host; SPF/DKIM/DMARC pass in received headers; link completes on the originating domain only; a DAB link opened on MIA fails.

If server-generated auth links prove unworkable on Cloud, that is a gate failure needing your decision, not an automatic fallback.

Prerequisites: Resend account and plan, DNS records per sender domain, Resend API key stored as a project secret.

## 3. Effort and credits

Reassessed to **3 stages** sharing one diagnostic page and one test suite. Stage A is small; Stage B carries most of the work and risk; Stage C is mostly data and generated routes.

Credits: build mode is billed by usage, so I can't give a reliable figure. Two kinds of cost:
- Development credits: one-off, depending on number of iterations. Suggest setting a workspace usage limit for this project to cap spend, and stopping at each gate.
- Ongoing infrastructure: Lovable Cloud and email usage. The POC's synthetic data and few test users should stay within or near the included monthly Cloud allowance. Resend has its own subscription.

## 4. Cache validation (V4)

Two separate tests:
- **4a, isolation with caching off** (required for Gate 1): HTML sent with `Cache-Control: private, no-store`. 100 alternating requests across both domains, zero cross-market content.
- **4b, hostname-aware caching** (informational): one public test page sent with `Cache-Control: public, s-maxage=60` and `Vary: Host`. Request both domains repeatedly and inspect cache response headers and content. [A] The platform does not document how its edge caches by hostname; this can be tested empirically, but a pass is evidence, not a guarantee.

No-cache as production fallback: acceptable for correctness. Cost is higher server work and slower first byte under load, since every page is rendered on request. Listing pages are dynamic anyway; static assets (scripts, images) are still cached since they are identical across domains. Revisit before launch with real traffic.

## 5. Domains (V1)

- [D] Multiple custom domains can be connected to one project; unsetting Primary lets each serve at its own address. [A] No numeric limit is documented; capacity for 15+ domains is unverified. Stage A connects both POC domains plus a third test hostname and asks Lovable to confirm the ceiling before Stage B.
- Allowed: http→https, and www→root of the same market. Prohibited and tested: any redirect from one market to another, or to the `.lovable.app` URL.
- Not indexed during POC: every response sends `X-Robots-Tag: noindex, nofollow`, pages carry a noindex meta tag, robots.txt disallows all, sitemaps are generated but tested only by direct request. Pass: all three present on both domains. Production SEO checks (V10) verify per-host values with noindex still on.

## 6. Entering a market without membership (V5)

Minimum secure workflow:
1. User signs in on MIA with an existing identity (shared across markets).
2. Server finds no MIA membership: no session is bound to MIA's private data. The user sees only public pages plus a "Join Miami Beach For Lease" prompt.
3. Joining requires an explicit action and a fresh confirmation by email sent from MIA's sender to the account address. Only after confirmation is the membership created, and a new MIA-bound session started.
4. Nothing from DAB (profile details beyond email, saved items, listings, messages) is copied or shown in MIA.

Pass: tests confirm that signing in without membership gives zero private rows in that market, and that joining creates an empty MIA account space.

[O] Whether joining should also require admin approval for some roles (e.g. landlords) is a production decision, not needed for the POC.

## Manual prerequisites (owner)

1. Paid Lovable plan; DNS access to both domains; connect both domains, no Primary; publish.
2. Resend account on a plan allowing multiple domains; DNS records for both sender subdomains.
3. A third test hostname for provisioning test.
4. Approve enabling Lovable Cloud at the start of Stage A.
5. Optional: a project usage limit to cap development credits.

## Hard-to-reverse decisions

1. One project and one database, isolated by `market_id` plus row-level security.
2. Session bound to a single market at creation; one identity, per-market memberships.
3. Market resolved only from the request's hostname on the server.
4. Auth emails generated and sent by our server through Resend instead of built-in Cloud emails.
5. Cache policy (off or keyed by host).
6. Geography stored as PostGIS polygons and points.

## Decisions needed from you

1. Approve the 3-stage sequence and the two gates.
2. Approve Resend for both auth and app emails in the POC, and the Resend plan/account to use.
3. Confirm that social sign-in is out of POC scope.
4. Name the third test hostname.

## Technical details

- Stack: TanStack Start on Lovable hosting, Lovable Cloud (Postgres, Auth, RLS, PostGIS in `extensions` schema).
- Tables: markets, market_domains, market_boundaries, market_memberships, session_markets, user_roles (separate table), properties (synthetic).
- RLS helper: a security-definer function returning the market bound to `auth.jwt()->>'session_id'`; policies are `to authenticated`.
- Session creation and auth-link generation run in server functions using the server-only admin client.
- Test suite: scripted calls to the database API and both domains with real tokens, kept in the repository.
