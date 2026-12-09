import { test } from "node:test";
import assert from "node:assert/strict";
import { PERSONAS } from "../lib/model/personas.ts";
import { buildAll } from "../lib/model/rules.ts";
import { deriveEmployee, convert } from "../lib/model/derive.ts";
import { distributionDateAverage } from "../lib/model/prices.ts";
import { priceAxisMax } from "../lib/year-bars-geometry.ts";

const asOf = "2026-11-16", price = { date: "2026-11-16", price_usd: 10, source: "test" };
const tables = buildAll(PERSONAS, asOf, price.price_usd);
test("340-wide chart price points clear each person's bar labels", () => {
  for (const person of PERSONAS) {
    const model = deriveEmployee(tables, person.id, price, asOf);
    const totals = model.years.map(y => convert(y.fiat, model.employee.pay_currency, model.employee.pay_currency) + convert(y.token_value, model.employee.pay_currency, model.employee.pay_currency));
    const top = 34, bottom = 170, max = Math.max(...totals) * 1.1;
    const baselines = totals.map(total => top + (bottom - top) * (1 - total / max) - 10);
    const prices = model.years.map(y => distributionDateAverage(y.year, asOf)?.price_usd ?? null);
    const axis = priceAxisMax(prices, baselines, top, bottom);
    assert.equal(axis % 20, 0);
    prices.forEach((p, i) => { if (p !== null) assert.ok(top + (bottom - top) * (1 - p / axis) > baselines[i] + 14, `${person.id} ${model.years[i].year}`); });
  }
});
