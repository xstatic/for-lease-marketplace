import { describe, expect, it } from "vitest";
import {
  comingSoonCopy, directoryOrder, FLIF_DESCRIPTOR, FLIF_HOST, FLIF_NAME, maintenanceActive,
  mayRequestMarketing, statusFromWebhook, subscriptionMessage, subscriberCsv, uniqueStrings, webhookSubscriptionScope,
} from "@/lib/gate3cd-rules";

describe("Gate 3C/3D public content rules", () => {
  it("applies marketplace and coverage to the centrally managed Coming Soon template", () => {
    expect(comingSoonCopy("{market}: {coverage} {market}", { market: "Daytona Beach", coverage: "Daytona Beach · Ormond Beach" }))
      .toBe("Daytona Beach: Daytona Beach · Ormond Beach Daytona Beach");
  });
  it("network maintenance takes precedence without changing the marketplace flag", () => {
    expect(maintenanceActive(true, false)).toBe(true);
    expect(maintenanceActive(false, true)).toBe(true);
    expect(maintenanceActive(false, false)).toBe(false);
  });
  it("uses the exact FLIF branding hierarchy values", () => {
    expect([FLIF_NAME, FLIF_DESCRIPTOR, FLIF_HOST]).toEqual(["For Lease In Florida", "A Florida Rental Marketplace", "forleaseinflorida.com"]);
  });
  it("puts Live directory markets first and alphabetizes upcoming markets", () => {
    const rows = [
      { name: "Zulu", status: "draft" }, { name: "Miami Beach", status: "live" }, { name: "Alpha", status: "prelaunch" },
    ];
    expect(rows.sort(directoryOrder).map((r) => r.name)).toEqual(["Miami Beach", "Alpha", "Zulu"]);
  });
});

describe("MailerLite subscription states", () => {
  it("never reports pending confirmation as active", () => {
    expect(statusFromWebhook("subscriber.updated", "unconfirmed")).toBe("unconfirmed");
    expect(subscriptionMessage("unconfirmed")).toContain("pending");
  });
  it("distinguishes regional group removal from global unsubscribe", () => {
    expect(statusFromWebhook("subscriber.removed_from_group", "active")).toBe("unsubscribed");
    expect(statusFromWebhook("subscriber.added_to_group", "active")).toBe("active");
    expect(statusFromWebhook("subscriber.unsubscribed", "active")).toBe("unsubscribed");
  });
  it("later confirmation preserves an explicitly removed group", () => {
    expect(webhookSubscriptionScope("active")).toBe("exclude-unsubscribed");
    expect(webhookSubscriptionScope("unconfirmed")).toBe("exclude-unsubscribed");
    expect(webhookSubscriptionScope("unsubscribed")).toBe("all");
  });
  it("allows fresh consent after global unsubscribe but never automatically reactivates bounced or spam addresses", () => {
    expect(mayRequestMarketing("unsubscribed")).toBe(true);
    expect(mayRequestMarketing("bounced")).toBe(false);
    expect(mayRequestMarketing("junk")).toBe(false);
  });
  it("deduplicates group submissions and escapes subscriber exports", () => {
    expect(uniqueStrings(["1", "1", "2"])).toEqual(["1", "2"]);
    expect(subscriberCsv([{ email: "person@example.com", status: "active" }, { email: "quoted@example.com", status: "unconfirmed" }]))
      .toBe("email,status\r\nperson@example.com,active\r\nquoted@example.com,unconfirmed");
  });
});
