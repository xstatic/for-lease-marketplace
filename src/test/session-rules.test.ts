import { describe, expect, it } from "vitest";
import { SESSION_INACTIVITY_MS, managementDirectoryOrder, sessionIsActive } from "@/lib/session-rules";

const now = Date.parse("2026-12-08T21:00:00Z");

describe("rolling domain-session expiration", () => {
  it("accepts a session active just under 30 days ago", () => {
    expect(sessionIsActive({ lastActiveAt: new Date(now - SESSION_INACTIVITY_MS + 1000).toISOString(), revokedAt: null }, now)).toBe(true);
  });
  it("expires a session at exactly 30 days of inactivity", () => {
    expect(sessionIsActive({ lastActiveAt: new Date(now - SESSION_INACTIVITY_MS).toISOString(), revokedAt: null }, now)).toBe(false);
  });
  it("renews the window from the latest authenticated activity, not creation", () => {
    const recent = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    expect(sessionIsActive({ lastActiveAt: recent, revokedAt: null }, now)).toBe(true);
  });
  it("rejects a revoked session even with recent activity", () => {
    expect(sessionIsActive({ lastActiveAt: new Date(now).toISOString(), revokedAt: new Date(now).toISOString() }, now)).toBe(false);
  });
});

describe("management marketplace directory", () => {
  it("puts Live first and alphabetizes within Live and upcoming groups", () => {
    const rows = [
      { status: "prelaunch", name: "Alpha" },
      { status: "live", name: "Zulu" },
      { status: "draft", name: "Beta" },
      { status: "live", name: "Alpha" },
    ];
    expect(rows.sort(managementDirectoryOrder).map((r) => `${r.status}:${r.name}`)).toEqual([
      "live:Alpha", "live:Zulu", "prelaunch:Alpha", "draft:Beta",
    ]);
  });
});
