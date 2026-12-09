// Regenerates data/snapshot.json, data/csv/*.csv and data/reference_totals.csv from the rules.
// Run: npm run snapshot -- --as-of 2026-11-16 [--price 65000]
// Defaults: as-of = today (PT); price = last close of data/token_price_history.json (real BTC-USD daily closes, Coinbase).
import { writeFileSync, mkdirSync } from "node:fs";
import { DATA_VALID_THROUGH, FX } from "../lib/model/config.ts";
import { todayPT } from "../lib/model/dates.ts";
import { PERSONAS } from "../lib/model/personas.ts";
import { PRICE_HISTORY, PRICE_ROWS, lastSavedClose } from "../lib/model/prices.ts";
import { buildAll } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { calibrations } from "../lib/model/guidelines.ts";

const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const asOf = arg("--as-of") ?? todayPT();
if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw new Error(`--as-of must be YYYY-MM-DD (got ${asOf})`);
const saved = { date: PRICE_HISTORY.last, price_usd: lastSavedClose(), source: PRICE_HISTORY.source };
const price = arg("--price") ? { date: asOf, price_usd: Number(arg("--price")), source: "pinned (--price)" } : saved;
if (!(price.price_usd > 0)) throw new Error("bad --price");

const t = buildAll(PERSONAS, asOf, price.price_usd);
const csv = (rows: Record<string, unknown>[], cols = Object.keys(rows[0])) =>
  [cols.join(","), ...rows.map((r) => cols.map((c) => (r[c] === null || r[c] === undefined ? "" : String(r[c]))).join(","))].join("\n") + "\n";
mkdirSync("data/csv", { recursive: true });
writeFileSync("data/csv/dim_employee.csv", csv(t.employees as never));
writeFileSync("data/csv/fct_salary_history.csv", csv(t.salary as never));
writeFileSync("data/csv/fct_token_grants.csv", csv(t.grants as never,
  ["grant_id", "employee_id", "grant_type", "grant_date", "cycle", "level", "rating", "guideline_date", "value_usd", "grant_price_usd", "price_estimated", "units", "is_sample"]));
writeFileSync("data/csv/dim_token_guideline.csv", csv(t.guidelines as never));
writeFileSync("data/csv/fct_token_vesting.csv", csv(t.vesting as never));
writeFileSync("data/csv/fct_token_distribution.csv", csv(t.distributions as never));
writeFileSync("data/csv/fct_performance_rating.csv", csv(t.ratings as never));
writeFileSync("data/csv/dim_fx_rate.csv", csv(Object.entries(FX.usdTo).map(([currency, rate]) => ({
  rate_date: FX.date, base: "USD", currency, rate, source: FX.source, is_sample: false }))));
// Real BTC-USD daily closes (Coinbase Exchange public candles, UTC day) used for grant and vest-date prices; not sample data.
writeFileSync("data/csv/dim_token_price.csv", csv(PRICE_ROWS.map(([price_date, price_usd]) => ({ price_date, price_usd, price_type: "daily_close", is_sample: false }))));

const ref: Record<string, unknown>[] = [];
for (const e of t.employees) { const m = deriveEmployee(t, e.employee_id, price, asOf); for (const y of m.years)
  ref.push({ employee_id: e.employee_id, year: y.year, current: y.current, forecast: y.forecast, partial: y.partial, currency: e.pay_currency,
    fiat: y.fiat, fiat_to_date: y.fiat_to_date, fiat_projected: y.fiat_projected,
    token_units: y.token_units, token_units_to_date: y.token_units_to_date, token_units_projected: y.token_units_projected,
    token_price_usd: price.price_usd, token_price_date: price.date, token_ttm_avg_usd: m.ttm.price_usd, token_units_actual: y.token_units_actual, token_units_estimate: y.token_units_estimate,
    token_value_actual: y.token_value_actual, token_value_estimate: y.token_value_estimate, token_value: y.token_value, total: y.total, as_of: asOf }); }
writeFileSync("data/reference_totals.csv", csv(ref));

writeFileSync("data/snapshot.json", JSON.stringify({
  meta: { label: "Fictional sample data", built_as_of: asOf, valid_through: DATA_VALID_THROUGH, fx: FX,
    token_price: price, price_history: PRICE_HISTORY, generated_by: "scripts/build-snapshot.ts" },
  ...t,
}, null, 1) + "\n");
console.log(`snapshot as of ${asOf}: ${calibrations(t.guidelines!).length} guideline calibrations, ${t.employees.length} employees, ${t.grants.length} grants, ${t.vesting.length} tranches, ${t.distributions.length} batches, ${t.ratings.length} ratings`);
