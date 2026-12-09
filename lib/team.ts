import type { FiatStep } from "./model/derive.ts";
import { fmtMonth } from "./model/dates.ts";

export function lastChange(steps: FiatStep[], asOf: string): string | null {
  const step = steps.filter((s) => s.date <= asOf).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!step) return null;
  const label = step.kind === "promotion" ? `Promoted to ${step.level}` : step.kind === "downlevel" ? `Downleveled to ${step.level}` : step.kind === "merit" ? "Merit Raise" : "Hired";
  return `${label} · ${fmtMonth(step.date)}`;
}
