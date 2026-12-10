import { describe, expect, it } from "vitest";
import {
  adminNavHref, resolveClientId, safeReturnTo, signInLocation, switcherBadge, validClientId, withoutAdminNav,
} from "@/lib/session-recovery-rules";

const A = "11111111-2222-4333-8444-555555555555";
const B = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("marketplace switcher badges (informational browser id)", () => {
  it("shows SWITCH only when this browser holds a live binding for the destination", () => {
    expect(switcherBadge("m1", new Set(["m1"]))).toBe("switch");
    expect(switcherBadge("m2", new Set(["m1"]))).toBe("sign_in");
    expect(switcherBadge("m1", new Set())).toBe("sign_in");
  });
  it("accepts only UUID ids and rejects anything else", () => {
    expect(validClientId(A)).toBe(A);
    expect(validClientId("eyJhbGciOi.token.sig")).toBeNull();
    expect(validClientId(`${A}x`)).toBeNull();
    expect(validClientId(undefined)).toBeNull();
  });
  it("adopts a switcher-carried id, else keeps the cookie, else mints", () => {
    expect(resolveClientId(B, A, () => "x")).toBe(B);
    expect(resolveClientId("junk", A, () => "x")).toBe(A);
    expect(resolveClientId(null, null, () => B)).toBe(B);
  });
  it("carries the id on switch links and strips it from every visible URL", () => {
    expect(adminNavHref("miamibeachforlease.com", A)).toBe(`https://miamibeachforlease.com/?fl_nav=admin&fl_cid=${A}`);
    expect(adminNavHref("miamibeachforlease.com", "bad")).toBe("https://miamibeachforlease.com/?fl_nav=admin");
    const u = new URL(`https://miamibeachforlease.com/search?q=1&fl_nav=admin&fl_cid=${A}`);
    expect(withoutAdminNav(u)).toBe("/search?q=1");
    expect(signInLocation(u)).toBe(`/account?return_to=${encodeURIComponent("/search?q=1")}`);
    expect(safeReturnTo(`/?fl_cid=${A}`)).toBe("/");
  });
});
