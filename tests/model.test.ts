import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "./_src.ts";
import { PERSONAS } from "../lib/model/personas.ts";
import { buildAll, splitTranches } from "../lib/model/rules.ts";
import { deriveEmployee, convert } from "../lib/model/derive.ts";
import { addMonths, addYears } from "../lib/model/dates.ts";
import { canSeeGuide, canView } from "../lib/model/access.ts";
import { FX, LEVELS, fixUnits, guideline, sumUnits } from "../lib/model/config.ts";
import { ttmAverage } from "../lib/model/prices.ts";
import { tableOn } from "../lib/model/guidelines.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";

// Pinned: today = Nov 16, 2026 (PT); current token price $10 (saved Nov 12, 2026).
// Grant prices are the real BTC-USD daily closes in data/token_price_history.json (Coinbase, fetched 2026-12-09).
const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);
const maya = deriveEmployee(t, "e_maya", PRICE, AS_OF);
const history = JSON.parse(readFileSync(new URL("../data/token_price_history.json", import.meta.url), "utf8")).rows as [string, number][];
const TTM = ttmAverage(AS_OF, PRICE.price_usd).price_usd;

test("whole levels L1 to L8 with the guideline table; no level.step anywhere in the data", () => {
  assert.deepEqual(LEVELS, ["L1", "L2", "L3", "L4", "L5", "L6", "L7", "L8"]);
  assert.deepEqual(LEVELS.map(guideline), [20_000, 40_000, 80_000, 120_000, 200_000, 280_000, 360_000, 450_000]);
  assert.throws(() => guideline(["L5", "2"].join("."))); // no level.step
  for (const p of PERSONAS) for (const s of p.salary) assert.match(s.level, /^L[1-8]$/, `${p.id} ${s.date}`);
  for (const r of [...t.employees, ...t.salary]) assert.match(r.level, /^L[1-8]$/);
  // Merits never change the level.
  for (const p of PERSONAS) p.salary.forEach((s, i) => { if (i && s.event === "merit") assert.equal(s.level, p.salary[i - 1].level, `${p.id} ${s.date}`); });
});

test("Maya's grants match the hand-checked example", () => {
  const g = maya.grants.map((x) => `${x.grant_type}|${x.grant_date}|${x.grant_price_usd}|${x.units}`);
  // Units come from the grant guideline table in force on the grant date, not from the grant-date price.
  // Tables: May 1, 2021 (reference $38,507.8227), Nov 1, 2024 ($63,303.4429), Nov 1, 2025 ($111,174.9169).
  assert.equal(g.length, 13); // Hire, 8 Bonus (every cycle from May 2023), 3 annual Refreshers, 1 Promotion grant
  assert.equal(g[0], "new_hire|2022-10-01|19315.27|3.12"); // L4 $120,000 / $38,507.8227 = 3.116 -> 3.12 BTC
  assert.deepEqual(maya.grants[0].tranches.map((x) => x.units), [0.936, 1.248, 0.624, 0.312]); // 30/40/20/10, remainder last
  assert.deepEqual(maya.grants[0].tranches.map((x) => x.date), ["2023-10-01", "2024-10-01", "2025-10-01", "2026-10-01"]);
  assert.deepEqual(maya.grants[0].tranches.map((x) => x.distribution_date), ["2023-12-31", "2024-12-31", "2025-12-31", "2026-12-31"]);
});

test(`Average ${TOKEN_SYMBOL} Price (TTM): mean daily close over the 12 months ending on asOf`, () => {
  const win = history.filter(([d]) => d > "2025-11-16" && d <= AS_OF);
  assert.equal(win.length, 365);
  const want = Math.round((win.reduce((a, [, p]) => a + p, 0) / win.length) * 10_000) / 10_000;
  assert.deepEqual(ttmAverage(AS_OF, 1), { price_usd: want, days: 365, from: "2025-11-17", to: AS_OF });
  assert.equal(maya.ttm.price_usd, want);
  assert.deepEqual(ttmAverage("1990-01-01", 7), { price_usd: 7, days: 0, from: "1989-01-01", to: "1990-01-01" }); // no history: fallback
  // token not yet distributed and forecast token use the TTM average, not the current price (round 10; distributed token: round10.test.ts).
  for (const y of maya.years) assert.equal(y.token_value_estimate, Math.round(y.token_units_estimate * want));
});

test(`Maya headline numbers: total = Fiat earned + ${TOKEN_SYMBOL} vested in the year (distributed at distribution-date closes, rest at TTM)`, () => {
  const y = Object.fromEntries(maya.years.map((r) => [r.year, r]));
  assert.deepEqual(maya.years.map((r) => r.year), [2022, 2023, 2024, 2025, 2026, 2027]);
  // 2025: Jan 1-Oct 31 (304 days) at $172,000 + Nov 1-Dec 31 (61 days) at $180,000, / 365 = $173,336.99
  assert.equal(y[2025].fiat, 173_337);
  for (const row of maya.years) assert.equal(row.total, row.fiat + row.token_value_actual + Math.round(row.token_units_estimate * TTM));
  assert.equal(y[2026].fiat, 193_425);
  assert.equal(y[2027].fiat, 200_000);
  assert.equal(y[2027].forecast, true);
});

