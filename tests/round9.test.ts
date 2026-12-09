import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "./_src.ts";
import { distributionDateAverage, priceOn } from "../lib/model/prices.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";

const asOf = "2026-11-16";
const mean = (xs: number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10_000) / 10_000;
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("full year averages the four quarter-end closes", () => {
  const d = distributionDateAverage(2024, asOf)!;
  const dates = ["2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31"];
  assert.deepEqual(d.dates.map((x) => x.date), dates);
  assert.equal(d.price_usd, mean(dates.map((x) => priceOn(x)!)));
  assert.equal(d.basis, "year");
});

test("current year uses the 3 distribution dates to date; forecast uses the last 4", () => {
  const cur = distributionDateAverage(2026, asOf)!;
  assert.deepEqual(cur.dates.map((x) => x.date), ["2026-03-31", "2026-06-30", "2026-09-30"]);
  assert.equal(cur.basis, "to_date");
  assert.equal(cur.price_usd, mean(cur.dates.map((x) => priceOn(x.date)!)));
  const fc = distributionDateAverage(2027, asOf)!;
  assert.deepEqual(fc.dates.map((x) => x.date), ["2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"]);
  assert.equal(fc.basis, "forecast");
  assert.equal(fc.price_usd, mean(fc.dates.map((x) => priceOn(x.date)!)));
});

test("dates before the saved history are skipped", () => {
  const d = distributionDateAverage(2019, asOf)!;
  assert.deepEqual(d.dates.map((x) => x.date), ["2019-06-30", "2019-09-30", "2019-12-31"]);
});

test("chart receives distribution averages and shows the new legend and tooltip copy", () => {
  const page = read("app/e/[id]/page.tsx"), bars = read("components/YearBars.tsx");
  assert.ok(page.includes("distributionDateAverage(r.year, asOf)"));
  assert.equal((page.match(/dist=\{dist\}/g) ?? []).length, 2);
  assert.ok(!page.includes("calendarYearAverage"));
  assert.ok(bars.includes(`Avg ${TOKEN_SYMBOL} Price on Distribution Dates`));
  assert.ok(bars.includes(`${TOKEN_SYMBOL} distributed`) && bars.includes(`Line: last 4 Distribution Dates · ${TOKEN_SYMBOL} at Average ${TOKEN_SYMBOL} Price (TTM)`));
  assert.ok(!bars.includes("(year to date)") && !bars.includes("TTM forecast assumption"));
});
