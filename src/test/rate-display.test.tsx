import { afterEach, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useRateDisplay } from "@/hooks/use-rate-display";

afterEach(() => { cleanup(); localStorage.clear(); });

it("starts annual and remembers monthly preference across subscribers and remounts", () => {
  localStorage.clear();
  const first = renderHook(() => useRateDisplay());
  const second = renderHook(() => useRateDisplay());
  expect(first.result.current.period).toBe("year");
  act(() => first.result.current.setPeriod("month"));
  expect(second.result.current.period).toBe("month");
  expect(localStorage.getItem("fl_rate_period")).toBe("month");
  first.unmount();
  const returning = renderHook(() => useRateDisplay());
  expect(returning.result.current.period).toBe("month");
});