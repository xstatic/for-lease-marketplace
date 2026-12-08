import { describe, it, expect, vi } from "vitest";
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
import { toast } from "sonner";
import { notify } from "@/lib/notify";

describe("platform toasts", () => {
  it("every kind auto-dismisses after five seconds", () => {
    for (const kind of ["success", "error", "warning", "info"] as const) {
      notify[kind]("Hello");
      expect(toast[kind]).toHaveBeenCalledWith("Hello", expect.objectContaining({ duration: 5000 }));
    }
  });
});
