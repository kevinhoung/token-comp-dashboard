import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "./_src.ts";
import { PERSONAS } from "../lib/model/personas.ts";
import { buildAll } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { lastChange } from "../lib/team.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";
const asOf = "2026-11-16", price = { date: "2026-11-16", price_usd: 10, source: "test" };
const tables = buildAll(PERSONAS, asOf, price.price_usd);
const model = (id: string) => deriveEmployee(tables, id, price, asOf);
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
test("team values derive from latest review and salary event", () => {
  for (const id of ["e_maya", "e_theo"]) {
    const m = model(id);
    assert.equal(m.rating?.cycle_date, "2026-11-01");
    assert.equal(m.rating?.label, m.ratingHistory.at(-1)?.label);
    assert.ok(lastChange(m.fiatSteps, asOf));
  }
  assert.equal(model("e_maya").rating?.label, "Meets Expectations");
  assert.equal(model("e_theo").rating?.label, "Exceeds Expectations");
  assert.equal(lastChange(model("e_maya").fiatSteps, asOf), "Promoted to L5 · May 2026");
  assert.equal(lastChange(model("e_theo").fiatSteps, asOf), "Promoted to L6 · Nov 2026");
});
test("guide answers and chart tooltip contain the requested content", () => {
  const ask = read("components/AskList.tsx"), bonus = ask.split('q: "How is my Bonus grant set?"')[1].split('  { q:')[0];
  assert.equal((bonus.match(/Refresher/g) ?? []).length, 1); // required smaller-than comparison only
  assert.ok(!bonus.includes("RECALIBRATION") && !bonus.includes("guideline"));
  for (const s of ["Why might my grant size change?", "Hire", "Bonus", "Refresher", "Promotion", "When", "Size", "Vesting", "aria-expanded", "aria-controls"]) assert.ok(ask.includes(s), s);
  const bars = read("components/YearBars.tsx");
  for (const s of ["Total", "Fiat", `${TOKEN_SYMBOL}`, `Avg ${TOKEN_SYMBOL} Price`, `${TOKEN_SYMBOL} distributed`, `${TOKEN_SYMBOL} estimate (TTM)`, "Line: last 4 Distribution Dates"]) assert.ok(bars.includes(s), s);
  assert.ok(!bars.includes("distDates"));
});

test("grant table labels are hidden without hiding number chips", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.ok(css.includes(".ask-grant .ask-lbl { display: none; }"));
  assert.ok(!css.includes(".ask-grant > div > span { display: none; }"));
});

test("current-year tooltip explains mixed valuation", () => {
  const bars = readFileSync(new URL("../components/YearBars.tsx", import.meta.url), "utf8");
  assert.ok(bars.includes("a.token_value_estimate > 0") && bars.includes(`${TOKEN_SYMBOL} estimate (TTM)`) && bars.includes('a.estimate ? " · Estimate" : ""'));
});
