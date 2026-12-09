// v5 rules: May/Nov cycles, quarterly distribution, ratings -> bonus, day-prorated Fiat, vest-date valuation, status pill.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "./_src.ts";
import { PERSONAS, type PersonaSpec } from "../lib/model/personas.ts";
import { batchDistributions, buildAll, buildPersona, checkMeritSpacing, checkPromotionSpacing } from "../lib/model/rules.ts";
import { deriveEmployee, distributionDate, fiatEarned, vestedWorth } from "../lib/model/derive.ts";
import { addMonths, todayPT } from "../lib/model/dates.ts";
import { BONUS_ELIGIBILITY_MONTHS, DATA_VALID_THROUGH, RATINGS, RATING_CODES, REFRESH_MIN_TENURE_MONTHS, cycleDates, displayYears, latestCycle,
  fixUnits, nextCycle, sumUnits } from "../lib/model/config.ts";
import { PRICE_HISTORY, priceOn } from "../lib/model/prices.ts";
import { pickYear } from "../lib/params.ts";
import type { RawTables, Tranche } from "../lib/model/types.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";

const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);
const models = Object.fromEntries(PERSONAS.map((p) => [p.id, deriveEmployee(t, p.id, PRICE, AS_OF)]));
const history = new Map(JSON.parse(readFileSync(new URL("../data/token_price_history.json", import.meta.url), "utf8")).rows as [string, number][]);

test("DATA_VALID_THROUGH has not passed the pinned date (rebase personas.ts when this fails)", () => {
  assert.ok(DATA_VALID_THROUGH >= AS_OF, `sample data valid through ${DATA_VALID_THROUGH}`);
});

test("todayPT uses Pacific time; displayYears and pickYear follow asOf", () => {
  assert.equal(todayPT(new Date("2026-11-17T07:30:00Z")), "2026-11-16"); // 11:30 PM PST
  assert.equal(todayPT(new Date("2026-11-17T08:30:00Z")), "2026-11-17");
  assert.deepEqual(displayYears(AS_OF), [2026, 2027]);
  assert.deepEqual(displayYears("2027-01-01"), [2027, 2028]);
  assert.equal(pickYear(undefined, AS_OF), 2026);
  assert.equal(pickYear("2027", AS_OF), 2027);
  assert.equal(pickYear("2025", AS_OF), 2026);
});

test("cycle dates are only May 1 and Nov 1, and every cycle event uses them", () => {
  const all = cycleDates("2020-01-01", "2027-12-31");
  assert.equal(all.length, 16);
  assert.ok(all.every((d) => d.endsWith("-05-01") || d.endsWith("-11-01")));
  assert.equal(latestCycle(AS_OF), "2026-11-01");
  assert.equal(nextCycle(AS_OF), "2027-05-01");
  assert.equal(latestCycle("2026-10-31"), "2026-05-01");
  const isCycle = (d: string) => /-(05|11)-01$/.test(d);
  for (const g of t.grants) if (g.grant_type !== "new_hire") assert.ok(isCycle(g.grant_date), g.grant_id);
  for (const s of t.salary) if (s.event !== "hire") assert.ok(isCycle(s.effective_date), `${s.employee_id} ${s.effective_date}`);
  for (const r of t.ratings) assert.ok(isCycle(r.cycle_date));
  for (const m of Object.values(models)) for (const p of m.projected) assert.ok(isCycle(p.grant_date));
});

