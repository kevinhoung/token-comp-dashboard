// Grant guideline table: grants are a fixed number of tokens by level, type and rating; recalibrated by the 50% rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "./_src.ts";
import { PERSONAS } from "../lib/model/personas.ts";
import { buildAll, buildPersona } from "../lib/model/rules.ts";
import { convert, deriveEmployee } from "../lib/model/derive.ts";
import { addDays, addMonths } from "../lib/model/dates.ts";
import { LEVELS, TOKEN_GUIDELINE_INITIAL, PROMOTION_UPLIFT, RATINGS, cycleDates, fixUnits, floorUnits, refresherTaper, refresherUnits, smoothingAmount, tokenGuidelineTable } from "../lib/model/config.ts";
import { calibrationChecks, calibrations, tokenGuidelines, tableOn } from "../lib/model/guidelines.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";
import type { RawTables } from "../lib/model/types.ts";

const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);
const history = JSON.parse(readFileSync(new URL("../data/token_price_history.json", import.meta.url), "utf8")).rows as [string, number][];
const mean = (from: string, to: string) => {
  const w = history.filter(([d]) => d >= from && d < to);
  return Math.round((w.reduce((a, [, p]) => a + p, 0) / w.length) * 10_000) / 10_000;
};

test(`initial ${TOKEN_SYMBOL} guideline table: May 1, 2021 at the Nov 2020 to Apr 2021 average close, round numbers`, () => {
  assert.equal(mean("2020-11-01", "2021-05-01"), 38507.8227);
  assert.deepEqual(tokenGuidelineTable(38507.8227), TOKEN_GUIDELINE_INITIAL);
  assert.deepEqual(tableOn(t.guidelines!, "2021-06-01"), { effective_date: "2021-05-01", table: TOKEN_GUIDELINE_INITIAL });
  // Round numbers (in 0.0001 BTC steps) for Hire and Refresher: multiples of 0.005, and of 0.01 from 0.1 up; Promotion is
  // exactly 2x the (round) Refresher row, so a multiple of 0.01. Every amount is stored at 4 decimals (no float dust).
  const steps = (u: number) => { const s = Math.round(u * 1e4); assert.equal(s / 1e4, u, `${u} has more than 4 decimals`); return s; };
  for (const g of t.guidelines!) {
    const s = steps(g.units);
    if (g.grant_type === "bonus") continue;
    if (g.grant_type === "promotion") { assert.equal(s % 100, 0, `${g.effective_date} ${g.level} promotion`); continue; }
    assert.equal(s % 50, 0, `${g.effective_date} ${g.level} ${g.grant_type}`);
    if (g.units >= 0.1) assert.equal(s % 100, 0);
  }
  // Relative sizes: annual Refresher about 20% of Hire and rising with level; Promotion = 2x the level's Refresher,
  // always above it (L1: none).
  for (const c of calibrations(t.guidelines!)) {
    const tb = tableOn(t.guidelines!, c.effective_date).table;
    LEVELS.forEach((L, i) => {
      for (const rating of Object.values(RATINGS)) assert.ok(floorUnits(tb[L].bonus * rating.multiplier) < tb[L].refresh);
      assert.ok(Math.abs(tb[L].refresh - tb[L].new_hire * 0.2) <= 0.01, `${c.effective_date} ${L} refresher`);
      if (i) assert.ok(tb[L].refresh > tb[LEVELS[i - 1]].refresh, `${c.effective_date} ${L} refresher > level below`);
      assert.equal(tb[L].promotion, i ? fixUnits(tb[L].refresh * PROMOTION_UPLIFT) : 0, `${c.effective_date} ${L} promotion`);
      if (i) assert.ok(tb[L].promotion > tb[L].refresh, `${c.effective_date} ${L} promotion > refresher`);
    });
  }
});