test("pay rules: Theo > Maya now; calendar-year Fiat rises every full year", () => {
  const usd = (id: string, d: string) => {
    const p = PERSONAS.find((x) => x.id === id)!;
    const s = p.salary.filter((x) => x.date <= d).at(-1)!;
    return s.amount / FX.usdTo[p.currency];
  };
  const theo = usd("e_theo", AS_OF), mayaNow = usd("e_maya", AS_OF);
  assert.ok(theo > mayaNow, `${theo} > ${mayaNow}`);
  // Full calendar years (not the partial hire year) rise every year, through the forecast year.
  // Exception: Theo's May 2022 downlevel cut his pay to L5 pay, so his 2023 Fiat dips below 2022.
  for (const p of PERSONAS) {
    const ys = deriveEmployee(t, p.id, PRICE, AS_OF).years.filter((y) => !y.partial);
    for (let i = 1; i < ys.length; i++) {
      if (p.id === "e_theo" && ys[i].year === 2023) assert.ok(ys[i].fiat < ys[i - 1].fiat, `${p.id} ${ys[i].year}`);
      else assert.ok(ys[i].fiat > ys[i - 1].fiat, `${p.id} ${ys[i].year}`);
    }
  }
});

test("scenarios: downlevel gets no grant and never claws back; refresher follows the level; uplevel brings a promotion grant", () => {
  const theo = t.grants.filter((g) => g.employee_id === "e_theo");
  // Hire grant stays as granted at L6 (May 2021 table) after the May 2022 downlevel; the downlevel cycle has no grant at all.
  assert.deepEqual(theo.filter((g) => g.grant_type === "new_hire").map((g) => [g.level, g.units]), [["L6", 7.27]]);
  assert.equal(theo.some((g) => g.grant_date === "2022-05-01"), false);
  const refs = theo.filter((g) => g.grant_type === "refresh");
  // Annual from Nov 2022 (first cycle 12+ months after the Jun 2021 hire): L5 Refresher while downleveled; the Nov 2026
  // promotion back to L6 replaces that year's Refresher with a Promotion grant.
  assert.deepEqual(refs.map((g) => g.grant_date), ["2022-11-01", "2023-11-01", "2024-11-01", "2025-11-01"]);
  assert.deepEqual(refs.map(g => g.level), Array(4).fill("L5"));
  // Promotion grant on the promotion date = the Refresher it replaces (at the new level) x 2, rounded up to 0.001 BTC.
  // Theo: replaced L6 Refresher 4.895 -> 9.79 BTC (the Nov 2025 table's L6 Promotion row is 1 = 2 x 0.5).
  const promo = (id: string) => t.grants.filter((g) => g.employee_id === id && g.grant_type === "promotion");
  assert.deepEqual(promo("e_theo").map((g) => [g.grant_date, g.level, g.units]), [["2026-11-01", "L6", 9.79]]);
  assert.equal(tableOn(t.guidelines!, "2026-11-01").table.L6.promotion, 1);
  assert.ok(promo("e_theo")[0].units > refs.at(-1)!.units);
  // Maya: promoted May 1, 2026; her Promotion grant is that day: replaced L5 Refresher 2.375 -> 4.75 BTC.
  assert.deepEqual(promo("e_maya").map((g) => [g.grant_date, g.level, g.units]), [["2026-05-01", "L5", 4.75]]);
  assert.equal(tableOn(t.guidelines!, "2026-05-01").table.L5.promotion, 0.72);
});

test("snapshot fixture and reference totals match the derivation", () => {
  const snap = JSON.parse(readFileSync(new URL("../data/snapshot.json", import.meta.url), "utf8"));
  assert.equal(snap.meta.built_as_of, AS_OF);
  for (const k of ["employees", "salary", "grants", "vesting", "ratings", "distributions", "guidelines"] as const) assert.deepEqual(snap[k], t[k], k);
  const glCsv = readFileSync(new URL("../data/csv/dim_token_guideline.csv", import.meta.url), "utf8").trim().split("\n");
  assert.equal(glCsv.length - 1, t.guidelines!.length);
  const [head, ...lines] = readFileSync(new URL("../data/reference_totals.csv", import.meta.url), "utf8").trim().split("\n");
  const cols = head.split(",");
  assert.ok(lines.length > 0);
  for (const l of lines) {
    const r = Object.fromEntries(l.split(",").map((v, i) => [cols[i], v]));
    assert.equal(r.as_of, AS_OF);
    const m = deriveEmployee(t, r.employee_id, { date: r.token_price_date, price_usd: Number(r.token_price_usd), source: "" }, AS_OF);
    const row = m.years.find((x) => x.year === Number(r.year))!;
    const keys = ["fiat", "fiat_to_date", "fiat_projected", "token_units", "token_units_to_date", "token_units_projected", "token_value", "total"] as const;
    assert.deepEqual(keys.map((k) => row[k]), keys.map((k) => Number(r[k])), `${r.employee_id} ${r.year}`);
    assert.equal(Number(r.token_ttm_avg_usd), m.ttm.price_usd);
    assert.equal(row.total, row.fiat + row.token_value);
  }
});

