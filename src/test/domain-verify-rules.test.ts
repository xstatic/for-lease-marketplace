import { describe, expect, it } from "vitest";
import { isFreshVerification, isPrivateAddress, isVerifiableHostname, validNonce, verificationProof } from "@/lib/domain-verify-rules";

describe("domain verification rules", () => {
  it("accepts only public DNS names", () => {
    expect(isVerifiableHostname("daytonabeachforlease.com")).toBe(true);
    expect(isVerifiableHostname("www.brevardforlease.com")).toBe(true);
    for (const h of ["localhost", "127.0.0.1", "10.0.0.1", "db.internal", "router.local", "a.com:8080", "user@a.com", "printer.lan"]) expect(isVerifiableHostname(h)).toBe(false);
  });
  it("rejects private and internal addresses", () => {
    for (const ip of ["10.1.2.3", "127.0.0.1", "192.168.1.1", "172.16.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "garbage"]) expect(isPrivateAddress(ip)).toBe(true);
    for (const ip of ["185.41.148.226", "2a07:8240::226", "8.8.8.8"]) expect(isPrivateAddress(ip)).toBe(false);
  });
  it("requires a recent successful check", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    expect(isFreshVerification("2026-12-11T11:58:00Z", now)).toBe(true);
    expect(isFreshVerification("2026-12-11T11:50:00Z", now)).toBe(false);
    expect(isFreshVerification(null, now)).toBe(false);
  });
  it("binds the proof to market, host and nonce", async () => {
    const a = await verificationProof("m1", "a.com", "n".repeat(20));
    expect(a).toBe(await verificationProof("m1", "A.com", "n".repeat(20)));
    expect(a).not.toBe(await verificationProof("m2", "a.com", "n".repeat(20)));
    expect(a).not.toBe(await verificationProof("m1", "b.com", "n".repeat(20)));
    expect(validNonce("short")).toBe(false);
  });
});