test("recalibration happens exactly when the 6-month average moves more than 50% from the last calibration", () => {
  // Independent recomputation over the sample closes.
  const want: string[] = [];
  let last: number | null = null;
  for (const c of cycleDates("2021-05-01", AS_OF)) {
    const ref = mean(addMonths(c, -6), c);
    if (last === null || Math.abs(ref / last - 1) > 0.5) { want.push(c); last = ref; }
  }
  assert.deepEqual(want, ["2021-05-01", "2024-11-01", "2025-11-01"]);
  assert.deepEqual(calibrations(t.guidelines!), [
    { effective_date: "2021-05-01", reference_price_usd: 38507.8227 },
    { effective_date: "2024-11-01", reference_price_usd: 63303.4429 },  // +64.4% vs $38,507.82
    { effective_date: "2025-11-01", reference_price_usd: 111174.9169 }, // +75.6% vs $63,303.44
  ]);
  assert.deepEqual(calibrationChecks(AS_OF).filter((c) => c.recalibrated).map((c) => c.cycle), want);
  for (const c of calibrationChecks(AS_OF).slice(1)) assert.equal(c.recalibrated, Math.abs(c.change!) > 0.5, c.cycle);
  // Made-up test prices: $10, then a step on Nov 1, 2021. Exactly 50% does not fire; just over 50% (up or down) does.
  const rows = (step: number): [string, number][] => {
    const out: [string, number][] = [];
    for (let d = "2020-10-01"; d <= "2023-01-01"; d = addDays(d, 1)) out.push([d, d < "2021-11-01" ? 10 : step]);
    return out;
  };
  const fired = (step: number) => calibrationChecks("2022-12-31", rows(step)).filter((c) => c.recalibrated).map((c) => c.cycle);
  assert.deepEqual(fired(15), ["2021-05-01"]);
  assert.deepEqual(fired(5), ["2021-05-01"]);
  // First cycle whose whole window is after the step; Nov 2022 does not fire again (compared with the new reference).
  assert.deepEqual(fired(15.01), ["2021-05-01", "2022-05-01"]);
  assert.deepEqual(fired(4.99), ["2021-05-01", "2022-05-01"]);
  assert.equal(tokenGuidelines("2022-12-31", rows(15.01)).filter((g) => g.effective_date === "2022-05-01").length, LEVELS.length * 4);
});

test("every stored grant's units equal the table in force on its grant date (level, type, rating)", () => {
  const rating = new Map(t.ratings.map((r) => [`${r.employee_id}|${r.cycle_date}`, r.rating]));
  for (const g of t.grants) {
    const eff = calibrations(t.guidelines!).filter((c) => c.effective_date <= g.grant_date).at(-1)!.effective_date;
    assert.equal(g.guideline_date, eff, g.grant_id);
    const row = t.guidelines!.find((r) => r.effective_date === eff && r.level === g.level && r.grant_type === g.grant_type)!;
    // Level: the level on the grant date (for a promotion, the new level).
    const sal = t.salary.filter((s) => s.employee_id === g.employee_id && s.effective_date <= g.grant_date).at(-1)!;
    assert.equal(g.level, sal.level, g.grant_id);
    if (g.grant_type === "bonus") {
      assert.equal(g.rating, rating.get(`${g.employee_id}|${g.grant_date}`), g.grant_id);
      assert.equal(g.units, floorUnits(row.units * RATINGS[g.rating!].multiplier), g.grant_id);
    } else {
      assert.equal(g.rating, null, g.grant_id);
      const hire = t.grants.find(x => x.employee_id === g.employee_id && x.grant_type === "new_hire")!;
      if (g.grant_type === "refresh" || g.grant_type === "promotion") {
        // Annual grants (Refresher, or the Promotion grant that replaces it), replayed in order.
        const history = t.salary.filter(s => s.employee_id === g.employee_id);
        const annual = (x: { grant_type: string }) => x.grant_type === "refresh" || x.grant_type === "promotion";
        let base = 0, previous = 0, date = "";
        for (const refresh of t.grants.filter(x => x.employee_id === g.employee_id && annual(x) && x.grant_date <= g.grant_date)) {
          for (const [i, event] of history.entries()) {
            if (!i || event.effective_date <= date || event.effective_date > refresh.grant_date || event.level === history[i - 1].level) continue;
            const next = tableOn(t.guidelines!, event.effective_date).table[event.level].refresh;
            if (LEVELS.indexOf(event.level as typeof LEVELS[number]) < LEVELS.indexOf(history[i - 1].level as typeof LEVELS[number])) { base = next; previous = 0; }
            else base = Math.max(base, next);
          }
          base = Math.max(base, tableOn(t.guidelines!, refresh.grant_date).table[refresh.level!].refresh);
          const refresher = refresherUnits(base, refresherTaper(hire.units, hire.grant_date, refresh.grant_date), previous, smoothingAmount(hire.grant_date, refresh.grant_date, t.vesting.filter(v => v.employee_id === g.employee_id && t.grants.some(g => g.grant_id === v.grant_id && (g.grant_date < refresh.grant_date || (g.grant_date === refresh.grant_date && !annual(g)))))));
          // A Promotion grant = the Refresher it replaces (computed at the new level) x 2, rounded up to 0.001 BTC.
          if (refresh.grant_type === "promotion") {
            assert.equal(refresh.units, Math.ceil(Math.round(refresher * 2 * 1e4) / 10) * 10 / 1e4, refresh.grant_id);
            assert.ok(refresh.units > refresher && refresh.units >= tableOn(t.guidelines!, refresh.grant_date).table[refresh.level!].promotion, refresh.grant_id);
          } else assert.equal(refresh.units, refresher, refresh.grant_id);
          // The next Refresher's floor is the Refresher (for a Promotion grant, the pre-uplift one), not the grant itself.
          previous = refresher; date = refresh.grant_date;
        }
      } else assert.equal(g.units, row.units, g.grant_id);
    }
    assert.ok(g.units > 0, g.grant_id);
    assert.equal(g.value_usd, Math.round(g.units * g.grant_price_usd * 100) / 100, g.grant_id);
  }
  // Downlevel: Theo's grants after May 2022 use L5 units until the Nov 2026 promotion back to L6.
  for (const g of t.grants.filter((x) => x.employee_id === "e_theo" && x.grant_type !== "new_hire"))
    assert.equal(g.level, g.grant_date >= "2026-11-01" ? "L6" : "L5", g.grant_id);
  // Hire grants use the table in force on the hire date.
  assert.deepEqual(t.grants.filter((g) => g.grant_type === "new_hire").map((g) => [g.employee_id, g.grant_date, g.guideline_date, g.units]), [
    ["e_maya", "2022-10-01", "2021-05-01", 3.12], ["e_theo", "2021-06-01", "2021-05-01", 7.27]]);
});

