import { describe, expect, it } from "vitest";
import { geographicMarketName } from "@/lib/market-names";

describe("administrative market names", () => {
  it("uses only the geographic name for Daytona Beach", () => {
    expect(geographicMarketName("Daytona Beach For Lease")).toBe("Daytona Beach");
  });

  it("uses only the geographic name for Miami Beach", () => {
    expect(geographicMarketName("Miami Beach For Lease")).toBe("Miami Beach");
  });

  it("does not alter the management brand", () => {
    expect(geographicMarketName("For Lease Manager")).toBe("For Lease Manager");
  });
});
