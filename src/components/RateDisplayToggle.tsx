import { useRateDisplay } from "@/hooks/use-rate-display";
import { Button } from "./ui/button";

export function RateDisplayToggle() {
  const { period, setPeriod } = useRateDisplay();
  return (
    <div role="group" aria-label="Commercial rate display" className="inline-flex shrink-0 gap-1 rounded-md bg-secondary p-1">
      {(["year", "month"] as const).map((value) => (
        <Button key={value} type="button" size="sm" variant={period === value ? "default" : "ghost"} aria-pressed={period === value} onClick={() => setPeriod(value)}>
          {value === "year" ? "$/SF/YR" : "$/SF/MO"}
        </Button>
      ))}
    </div>
  );
}