test("existing grants never change after a recalibration, and no grant is ever reduced or removed", () => {
  // Build the data as known at the end of every month from Jun 2021 to today; each build keeps every earlier grant as is.
  const dates: string[] = [];
  for (let d = "2021-06-30"; d <= AS_OF; d = addDays(addMonths(addDays(d, 1), 1), -1)) dates.push(d);
  dates.push(AS_OF);
  let prev = buildAll(PERSONAS, dates[0], PRICE.price_usd);
  for (const d of dates.slice(1)) {
    const cur = buildAll(PERSONAS, d, PRICE.price_usd);
    const byId = new Map(cur.grants.map((g) => [g.grant_id, g]));
    for (const g of prev.grants) {
      assert.deepEqual(byId.get(g.grant_id), g, `${g.grant_id} changed by ${d}`);
    }
    for (const v of prev.vesting) assert.ok(cur.vesting.some((x) => x.grant_id === v.grant_id && x.vest_date === v.vest_date && x.units === v.units), `${v.grant_id} ${v.vest_date} by ${d}`);
    // Old calibrations are kept as they were.
    assert.deepEqual(cur.guidelines!.slice(0, prev.guidelines!.length), prev.guidelines);
    prev = cur;
  }
  // Around each recalibration: grants before the effective date are identical to the day-before build.
  for (const eff of ["2024-11-01", "2025-11-01"]) {
    const before = buildAll(PERSONAS, addDays(eff, -1), PRICE.price_usd);
    const after = t.grants.filter((g) => g.grant_date < eff);
    assert.deepEqual(after, before.grants, eff);
  }
  // A recalibrated table applies from its date on: changing the Nov 2024 table changes only grants from Nov 1, 2024.
  const theo = PERSONAS.find((p) => p.id === "e_theo")!;
  const gl = tokenGuidelines(AS_OF);
  const smaller = gl.map((r) => (r.effective_date === "2024-11-01" ? { ...r, units: Math.max(0.005, fixUnits(r.units - 0.005)) } : r));
  const a = buildPersona(theo, AS_OF, PRICE.price_usd, gl), b = buildPersona(theo, AS_OF, PRICE.price_usd, smaller);
  assert.deepEqual(b.grants.filter((g) => g.grant_date < "2024-11-01"), a.grants.filter((g) => g.grant_date < "2024-11-01"));
  // Grants set straight from the table (Bonus) shrink with it; Refreshers may move either way, because smoothing tops a
  // Refresher up when a smaller Bonus vests in the same year (e.g. Theo Nov 2024: 3.693 -> 3.698 BTC).
  const later = (x: RawTables) => x.grants.filter((g) => g.grant_date >= "2024-11-01");
  assert.ok(later(b).every((g, i) => g.grant_type !== "bonus" || g.units <= later(a)[i].units));
  assert.ok(later(b).some((g, i) => g.units !== later(a)[i].units), "the smaller table changes later grants");
});

test("current Total Comp in USD: Theo > Maya", () => {
  const usd = (id: string) => {
    const m = deriveEmployee(t, id, PRICE, AS_OF);
    return convert(m.years.find((y) => y.current)!.total, m.employee.pay_currency, "USD");
  };
  const [theo, maya] = ["e_theo", "e_maya"].map(usd);
  assert.ok(theo > maya, `${theo} > ${maya}`);
});

test("a promotion never lowers the annual grant (Refresher or the Promotion grant that replaces it)", () => {
  for (const promotion of t.salary.filter(s => s.event === "promotion")) {
    const refreshers = t.grants.filter(g => g.employee_id === promotion.employee_id && (g.grant_type === "refresh" || g.grant_type === "promotion"));
    const before = refreshers.filter(g => g.grant_date < promotion.effective_date).at(-1);
    const after = refreshers.find(g => g.grant_date >= promotion.effective_date);
    if (before && after) assert.ok(after.units >= before.units, promotion.employee_id);
  }
});
