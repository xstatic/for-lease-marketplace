import { describe, expect, it } from "vitest";
import { accountChoiceSchema, decideServing, formatSender, isManagementPathAllowed } from "@/lib/market-rules";

const d = (o: Partial<Parameters<typeof decideServing>[0]>) =>
  decideServing({ role: "primary", status: "live", pathname: "/", isTester: false, ...o }).kind;

describe("market serving rules", () => {
  it("prelaunch serves Coming Soon on the homepage but hides other marketplace pages", () => {
    expect(d({ status: "prelaunch", pathname: "/" })).toBe("serve");
    expect(d({ status: "prelaunch", pathname: "/search" })).toBe("not_available");
  });
  it("prelaunch shows the market to a verified tester", () => expect(d({ status: "prelaunch", isTester: true })).toBe("serve"));
  it("prelaunch keeps sign-in reachable", () => expect(d({ status: "prelaunch", pathname: "/account" })).toBe("serve"));
  it("prelaunch keeps the email-link page reachable", () => expect(d({ status: "prelaunch", pathname: "/auth/confirm" })).toBe("serve"));
  it("draft serves only Coming Soon and public infrastructure", () => {
    expect(d({ status: "draft", pathname: "/" })).toBe("serve");
    expect(d({ status: "draft", pathname: "/search", isTester: true })).toBe("not_found");
    expect(d({ status: "draft", pathname: "/account" })).toBe("not_found");
  });
  it("archived is not served", () => expect(d({ status: "archived" })).toBe("not_found"));
  it("suspended shows the unavailable page", () => expect(d({ status: "suspended" })).toBe("suspended"));
  it("live is served", () => expect(d({})).toBe("serve"));
  it("redirect domains redirect", () => expect(d({ role: "redirect" })).toBe("redirect"));
  it("reserved domains are 404", () => expect(d({ role: "reserved" })).toBe("not_found"));
  it("unknown hosts are 404", () => expect(d({ role: null, status: null })).toBe("not_found"));
});

describe("management domain paths", () => {
  it("allows the public login and Master Admin security page", () => {
    expect(isManagementPathAllowed("/")).toBe(true);
    expect(isManagementPathAllowed("/admin/account")).toBe(true);
    expect(isManagementPathAllowed("/admin")).toBe(true);
    expect(isManagementPathAllowed("/auth/confirm")).toBe(true); // FLM password recovery links
  });
  it("does not expose regional registration, listings, or diagnostics", () => {
    for (const path of ["/account", "/search", "/saved", "/l/example", "/poc-check"])
      expect(isManagementPathAllowed(path)).toBe(false);
  });
});

describe("market sender", () => {
  it("uses the market's own name and address", () =>
    expect(formatSender("Miami Beach For Lease", "no-reply@miamibeachforlease.com")).toBe(
      "Miami Beach For Lease <no-reply@miamibeachforlease.com>",
    ));
  it("refuses to send without a market name", () => expect(() => formatSender(null, "no-reply@x.com")).toThrow());
});

describe("account types", () => {
  it("accepts the three PRD account types", () => {
    for (const t of ["renter", "landlord", "brokerage"]) expect(accountChoiceSchema.safeParse({ accountType: t }).success).toBe(true);
  });
  it("Master Admin cannot be chosen at registration", () =>
    expect(accountChoiceSchema.safeParse({ accountType: "master_admin" }).success).toBe(false));
  it("licensed designation only for landlords", () => {
    expect(accountChoiceSchema.safeParse({ accountType: "landlord", isLicensedAgent: true }).success).toBe(true);
    expect(accountChoiceSchema.safeParse({ accountType: "renter", isLicensedAgent: true }).success).toBe(false);
  });
});
