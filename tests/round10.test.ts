import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "./_src.ts";
import { PERSONAS } from "../lib/model/personas.ts";
import { buildAll } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { FX } from "../lib/model/config.ts";
import { priceOn, ttmAverage } from "../lib/model/prices.ts";
import { yearOf } from "../lib/model/dates.ts";
import { DISCLAIMER, VALUATION, VALUATION_FORMULA, VALUED_AT } from "../lib/explain.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";

const asOf = "2026-11-16", price = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, asOf, price.price_usd);
const TTM = ttmAverage(asOf, price.price_usd).price_usd;
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// Expected year values straight from the tranche table: distributed at the distribution-date close, the rest at TTM.
function expected(tables: typeof t, id: string, year: number) {
  const ccy = tables.employees.find((e) => e.employee_id === id)!.pay_currency, fx = FX.usdTo[ccy];
  let actualUsd = 0, actualUnits = 0;
  for (const v of tables.vesting) if (v.employee_id === id && yearOf(v.vest_date) === year && v.distribution_date <= asOf) {
    actualUsd += v.units * priceOn(v.distribution_date)!; actualUnits += v.units;
  }
  return { actualUnits, actual: Math.round(actualUsd * fx), fx };
}

test("a distributed tranche is valued at the close on its distribution date", () => {
  for (const p of PERSONAS) {
    const m = deriveEmployee(t, p.id, price, asOf);
    for (const y of m.years.filter((r) => r.year < 2026)) {
      const e = expected(t, p.id, y.year);
      assert.equal(y.token_units_actual, y.token_units, `${p.id} ${y.year} fully distributed`);
      assert.equal(y.token_value_actual, e.actual, `${p.id} ${y.year}`);
      assert.equal(y.token_value_estimate, 0);
    }
  }
  // Maya 2025: every tranche is distributed; spot-check one tranche's close.
  const tr = t.vesting.find((v) => v.employee_id === "e_maya" && v.vest_date.startsWith("2025-"))!;
  assert.ok(priceOn(tr.distribution_date)! > 0 && tr.distribution_date <= asOf);
});

test(`undistributed and forecast ${TOKEN_SYMBOL} use the Average ${TOKEN_SYMBOL} Price (TTM)`, () => {
  for (const p of PERSONAS) {
    const m = deriveEmployee(t, p.id, price, asOf), fx = FX.usdTo[m.employee.pay_currency];
    const y26 = m.years.find((r) => r.year === 2026)!, y27 = m.years.find((r) => r.year === 2027)!;
    // Nov 1 2026 vests are distributed Dec 31 2026, after asOf: estimate.
    const pending = t.vesting.filter((v) => v.employee_id === p.id && yearOf(v.vest_date) === 2026 && v.distribution_date > asOf)
      .reduce((a, v) => a + v.units, 0);
    assert.ok(pending > 0);
    assert.equal(y26.token_units_estimate, pending);
    assert.equal(y26.token_value_estimate, Math.round(pending * TTM * fx));
    assert.equal(y26.token_value_actual, expected(t, p.id, 2026).actual);
    assert.equal(y27.token_units_actual, 0);
    assert.equal(y27.token_value, Math.round(y27.token_units * TTM * fx));
  }
});

test("year total = Fiat + sum of tranche values; YoY uses the new totals", () => {
  for (const p of PERSONAS) {
    const m = deriveEmployee(t, p.id, price, asOf);
    for (const y of m.years) {
      assert.equal(y.token_value, y.token_value_actual + y.token_value_estimate);
      assert.equal(y.total, y.fiat + y.token_value);
      assert.equal(y.token_units, y.token_units_actual + y.token_units_estimate);
      assert.equal(y.token_value_projected, y.token_value - y.token_value_to_date);
      const prev = m.years.find((r) => r.year === y.year - 1);
      if (prev) assert.equal(m.changes[y.year].total, y.total - prev.total);
    }
  }
});

