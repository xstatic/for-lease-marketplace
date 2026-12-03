import { describe, expect, it } from "vitest";
import { hostnameFromUrl, redirectUrl } from "@/lib/market.server";

describe("hostnameFromUrl", () => {
  it("lowercases and drops port and trailing dot", () => {
    expect(hostnameFromUrl("https://MiamiBeachForLease.com.:443/x")).toBe("miamibeachforlease.com");
  });
  it("keeps subdomains distinct from the root", () => {
    expect(hostnameFromUrl("https://poc.daytonabeachforlease.com/")).toBe("poc.daytonabeachforlease.com");
  });
});

describe("redirectUrl", () => {
  it("keeps path and query and moves to the target host over https", () => {
    expect(redirectUrl("http://www.daytonabeachforlease.com/poc-check?x=1", "daytonabeachforlease.com"))
      .toBe("https://daytonabeachforlease.com/poc-check?x=1");
  });
});