test("everyone is reviewed every cycle (May 1 and Nov 1) once eligible: a rating and Bonus every cycle, one annual Refresher or Promotion grant", () => {
  for (const p of PERSONAS) {
    const eligible = cycleDates(addMonths(p.hire, BONUS_ELIGIBILITY_MONTHS), AS_OF);
    const rated = t.ratings.filter((r) => r.employee_id === p.id).map((r) => r.cycle_date);
    assert.deepEqual(rated, eligible, `${p.id} ratings`);
    // Every eligible cycle is listed explicitly in the persona (no silent defaults).
    assert.deepEqual(Object.keys(p.ratings ?? {}).sort(), eligible, `${p.id} rating spec`);
    const g = (type: string) => t.grants.filter((x) => x.employee_id === p.id && x.grant_type === type).map((x) => x.grant_date);
    const paid = eligible.filter((c) => RATINGS[p.ratings![c]].multiplier > 0);
    assert.deepEqual(g("bonus"), paid, `${p.id} bonus`);
    // Both start on an annual Nov cycle (first cycle 12+ months after hire); the Promotion grant is on the promotion date.
    const first = cycleDates(addMonths(p.hire, REFRESH_MIN_TENURE_MONTHS), AS_OF)[0];
    assert.equal(first.slice(5), "11-01", p.id);
    assert.deepEqual(g("refresh"), cycleDates(first, "2025-12-31").filter((c) => c.slice(5) === "11-01"), `${p.id} refreshers`);
    assert.deepEqual(g("promotion"), p.salary.filter((s) => s.event === "promotion").map((s) => s.date), p.id);
  }
  // Projected grants: Bonus at both 2027 cycles; the next Refresher 12 months after the Promotion grant
  // (Maya May 1, 2027; Theo Nov 1, 2027).
  assert.deepEqual(models.e_maya.projected.map((x) => `${x.grant_type}|${x.grant_date}`),
    ["bonus|2027-05-01", "refresh|2027-05-01", "bonus|2027-11-01"]);
  assert.deepEqual(models.e_theo.projected.map((x) => `${x.grant_type}|${x.grant_date}`),
    ["bonus|2027-05-01", "bonus|2027-11-01", "refresh|2027-11-01"]);
});

test("merits once a year per person (Maya Nov, Theo May), none within 6 months after a promotion", () => {
  const month = { e_maya: "11-01", e_theo: "05-01" } as Record<string, string>;
  for (const p of PERSONAS) {
    const merits = p.salary.filter((s) => s.event === "merit").map((s) => s.date);
    assert.ok(merits.every((d) => d.slice(5) === month[p.id]), p.id);
    assert.equal(new Set(merits.map((d) => d.slice(0, 4))).size, merits.length, p.id);
    assert.doesNotThrow(() => checkMeritSpacing(p), p.id);
  }
  assert.equal(PERSONAS.find((p) => p.id === "e_maya")!.salary.some((s) => s.date === "2026-11-01"), false); // no merit after the May promotion
  const base: PersonaSpec = { id: "x", name: "X", initials: "X", location: "", currency: "USD", scenario: "uplevel", hire: "2022-05-01",
    manager: null, email: "x@example.com", salary: [{ date: "2022-05-01", event: "hire", title: "E", level: "L3", amount: 100_000 },
      { date: "2024-05-01", event: "promotion", title: "E", level: "L4", amount: 120_000 },
      { date: "2024-11-01", event: "merit", title: "E", level: "L4", amount: 125_000 }] };
  assert.throws(() => buildPersona(base, "2026-06-01"), /within 6 months after/);
  const twice: PersonaSpec = { ...base, salary: [base.salary[0], { ...base.salary[2], date: "2023-05-01" }, { ...base.salary[2], date: "2023-11-01" }] };
  assert.throws(() => buildPersona(twice, "2026-06-01"), /merits .* less than 12 months apart/);
});

