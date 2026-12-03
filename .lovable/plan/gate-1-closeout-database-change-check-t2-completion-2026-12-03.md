# Gate 1 Closeout: Database-Change Check (T2 completion)

## Scope
Data-only check. No app code changes, rebuild, republish or Stage B work. The www redirect and test-script fixes move to Stage C. Caching stays off.

## Steps
1. Record the current Daytona market name ("Daytona Beach For Lease") and fetch https://daytonabeachforlease.com/poc-check as the baseline.
2. Temporarily rename the market to "Daytona Beach For Lease T2-CHECK" (one row in the markets table).
3. Fetch the live page on both the root and www addresses. Pass if the new name appears on the next request, with no publish needed. Check that Miami is unchanged.
4. Restore the name to "Daytona Beach For Lease".
5. Fetch again. Pass if the original name is back on both addresses.
6. Record the timestamps, request IDs and published deployment ID before and after, which shows nothing was republished.

## Deliverable
The T2 result with evidence, followed by the final Gate 1 result. Then stop.