test("a tranche vesting in December keeps its vest year but uses its own next-year distribution close", () => {
  const t2 = structuredClone(t);
  const tr = t2.vesting.find((v) => v.employee_id === "e_maya" && v.vest_date.startsWith("2024-"))!;
  tr.vest_date = "2024-12-15"; tr.distribution_date = "2025-03-31";
  const y24 = deriveEmployee(t2, "e_maya", price, asOf).years.find((r) => r.year === 2024)!;
  const before = deriveEmployee(t, "e_maya", price, asOf).years.find((r) => r.year === 2024)!;
  assert.equal(y24.token_units, before.token_units);
  assert.equal(y24.token_value_actual, expected(t2, "e_maya", 2024).actual);
  assert.notEqual(y24.token_value_actual, before.token_value_actual);
});

test("Total Comp card, By Year chart, My Team and 1:1 Guide read the same year rows", () => {
  const page = read("app/e/[id]/page.tsx"), guide = read("app/e/[id]/guide/page.tsx"), bars = read("components/YearBars.tsx"), team = read("app/team/page.tsx");
  assert.ok(page.includes("{S(y.total)}") && page.includes("years={m.years}"));
  assert.ok(bars.includes("convert(y.fiat, pay, ccy), l = convert(y.token_value, pay, ccy)"));
  assert.ok(bars.includes("convert(y.token_value_actual, pay, ccy)"), `solid ${TOKEN_SYMBOL} = distributed actual`);
  assert.ok(guide.includes("{S(yn.token_value)}") && guide.includes("<YearBars years={m.years}"));
  assert.ok(team.includes("y.total") && team.includes("f.total"));
  const maya = deriveEmployee(t, "e_maya", price, asOf), y26 = maya.years.find((r) => r.year === 2026)!;
  assert.equal(y26.total, y26.fiat + y26.token_value); // card total = bar height in pay currency
});

test("valuation copy is the same everywhere", () => {
  assert.equal(VALUATION.lead, "Fiat earned or projected + tokens vesting in the year (distributed or pending distribution).");
  assert.ok(VALUATION.bullets!.join(" ").includes(`Distributed ${TOKEN_SYMBOL}: valued at closing price on Distribution Date.`) && !VALUATION_FORMULA.includes("actually received"));
  assert.equal(VALUED_AT, `Valued at ${TOKEN_SYMBOL} Price on Distribution Dates · Average ${TOKEN_SYMBOL} Price (TTM) for estimates`);
  assert.equal(DISCLAIMER, "Includes future estimates, accuracy not guaranteed due to fluctuating token prices.");
  const page = read("app/e/[id]/page.tsx");
  assert.ok(page.includes("<TipBody text={VALUATION} />") && page.includes("{VALUED_AT}") && page.includes("{DISCLAIMER}"));
  assert.ok(!page.includes(`Calculation: Fiat + ${TOKEN_SYMBOL} Vested × Average ${TOKEN_SYMBOL} Price (TTM)`) && !page.includes(`Valued at Average ${TOKEN_SYMBOL} Price (TTM)`));
  assert.ok(!read("components/VestingCard.tsx").includes("VALUATION_RULE") && !read("lib/explain.ts").includes("actually received"));
  assert.ok(read("app/e/[id]/guide/page.tsx").includes(`Estimate at Average ${TOKEN_SYMBOL} Price (TTM)`));
  const bars = read("components/YearBars.tsx");
  assert.ok(bars.includes(`${TOKEN_SYMBOL} distributed`) && bars.includes(`${TOKEN_SYMBOL} estimate (TTM)`));
  assert.ok(bars.includes(`Avg ${TOKEN_SYMBOL} Price on Distribution Dates`));
  const readme = read("README.md");
  assert.ok(readme.includes("fictional sample data") && readme.includes("real Bitcoin (BTC-USD) daily closes") && readme.includes("Coinbase Exchange")
    && readme.includes("2026-12-09") && !/synthetic/i.test(readme));
  for (const f of ["app/e/[id]/page.tsx", "app/e/[id]/guide/page.tsx"]) assert.ok(read(f).includes("/>Projected / Estimate</span>"), f);
});