test("promotions: at most one per 12 months; Maya May 1, 2026, Theo Nov 1, 2026 (different cycles)", () => {
  for (const p of PERSONAS) {
    const ups = p.salary.filter((s) => s.event === "promotion").map((s) => s.date);
    for (let i = 1; i < ups.length; i++) assert.ok(ups[i] >= addMonths(ups[i - 1], 12), p.id);
  }
  const promo = (id: string) => PERSONAS.find((p) => p.id === id)!.salary.filter((s) => s.event === "promotion").map((s) => [s.date, s.level, s.title, s.amount]);
  assert.deepEqual(promo("e_maya"), [["2026-05-01", "L5", "Staff Engineer", 200_000]]);
  assert.deepEqual(promo("e_theo"), [["2026-11-01", "L6", "Engineering Manager", 230_000]]);
  // Theo's Nov 2026 promotion is on his annual cycle: rating, Bonus and the Promotion grant, which replaces the Refresher.
  assert.deepEqual(t.grants.filter((g) => g.employee_id === "e_theo" && g.grant_date === "2026-11-01").map((g) => g.grant_type).sort(),
    ["bonus", "promotion"]);
  // Maya's May 2026 promotion: Bonus and the Promotion grant that day; it replaces her Nov 2026 Refresher (Bonus only).
  const maya = (d: string) => t.grants.filter((g) => g.employee_id === "e_maya" && g.grant_date === d).map((g) => g.grant_type).sort();
  assert.deepEqual(maya("2026-05-01"), ["bonus", "promotion"]);
  assert.deepEqual(maya("2026-11-01"), ["bonus"]);
  assert.ok(t.ratings.some((r) => r.employee_id === "e_theo" && r.cycle_date === "2026-11-01"));
});

test("distribution date: first quarter-end on or after vest + 1 month", () => {
  assert.equal(distributionDate("2026-11-01"), "2026-12-31");
  assert.equal(distributionDate("2026-05-01"), "2026-06-30");
  assert.equal(distributionDate("2026-10-01"), "2026-12-31");
  assert.equal(distributionDate("2026-12-15"), "2027-03-31");
  assert.equal(distributionDate("2026-09-30"), "2026-12-31"); // Oct 30 -> Dec 31
  assert.equal(distributionDate("2026-08-31"), "2026-09-30"); // Sep 30 is exactly vest + 1 month
  assert.equal(distributionDate("2027-03-02"), "2027-06-30");
  for (const v of t.vesting) {
    assert.equal(v.distribution_date, distributionDate(v.vest_date));
    assert.ok(v.distribution_date >= addMonths(v.vest_date, 1), v.grant_id);
    assert.match(v.distribution_date, /-(03-31|06-30|09-30|12-31)$/);
  }
});

test("distribution batches group one employee's tranches by distribution date", () => {
  const tr = (grant_id: string, employee_id: string, vest_date: string, units: number): Tranche =>
    ({ grant_id, employee_id, vest_date, distribution_date: distributionDate(vest_date), units, is_sample: true });
  const b = batchDistributions([tr("g1", "a", "2026-10-01", 100), tr("g2", "a", "2026-11-01", 50), tr("g3", "a", "2026-12-15", 7), tr("g4", "b", "2026-11-01", 9)]);
  assert.deepEqual(b.map((x) => [x.employee_id, x.distribution_date, x.units, x.tranche_count]),
    [["a", "2026-12-31", 150, 2], ["a", "2027-03-31", 7, 1], ["b", "2026-12-31", 9, 1]]);
  // Stored batches add up to the tranches.
  for (const d of t.distributions) {
    const u = t.vesting.filter((v) => v.employee_id === d.employee_id && v.distribution_date === d.distribution_date);
    assert.equal(d.units, sumUnits(u.map((v) => v.units))); assert.equal(d.tranche_count, u.length);
  }
});

test(`distributed <= vested <= granted for every grant and every status; Overview and ${TOKEN_SYMBOL} fields agree`, () => {
  for (const m of Object.values(models)) {
    for (const g of m.grants) {
      assert.ok(g.distributed_units <= g.vested_units && g.vested_units <= g.units, g.grant_id);
      for (const x of g.tranches) assert.ok(!x.distributed || x.vested);
      assert.equal(g.upcoming_distribution_date, g.next_distribution?.date ?? null);
    }
    const s = m.status, sum = (f: (g: (typeof m.grants)[number]) => number) => sumUnits(m.grants.map(f));
    assert.ok(s.distributed <= s.vested && s.vested <= s.granted);
    assert.equal(s.vested, sum((g) => g.vested_units), m.employee.employee_id);
    assert.equal(s.distributed, sum((g) => g.distributed_units));
    assert.equal(s.granted, sum((g) => g.units));
    assert.equal(s.unvested, sum((g) => g.unvested_units));
    assert.equal(s.vested_undistributed, fixUnits(s.vested - s.distributed));
    assert.equal(m.worthToday.vested_units, s.vested);
    assert.equal(m.worthToday.unvested_units, s.unvested);
    const last = m.steps.filter((x) => x.date <= AS_OF).at(-1)!;
    assert.deepEqual([last.vested, last.distributed], [s.vested, s.distributed]);
    for (const x of m.steps) assert.ok(x.distributed <= x.vested && x.vested <= x.granted);
    // Steps include every distribution date.
    for (const b of s.batches) assert.ok(m.steps.some((x) => x.date === b.date));
  }
});

