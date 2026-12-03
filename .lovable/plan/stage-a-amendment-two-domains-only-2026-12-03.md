# Stage A Amendment: Two Domains Only

## Decision
Stage A is validated using only daytonabeachforlease.com and miamibeachforlease.com. poc.daytonabeachforlease.com is not connected.

## Changes
- No changes to the application, database or test script.
- The test market's stored records stay in place, unreachable and harmless.

## Manual steps (owner, in order)
1. Publish the app.
2. In Project Settings → Domains, connect daytonabeachforlease.com and miamibeachforlease.com (keep the www → main domain redirect on).
3. Add the DNS records Lovable shows for each.
4. Wait until both show Active; make sure neither is set as Primary.
5. Tell me when done.

## Tests
- T1–T5 run in full on both domains (including www addresses and the .lovable.app address as the unknown-address check).
- T6 (new market from data only): reported as partially validated, using the T2 evidence that a database change updates the live page without republishing. The full end-to-end test moves to Stage C.
- Script results for poc.daytonabeachforlease.com are reported as "not applicable".

## Known limitations noted in the Gate 1 report
- No live third market served from data alone.
- No subdomain serving its own separate market is tested (relevant to Stage B cookies only if subdomain markets are ever planned).

## Gate 1 report
Results T1–T6 with raw evidence, development credits used, unresolved issues and a pass/fail recommendation; then stop.
