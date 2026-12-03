import { describe, expect, it } from "vitest";
import { hostnameFromUrl } from "@/lib/market.server";

describe("hostnameFromUrl", () => {
  it("lowercases and drops port and trailing dot", () => {
    expect(hostnameFromUrl("https://MiamiBeachForLease.com.:443/x")).toBe("miamibeachforlease.com");
  });
  it("keeps subdomains distinct from the root", () => {
    expect(hostnameFromUrl("https://poc.daytonabeachforlease.com/")).toBe("poc.daytonabeachforlease.com");
  });
});