test("Fiat earned by calendar year is prorated by day", () => {
  const ev = [{ effective_date: "2025-01-01", annual_salary: 100_000 }, { effective_date: "2025-07-16", annual_salary: 120_000 }];
  // Jan 1-Jul 15 = 196 days at 100,000; Jul 16-Dec 31 = 169 days at 120,000
  assert.equal(fiatEarned(ev, "2025-01-01", 2025), (196 * 100_000 + 169 * 120_000) / 365);
  assert.equal(Math.round(fiatEarned(ev, "2025-01-01", 2025)), 109_260);
  // Hire partial year: Mar 2-Dec 31 = 305 days (made-up example)
  assert.equal(fiatEarned([{ effective_date: "2026-03-02", annual_salary: 95_000 }], "2026-03-02", 2026), (305 * 95_000) / 365);
  // Leap year uses 366 days; full year at one rate is the rate
  assert.equal(fiatEarned([{ effective_date: "2020-01-01", annual_salary: 100_000 }], "2020-01-01", 2024), 100_000);
  // To date + rest of year = full year
  const td = fiatEarned(ev, "2025-01-01", 2025, undefined, "2025-09-10"), rest = fiatEarned(ev, "2025-01-01", 2025, "2025-09-11");
  assert.ok(Math.abs(td + rest - fiatEarned(ev, "2025-01-01", 2025)) < 1e-6);
  for (const m of Object.values(models)) for (const y of m.years) {
    assert.equal(y.fiat_to_date + y.fiat_projected, y.fiat);
    assert.equal(fixUnits(y.token_units_to_date + y.token_units_projected), y.token_units);
    assert.equal(y.token_value_to_date + y.token_value_projected, y.token_value);
    assert.equal(y.salary, y.fiat);
    if (y.year < 2026) assert.equal(y.fiat_projected, 0);
    if (y.forecast) assert.equal(y.fiat_to_date, 0);
  }
});