test("every grant's tranches add up to its units; Bonus vests in 6 months, Refresher and Promotion in 12", () => {
  for (const g of t.grants) {
    const tr = t.vesting.filter((v) => v.grant_id === g.grant_id);
    assert.equal(sumUnits(tr.map((v) => v.units)), g.units, g.grant_id);
    for (const v of tr) assert.equal(fixUnits(v.units), v.units, `${g.grant_id} ${v.vest_date} stored at 4 decimals`);
    if (g.grant_type === "new_hire") assert.equal(tr.length, 4);
    else assert.deepEqual(tr.map((v) => v.vest_date), [addMonths(g.grant_date, g.grant_type === "bonus" ? 6 : 12)], g.grant_id);
  }
  // Tranches floor to 0.0001 BTC, remainder in the last one.
  assert.deepEqual(splitTranches(10, [0.3, 0.4, 0.2, 0.1]), [3, 4, 2, 1]);
  assert.deepEqual(splitTranches(7.27, [0.3, 0.4, 0.2, 0.1]), [2.181, 2.908, 1.454, 0.727]);
  assert.deepEqual(splitTranches(0.0007, [0.3, 0.4, 0.2, 0.1]), [0.0002, 0.0002, 0.0001, 0.0002]);
});

test("new hire grants happen once, at hire; bonus eligibility; nothing after today", () => {
  for (const p of PERSONAS) {
    const nh = t.grants.filter((g) => g.employee_id === p.id && g.grant_type === "new_hire");
    assert.equal(nh.length, 1); assert.equal(nh[0].grant_date, p.hire);
  }
  assert.ok(t.grants.every((g) => g.grant_date <= AS_OF && !g.price_estimated));
  assert.equal(t.grants.some((g) => g.employee_id === "e_maya" && g.grant_type === "bonus" && g.grant_date === "2022-11-01"), false); // 1 month after hire
  assert.equal(t.grants.some((g) => g.employee_id === "e_maya" && g.grant_type === "bonus" && g.grant_date === "2023-05-01"), true); // 7 months
  assert.equal(t.grants.some((g) => g.employee_id === "e_maya" && g.grant_type === "refresh" && g.grant_date === "2023-05-01"), false); // tenure 7 months
  assert.equal(t.grants.some((g) => g.employee_id === "e_theo" && g.grant_type === "bonus" && g.grant_date === "2021-11-01"), false); // 5 months after hire
  // Built at an earlier date, later cycles and salary events are not known yet.
  const early = buildAll(PERSONAS, "2026-10-15");
  assert.ok(early.grants.every((g) => g.grant_date <= "2026-10-15"));
  assert.equal(early.employees.find((e) => e.employee_id === "e_theo")!.level, "L5"); // Nov 2026 promotion not known yet
});

test("month-end anniversaries clamp to the last day", () => {
  assert.equal(addYears("2024-02-29", 1), "2025-02-28");
  assert.equal(addMonths("2025-08-31", 6), "2026-02-28");
});

test("currency conversion uses the fixed rate", () => {
  assert.equal(convert(100_000, "USD", "EUR"), 85_106);
  assert.equal(convert(100_000, "GBP", "USD"), Math.round(100_000 / 0.74264));
});

test("profiles: only Maya and Theo; Theo is the People Manager of Maya", () => {
  assert.deepEqual(PERSONAS.map((p) => p.id), ["e_maya", "e_theo"]);
  const E = t.employees;
  assert.equal(E.length, 2);
  assert.deepEqual(E.filter((e) => e.manager_id === "e_theo").map((e) => e.employee_id), ["e_maya"]);
  const theo = E.find((e) => e.employee_id === "e_theo")!;
  assert.deepEqual([theo.job_title, theo.level, theo.manager_id, theo.manager_name], ["Engineering Manager", "L6", null, "Dana Cole"]);
  assert.deepEqual(deriveEmployee(t, "e_maya", PRICE, AS_OF).manager?.display_name, "Theo Park");
  assert.deepEqual(deriveEmployee(t, "e_theo", PRICE, AS_OF).reports.map((e) => e.employee_id), ["e_maya"]);
});

test("access: own page, People Manager sees reports, guide only for the manager", () => {
  const E = t.employees;
  assert.ok(canView("e_maya", "e_maya", E));
  assert.ok(!canView("e_maya", "e_theo", E));
  assert.ok(canView("e_theo", "e_maya", E));
  assert.ok(canSeeGuide("e_theo", "e_maya", E));
  assert.ok(!canSeeGuide("e_maya", "e_maya", E));
  assert.ok(!canSeeGuide("e_theo", "e_theo", E));
  assert.ok(!canSeeGuide("e_maya", "e_theo", E));
});
