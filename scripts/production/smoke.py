"""Post-publish real-domain browser gate. Never write sessions into the repository.

python3 scripts/production/smoke.py --manifest /tmp/domains.json --output /tmp/browser/production
Add --session-dir /tmp/browser/sessions for host-specific authenticated storage states.
--public-only validates anonymous pages but does not satisfy protected-page acceptance.
Manifest: [{"hostname": "...", "role": "primary|redirect", "kind": "regional|management",
            "status": "prelaunch|live|draft|archived|suspended", "primary_host": "..."}]
"""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright


async def run(args):
    domains = json.loads(Path(args.manifest).read_text())
    assert domains, "A fresh connected-domain manifest is required"
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    results, outstanding = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            for domain in domains:
                host = domain["hostname"]
                assert host and all(c in "abcdefghijklmnopqrstuvwxyz0123456789.-" for c in host)
                context = await browser.new_context()
                page = await context.new_page()
                errors = []
                page.on("pageerror", lambda error: errors.append(type(error).__name__))
                try:
                    role, status = domain["role"], domain["status"]
                    if role == "redirect":
                        path = "/?production_smoke=1"
                        response = await context.request.get(f"https://{host}{path}", max_redirects=0)
                        assert response.status == 301, f"{host}: redirect status {response.status}"
                        assert response.headers.get("location") == f'https://{domain["primary_host"]}{path}', f"{host}: wrong redirect"
                        results.append({"host": host, "check": "301 preserves path/query", "passed": True})
                        continue
                    response = await page.goto(f"https://{host}/", wait_until="networkidle")
                    assert response is not None
                    # Gate 3C: regional Being Provisioned/Prelaunch homepages serve the Coming Soon page to visitors.
                    coming_soon = domain["kind"] == "regional" and status in ("draft", "prelaunch")
                    expected = 404 if role == "reserved" or status == "archived" or (status in ("draft", "prelaunch") and not coming_soon) else 503 if status == "suspended" else 200
                    assert response.status == expected, f"{host}: homepage status {response.status}, expected {expected}"
                    assert "This page didn't load" not in await page.locator("body").inner_text(), f"{host}: fallback page"
                    assert "noindex" in response.headers.get("x-robots-tag", ""), f"{host}: noindex missing"
                    assert "no-store" in response.headers.get("cache-control", ""), f"{host}: cache isolation missing"
                    await page.screenshot(path=str(output / f"{host}-anonymous-home.png"))
                    if role == "primary" and status in ("live", "prelaunch"):
                        if domain["kind"] == "regional":
                            response = await page.goto(f"https://{host}/account", wait_until="networkidle")
                            assert response is not None and response.status == 200, f"{host}: account did not render"
                        label = "Sign In" if domain["kind"] == "management" else "Sign in"
                        await page.get_by_role("button", name=label, exact=True).wait_for()
                        if domain["kind"] == "management":
                            await page.get_by_role("button", name="Forgot password?", exact=True).wait_for()
                        assert await page.get_by_role("textbox").count() > 0, f"{host}: sign-in inputs absent"
                        await page.screenshot(path=str(output / f"{host}-sign-in.png"))
                        results.append({"host": host, "check": "anonymous lifecycle + rendered sign-in", "passed": True})
                        state = Path(args.session_dir) / f"{host}.json" if args.session_dir else None
                        if state and state.is_file():
                            # Each state is used only on its issuing domain. Tokens are never printed.
                            signed = await browser.new_context(storage_state=str(state))
                            try:
                                protected = await signed.new_page()
                                protected.on("pageerror", lambda error: errors.append(type(error).__name__))
                                response = await protected.goto(f"https://{host}/", wait_until="networkidle")
                                assert response is not None and response.status == 200, f"{host}: protected homepage did not render"
                                if domain["kind"] == "management":
                                    assert "/admin/account" in protected.url, f"{host}: no authenticated management page"
                                else:
                                    assert await protected.get_by_role("heading").count() > 0
                                    assert await protected.get_by_role("button", name="Sign in", exact=True).count() == 0, f"{host}: session not accepted"
                                assert "This page didn't load" not in await protected.locator("body").inner_text()
                                # Do not capture authenticated pages: they may contain account information.
                                results.append({"host": host, "check": "authenticated homepage", "passed": True})
                            finally:
                                await signed.close()
                        else:
                            outstanding.append(f"{host}: authenticated production homepage requires a valid per-host session")
                    else:
                        results.append({"host": host, "check": "anonymous lifecycle restriction", "passed": True})
                    assert not errors, f"{host}: browser page errors ({len(errors)})"
                finally:
                    await context.close()
        finally:
            await browser.close()
    report = {"checks": results, "outstanding": outstanding, "full_gate_passed": not outstanding}
    (output / "results.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    if outstanding and not args.public_only:
        raise SystemExit(2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--session-dir")
    parser.add_argument("--public-only", action="store_true")
    asyncio.run(run(parser.parse_args()))