// Round 14: vested token at the close on its distribution date (not the vest date); vested but not yet distributed at TTM.
test("What It's Worth Today: distributed at the distribution-date close, pending at TTM, unvested at the current price", () => {
  // Vest Jan 1 -> distributed Mar 31 of the same year.
  const p1 = history.get("2024-03-31")!, p2 = history.get("2025-03-31")!;
  const w = vestedWorth([{ vest_date: "2024-01-01", units: 30 }, { vest_date: "2025-01-01", units: 6000 }, { vest_date: "2027-01-01", units: 999 }], "2026-01-01", 10);
  assert.equal(w.vested_units, 6030);                               // the 2027 tranche is not vested yet
  assert.equal(w.vested_usd, Math.round((30 * p1 + 6000 * p2) * 100) / 100);
  assert.notEqual(w.vested_usd, Math.round((30 * history.get("2024-01-01")! + 6000 * history.get("2025-01-01")!) * 100) / 100); // not the vest-date close
  assert.equal(w.vested_avg_price_usd, Math.round(((30 * p1 + 6000 * p2) / 6030) * 10_000) / 10_000);
  assert.notEqual(w.vested_avg_price_usd, Math.round(((p1 + p2) / 2) * 10_000) / 10_000); // not a simple average
  assert.deepEqual([w.distributed_units, w.pending_units, w.pending_payouts, w.estimated], [6030, 0, [], false]);
  // Vested Dec 1 and Dec 15, 2025, distributed Mar 31, 2026: pending on Jan 1, 2026, valued at the TTM price passed in.
  const pw = vestedWorth([{ vest_date: "2025-01-01", units: 6000 }, { vest_date: "2025-12-01", units: 100 }, { vest_date: "2025-12-15", units: 50 }], "2026-01-01", 10, 12.5);
  assert.deepEqual([pw.distributed_units, pw.pending_units, pw.pending_usd, pw.ttm_price_usd], [6000, 150, 1875, 12.5]);
  assert.deepEqual(pw.pending_payouts, [{ date: "2026-03-31", units: 150 }]);
  assert.equal(pw.distributed_usd, Math.round(6000 * p2 * 100) / 100);
  assert.equal(pw.vested_usd, Math.round((pw.distributed_usd + 1875) * 100) / 100);
  assert.equal(pw.estimated, true);
  // A distribution date after the saved history uses the current quote and is flagged.
  const late = vestedWorth([{ vest_date: "2099-01-01", units: 10 }], "2099-06-01", 10);
  assert.deepEqual([late.vested_usd, late.distributed_units, late.estimated], [100, 10, true]);
  for (const m of Object.values(models)) {
    const vested = t.vesting.filter((v) => v.employee_id === m.employee.employee_id && v.vest_date <= AS_OF);
    const dist = vested.filter((v) => v.distribution_date <= AS_OF), pend = vested.filter((v) => v.distribution_date > AS_OF);
    const usd = dist.reduce((a, v) => a + v.units * history.get(v.distribution_date)!, 0) + pend.reduce((a, v) => a + v.units, 0) * m.ttm.price_usd;
    assert.ok(Math.abs(m.worthToday.vested_usd - Math.round(usd * 100) / 100) <= 0.011);
    assert.equal(m.worthToday.pending_units, m.status.vested_undistributed);
    assert.equal(m.worthToday.distributed_units, m.status.distributed);
    assert.equal(m.worthToday.ttm_price_usd, m.ttm.price_usd);
    assert.equal(m.worthToday.unvested_usd, Math.round(m.status.unvested * 10 * 100) / 100);
    assert.equal(m.worthToday.current_price_usd, 10);
    assert.ok(!("unvested_at_grant_usd" in m.worthToday));
  }
});

test("rating sets the bonus: DNME none, MME 0.5x, ME 1x, EE 1.25x, GEE 1.5x of target", () => {
  const spec: PersonaSpec = { id: "x", name: "X", initials: "X", location: "", currency: "USD", scenario: "same_level", hire: "2021-05-01",
    manager: null, email: "x@example.com", salary: [{ date: "2021-05-01", event: "hire", title: "E", level: "L4", amount: 120_000 }],
    ratings: { "2022-05-01": "DNME", "2023-05-01": "MME", "2024-05-01": "EE", "2025-05-01": "GEE" } };
  const x = buildPersona(spec, "2026-06-01");
  const bonus = (d: string) => x.grants.find((g) => g.grant_type === "bonus" && g.grant_date === d)?.units;
  // L4 Bonus target in BTC: 0.093 in the May 2021 table, 0.057 in the Nov 2024 table, 0.033 in the Nov 2025 table
  // (salary does not change it). Rating multiples floor to 0.0001 BTC.
  assert.equal(bonus("2022-05-01"), undefined);
  assert.equal(bonus("2023-05-01"), 0.0465); // 0.093 x MME 0.5
  assert.equal(bonus("2024-05-01"), 0.1162); // 0.093 x EE 1.25 = 0.11625, floored
  assert.equal(bonus("2025-05-01"), 0.0855); // 0.057 x GEE 1.5
  assert.equal(bonus("2025-11-01"), 0.033);  // unlisted cycle = ME
  assert.equal(bonus("2026-05-01"), 0.033);
  assert.equal(x.grants.find((g) => g.grant_type === "bonus" && g.grant_date === "2023-05-01")?.rating, "MME");
  // Refresher: annual on May 1 (first cycle 12+ months after the May 2021 hire), never smaller than the year before.
  assert.deepEqual(x.grants.filter((g) => g.grant_type === "refresh").map((g) => g.grant_date), ["2022-05-01", "2023-05-01", "2024-05-01", "2025-05-01", "2026-05-01"]);
  assert.ok(x.grants.find((g) => g.grant_type === "refresh" && g.grant_date === "2026-05-01")!.units >= x.grants.find((g) => g.grant_type === "refresh" && g.grant_date === "2025-05-01")!.units);
  assert.deepEqual(RATING_CODES.map((c) => [RATINGS[c].score, RATINGS[c].multiplier]), [[1, 0], [2, 0.5], [3, 1], [4, 1.25], [5, 1.5]]);
  // Sample: Theo's May 2022 DNME (the downlevel cycle) means no bonus; Nov 2022 and May 2023 MME = half of the L5
  // target (0.156, May 2021 table); Nov 2026 EE = 1.25x the L6 target (0.075, Nov 2025 table) = 0.09375, floored.
  const theoBonus = (d: string) => t.grants.find((g) => g.employee_id === "e_theo" && g.grant_type === "bonus" && g.grant_date === d)?.units;
  assert.equal(theoBonus("2022-05-01"), undefined);
  assert.equal(theoBonus("2022-11-01"), 0.078);
  assert.equal(theoBonus("2023-05-01"), 0.078);
  assert.equal(theoBonus("2026-11-01"), 0.0937);
});

