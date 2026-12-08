# Permanent production acceptance requirement

Every development gate requires smoke testing **after publication** across **all connected marketplace and management primary domains and redirect aliases**. A publish request, local preview, unit tests, or HTTP status alone does not prove production rendering.

## Procedure

1. Confirm publication has completed by checking the actual production responses. Retry deployment checks with a bounded wait; never assume scheduling means completion.
2. Obtain a fresh connected-domain inventory from Project Settings → Domains and reconcile it with the server-only configuration. Export a manifest outside the repository using:

   ```sql
   SELECT d.hostname, d.role, m.kind, m.status,
     (SELECT p.hostname FROM public.market_domains p
      WHERE p.market_id = d.market_id AND p.role = 'primary') AS primary_host
   FROM public.market_domains d JOIN public.markets m ON m.id = d.market_id
   ORDER BY d.hostname;
   ```

3. Run `python3 scripts/production/smoke.py --manifest /tmp/domains.json --output /tmp/browser/production --session-dir /tmp/browser/sessions`. Private storage-state files must be obtained through genuine independent sign-in on each host; never create bindings, grant roles, or change market status to make a smoke test pass. Never commit session files.
4. Inspect anonymous screenshots and the report. Require real sign-in controls and browser rendering, correct market identity, no catastrophic fallback or browser page errors, expected lifecycle responses, no-store/noindex during the POC, and one 301 preserving path/query on each redirect alias.
5. Verify authorized regional homepages and authenticated management landing page with valid market-bound sessions. An anonymous Prelaunch 404 is correct but **does not validate the protected marketplace homepage**. Missing sessions remain explicit acceptance blockers until owner UAT or authorized automation supplies evidence.
6. Record date, deployed revision, domain inventory, expected/actual responses, screenshots, authenticated checks, regression results, and outstanding items in the current gate acceptance record.

`--public-only` is useful for anonymous deployment diagnosis but never satisfies full gate acceptance. Reserved/Draft/Archived hosts must remain 404 and Suspended hosts 503. Add new connected domains to the next fresh manifest; do not limit future testing to the original three hosts.