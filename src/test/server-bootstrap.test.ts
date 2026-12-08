import { initializeServerMetadata } from "../server";
import { describe, expect, it } from "vitest";

describe("production metadata bootstrap", () => {
  it("provides working metadata before loading the WebAuthn server dependency", async () => {
    await initializeServerMetadata();
    const target = {};
    expect(typeof Reflect.getMetadata).toBe("function");
    Reflect.defineMetadata("bootstrap-check", 42, target);
    expect(Reflect.getMetadata("bootstrap-check", target)).toBe(42);
    const webauthn = await import("@simplewebauthn/server");
    expect(typeof webauthn.verifyRegistrationResponse).toBe("function");
  });
});