test("model check: no persona gets two promotions within 12 months", () => {
  for (const p of PERSONAS) assert.doesNotThrow(() => checkPromotionSpacing(p), p.id);
  const base: PersonaSpec = { id: "x", name: "X", initials: "X", location: "", currency: "USD", scenario: "uplevel", hire: "2022-05-01",
    manager: null, email: "x@example.com", salary: [{ date: "2022-05-01", event: "hire", title: "E", level: "L3", amount: 100_000 },
      { date: "2024-05-01", event: "promotion", title: "E", level: "L4", amount: 120_000 },
      { date: "2024-11-01", event: "promotion", title: "E", level: "L5", amount: 140_000 }] };
  assert.throws(() => buildPersona(base, "2026-06-01"), /less than 12 months apart/);
  const spaced = { ...base, salary: base.salary.map((s, i) => (i === 2 ? { ...s, date: "2025-05-01" } : s)) };
  assert.doesNotThrow(() => buildPersona(spaced, "2026-06-01")); // exactly 12 months apart is allowed
});

test("rating card: latest review per persona", () => {
  const want: Record<string, [string, string, string, string, number]> = {
    e_maya: ["2026-11-01", "Nov 2026 Review", "ME", "Meets Expectations", 3],
    e_theo: ["2026-11-01", "Nov 2026 Review", "EE", "Exceeds Expectations", 4],
  };
  for (const [id, w] of Object.entries(want)) {
    const r = models[id].rating!;
    assert.deepEqual([r.cycle_date, r.period_label, r.code, r.label, r.score], w, id);
  }
  assert.deepEqual(models.e_theo.ratingHistory.map((r) => r.code), ["DNME", "MME", "MME", "ME", "ME", "ME", "EE", "EE", "EE", "EE"]);
  assert.deepEqual(models.e_maya.ratingHistory.filter((r) => r.code === "EE").map((r) => r.cycle_date), ["2025-11-01", "2026-05-01"]);
  assert.deepEqual(new Set(t.ratings.map((r) => r.rating)), new Set(["DNME", "MME", "ME", "EE"]));
  assert.equal(t.ratings.some((r) => r.employee_id === "e_maya" && r.cycle_date === "2022-11-01"), false); // not yet eligible
});

