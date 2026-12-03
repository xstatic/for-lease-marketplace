# Stage B — Remaining Gate 2 validation (test-only)

No application code, database schema or settings change. Stage C is not started. Any failure is reported first; corrective development waits for your approval.

## Tests to run on the live domains

1. B9 — Sign-out on one domain ends only that domain's session; the other market's session remains valid.
2. E1/E2 — Record your reported results: regional sender per market, branding, SPF/DKIM/DMARC pass, and no duplicate platform email.
3. Confirmation — Each of the three test accounts is confirmed and bound only to its intended market(s); the multi-market account works on both.
4. Multi-market join — The multi account receives a join confirmation for Miami Beach that must come from no-reply@miamibeachforlease.com (the earlier Daytona email is checked to be the initial registration confirmation); access starts only after confirmation. Any sender mismatch is reported before any fix.
5. Password reset — A reset requested on each domain arrives from that market's sender, works on the issuing domain, and is refused on the other domain.
6. Single use — Reusing any already-used confirmation, join or reset link is refused.
7. E3 recheck — A link from one market is refused on the other market's domain.
8. Regression — Repeat B1–B8, B10, B11 quickly after republishing.
9. Cleanup — Remove temporary test accounts and records created only for testing; keep your three test identities.

## Report contents

- Pass/fail per test with evidence (request IDs, response codes, timestamps, email headers you supplied).
- Findings for U1–U4 (session ID stability, server-generated links with no platform duplicates, auth configuration, regional sending on Resend Free).
- Development credits consumed for Stage B.
- Outstanding issues and a Gate 2 pass/fail recommendation.

## Your actions during testing

- Click the password reset and join links sent to the test inboxes when asked, and report the outcome. Clicking used links again to test single use.
