"""Live checks: Stage A (T1, T2, T3, T4a, T4b, T5) plus Stage C www redirect (C1) and per-host SEO (C4).
   python3 scripts/poc/stage_a_tests.py > /tmp/poc_results.json
"""
import json, re, subprocess, urllib.request, urllib.error, ssl, socket

DOMAINS = {"daytonabeachforlease.com": "dab", "miamibeachforlease.com": "mia"}
LOVABLE = "for-lease-marketplace.lovable.app"  # replace with the published .lovable.app URL
NOREDIRECT = urllib.request.build_opener(type("R", (urllib.request.HTTPRedirectHandler,), {"redirect_request": lambda *a, **k: None}))

def fetch(url, headers=None):
    req = urllib.request.Request(url, headers={"User-Agent": "poc-stage-a", **(headers or {})})
    try:
        r = NOREDIRECT.open(req, timeout=20); body = r.read().decode("utf-8", "replace"); status = r.status; h = dict(r.headers)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace"); status = e.code; h = dict(e.headers)
    field = lambda n: (re.search(rf'data-poc="{n}"[^>]*>([^<]*)', body) or [None, None])[1]
    return {"url": url, "status": status, "location": h.get("Location") or h.get("location"),
            "cache_control": h.get("Cache-Control") or h.get("cache-control"),
            "x_robots": h.get("X-Robots-Tag") or h.get("x-robots-tag"),
            "meta_noindex": 'name="robots" content="noindex' in body,
            "market": field("market"), "hostname": field("hostname"), "request_id": field("request-id"),
            "title": (re.search(r"<title>([^<]*)</title>", body) or [None, None])[1],
            "canonical": (re.search(r'rel="canonical" href="([^"]*)"', body) or [None, None])[1], "body": body[:2000]}

out = {"T1": [], "T2": [], "T3": [], "T4a": {}, "T4b": [], "T5": [], "C1": [], "C4": []}
for d in DOMAINS:
    for h in [d, "www." + d]:
        for scheme in ("http", "https"):
            out["T1"].append(fetch(f"{scheme}://{h}/"))
    out["T2"].append(fetch(f"https://{d}/poc-check"))
    for hdr in ("X-Forwarded-Host", "X-Original-Host", "Forwarded"):
        for target in [x for x in DOMAINS if x != d] + ["unknown.example.com"]:
            val = f"host={target}" if hdr == "Forwarded" else target
            r = fetch(f"https://{d}/poc-check", {hdr: val}); r["forged"] = f"{hdr}: {val}"; out["T3"].append(r)
    r = subprocess.run(["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}", "-H", f"Host: {[x for x in DOMAINS if x != d][0]}", f"https://{d}/poc-check"], capture_output=True, text=True)
    out["T3"].append({"forged": "Host header mismatch vs SNI", "url": d, "status": r.stdout})
out["T3"].append(fetch(f"https://{LOVABLE}/"))
ids, wrong = [], 0
for i in range(100):
    d = list(DOMAINS)[i % len(DOMAINS)]; r = fetch(f"https://{d}/poc-check?n={i % 5}")
    ids.append(r["request_id"]); wrong += r["market"] != DOMAINS[d] or r["cache_control"] != "private, no-store"
out["T4a"] = {"requests": 100, "wrong_market_or_header": wrong, "unique_request_ids": len(set(ids))}
for i in range(6):
    d = list(DOMAINS)[i % len(DOMAINS)]; r = fetch(f"https://{d}/poc-check/cache-test"); out["T4b"].append(r)
for h in list(DOMAINS) + [LOVABLE]:
    out["T5"].append({"host": h, "home": fetch(f"https://{h}/"), "robots": fetch(f"https://{h}/robots.txt"), "sitemap": fetch(f"https://{h}/sitemap.xml"), "missing": fetch(f"https://{h}/no-such-page")})
for d in DOMAINS:
    for path in ("/", "/poc-check?x=1", "/no-such-page"):
        r = fetch(f"https://www.{d}{path}")
        out["C1"].append({"from": f"www.{d}{path}", "status": r["status"], "location": r["location"],
                          "ok": r["status"] == 301 and r["location"] == f"https://{d}{path}"})
    home, robots, smap = fetch(f"https://{d}/"), fetch(f"https://{d}/robots.txt"), fetch(f"https://{d}/sitemap.xml")
    others = [x for x in DOMAINS if x != d]
    out["C4"].append({"host": d, "title": home["title"], "canonical": home["canonical"],
                      "robots_sitemap_line": f"Sitemap: https://{d}/sitemap.xml" in robots["body"],
                      "sitemap_status": smap["status"], "sitemap_only_this_host": d in smap["body"] and not any(o in smap["body"] for o in others),
                      "noindex": {k: (v["x_robots"], v["meta_noindex"]) for k, v in (("home", home), ("robots", robots), ("sitemap", smap))}})
for sec in out.values():
    for r in (sec if isinstance(sec, list) else []):
        for v in ([r] + [x for x in r.values() if isinstance(x, dict)]):
            v.pop("body", None)
print(json.dumps(out, indent=2))