test("status pill: latest cycle's promotion/downlevel, else the latest rating", () => {
  const want: Record<string, [string, string, string]> = {
    e_maya: ["rating", "Meets Expectations", "2026-11-01"], e_theo: ["promotion", "Promotion", "2026-11-01"],
  };
  for (const [id, [kind, label, cycle]] of Object.entries(want)) assert.deepEqual(models[id].statusPill, { kind, label, cycle }, id);
  // Before the Nov 1 cycle, the latest cycle is May 1, 2026: Maya's promotion; Theo's May 2026 rating (EE).
  const early = buildAll(PERSONAS, "2026-10-15");
  assert.deepEqual(deriveEmployee(early, "e_maya", PRICE, "2026-10-15").statusPill, { kind: "promotion", label: "Promotion", cycle: "2026-05-01" });
  assert.deepEqual(deriveEmployee(early, "e_theo", PRICE, "2026-10-15").statusPill, { kind: "rating", label: "Exceeds Expectations", cycle: "2026-05-01" });
});

test("fiat steps list each salary change with from, to and percent", () => {
  assert.deepEqual(models.e_maya.fiatSteps.map((s) => [s.date, s.kind, s.from, s.to]), [
    ["2022-10-01", "hire", null, 156_000], ["2023-11-01", "merit", 156_000, 164_000], ["2024-11-01", "merit", 164_000, 172_000],
    ["2025-11-01", "merit", 172_000, 180_000], ["2026-05-01", "promotion", 180_000, 200_000]]);
  assert.equal(models.e_maya.fiatSteps[4].pct, (200_000 - 180_000) / 180_000);
  assert.deepEqual(models.e_theo.fiatSteps.map((s) => [s.date, s.kind, s.level, s.title, s.to]), [
    ["2021-06-01", "hire", "L6", "Engineering Manager", 205_000], ["2022-05-01", "downlevel", "L5", "Engineering Team Lead", 171_000],
    ["2023-05-01", "merit", "L5", "Engineering Team Lead", 177_000], ["2024-05-01", "merit", "L5", "Engineering Team Lead", 183_000],
    ["2025-05-01", "merit", "L5", "Engineering Team Lead", 190_000], ["2026-05-01", "merit", "L5", "Engineering Team Lead", 196_000],
    ["2026-11-01", "promotion", "L6", "Engineering Manager", 230_000]]);
  assert.ok(models.e_theo.fiatSteps[1].pct! < 0); // downlevel cut pay to L5 pay
});

test("by_type has only the four grant types; unknown types are dropped", () => {
  const extra: RawTables = { ...t,
    grants: [...t.grants, { grant_id: "zz", employee_id: "e_maya", grant_type: "rsu" as never, grant_date: "2025-05-01", cycle: null,
    level: "L4", rating: null, guideline_date: "2024-05-01", value_usd: 1, grant_price_usd: 1, units: 500, is_sample: true }],
    vesting: [...t.vesting, { grant_id: "zz", employee_id: "e_maya", vest_date: "2025-11-01", distribution_date: "2025-12-31", units: 500, is_sample: true }] };
  const m = deriveEmployee(extra, "e_maya", PRICE, AS_OF);
  const y = m.years.find((r) => r.year === 2025)!;
  assert.deepEqual(Object.keys(y.by_type).sort(), ["bonus", "new_hire", "promotion", "refresh"]);
  assert.equal(y.token_units, models.e_maya.years.find((r) => r.year === 2025)!.token_units);
});

test("prices: bundled real BTC-USD daily closes (Coinbase), one per calendar day", () => {
  assert.equal(priceOn("2026-11-12"), history.get("2026-11-12"));
  assert.equal(priceOn("2099-01-01"), null);
  assert.deepEqual([PRICE_HISTORY.first, PRICE_HISTORY.last, PRICE_HISTORY.source], ["2019-06-27", "2026-11-16",
    "Bitcoin (BTC-USD) daily close, Coinbase Exchange public candles, UTC day; fetched 2026-12-09"]);
  assert.equal(history.size, 2700); // every day from the first to the last date, no gaps
  assert.deepEqual([history.get("2019-06-27"), history.get("2026-11-16")], [11159.29, 64816.79]); // first and last close
  for (const p of history.values()) assert.ok(p > 3_000 && p < 200_000, `plausible BTC range: ${p}`);
  for (const g of t.grants) assert.equal(g.grant_price_usd, history.get(g.grant_date), g.grant_id);
});
