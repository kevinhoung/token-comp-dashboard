// Round 14: Promotion grant = 2x the Refresher it replaces; the next Refresher is NOT floored at the
// Promotion grant (it is the normal Refresher at the new level); What It's Worth Today values vested token at the close on
// its distribution date, with vested-but-not-distributed token at the Average token Price (TTM); new YearRow fields.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PERSONAS, type PersonaSpec } from "../lib/model/personas.ts";
import { buildAll, buildPersona } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { PROMOTION_UPLIFT, fixUnits, promotionUnits, refresherTaper, refresherUnits, replacedRefresher, smoothingAmount, sumUnits } from "../lib/model/config.ts";
import { tableOn } from "../lib/model/guidelines.ts";
import { priceOn } from "../lib/model/prices.ts";
import type { RawTables } from "../lib/model/types.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";

const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);
const models = Object.fromEntries(PERSONAS.map((p) => [p.id, deriveEmployee(t, p.id, PRICE, AS_OF)]));

// Hired Jun 2022 at L3, promoted to L4 on Nov 1, 2022 (before the first annual cycle).
const early: PersonaSpec = { id: "x", name: "X", initials: "X", location: "", currency: "USD", scenario: "uplevel",
  hire: "2022-06-01", manager: null, email: "x@example.com",
  salary: [{ date: "2022-06-01", event: "hire", title: "E", level: "L3", amount: 100_000 },
    { date: "2022-11-01", event: "promotion", title: "E", level: "L4", amount: 120_000 }] };
const x = buildPersona(early, AS_OF, PRICE.price_usd);
const annual = (tb: RawTables, id: string) => tb.grants.filter((g) => g.employee_id === id && (g.grant_type === "refresh" || g.grant_type === "promotion"));

test(`Promotion grant = 2x the Refresher it replaces, rounded up to 0.001 ${TOKEN_SYMBOL}; table Promotion row = 2x Refresher row`, () => {
  assert.equal(PROMOTION_UPLIFT, 2);
  assert.equal(promotionUnits(2.375), 4.75);
  assert.equal(promotionUnits(0.74155), 1.484); // rounding kept: ceil to 0.001 BTC (old rule: ceil to 10 units)
  assert.equal(promotionUnits(0.1 + 0.2), 0.6); // no float dust (0.30000000000000004 x 2)
  assert.equal(replacedRefresher(4.75), 2.375);
  assert.equal(replacedRefresher(9.79), 4.895);
  const promo = (id: string) => t.grants.find((g) => g.employee_id === id && g.grant_type === "promotion")!;
  assert.equal(promo("e_maya").units, 4.75); // replaced L5 Refresher 2.375
  assert.equal(promo("e_theo").units, 9.79); // replaced L6 Refresher 4.895
  const tb = tableOn(t.guidelines!, AS_OF).table;
  assert.equal(tb.L5.promotion, fixUnits(2 * tb.L5.refresh));
  assert.equal(tb.L6.promotion, fixUnits(2 * tb.L6.refresh));
  assert.equal(tb.L1.promotion, 0);
});

test("next Refresher after a promotion is not floored at the Promotion grant; it is the new-level computation", () => {
  const a = annual(x, "x");
  assert.deepEqual(a.slice(0, 2).map((g) => [g.grant_type, g.grant_date, g.level, g.units]),
    [["promotion", "2022-11-01", "L4", 1.656], ["refresh", "2023-11-01", "L4", 1.52]]);
  const [pr, next] = a;
  assert.ok(next.units < pr.units, "Refresher below the Promotion grant (no floor at the grant)");
  // Independent recomputation of the Nov 2023 Refresher: L4 base (max of the L4 rows since the promotion), hire taper
  // fill, previous Refresher = the pre-uplift 0.828, smoothing over the vesting known before it.
  const hire = x.grants.find((g) => g.grant_type === "new_hire")!;
  const base = Math.max(tableOn(x.guidelines ?? t.guidelines!, "2022-11-01").table.L4.refresh, tableOn(x.guidelines ?? t.guidelines!, "2023-11-01").table.L4.refresh);
  const before = x.vesting.filter((v) => x.grants.some((g) => g.grant_id === v.grant_id && (g.grant_date < next.grant_date || (g.grant_date === next.grant_date && g.grant_type === "bonus"))));
  const fill = refresherTaper(hire.units, hire.grant_date, next.grant_date), smooth = smoothingAmount(hire.grant_date, next.grant_date, before);
  assert.equal(replacedRefresher(pr.units), 0.828);
  assert.equal(next.units, refresherUnits(base, fill, 0.828, smooth));
  // With the old floor (the Promotion grant itself) it would have been 1.656.
  assert.equal(refresherUnits(base, fill, pr.units, smooth), 1.656);
  // Personas: projected Refreshers after the promotion (driven by smoothing at the new level, not by the grant).
  const proj = (id: string) => models[id].projected.find((p) => p.grant_type === "refresh")!;
  assert.deepEqual([proj("e_maya").grant_date, proj("e_maya").units], ["2027-05-01", 5.004]);
  assert.deepEqual([proj("e_theo").grant_date, proj("e_theo").units], ["2027-11-01", 10.183]);
  // Maya's projected Refresher = the new-level computation with the pre-uplift 2.375 as the floor.
  const m = models.e_maya, mh = t.grants.find((g) => g.employee_id === "e_maya" && g.grant_type === "new_hire")!;
  const sched = [...t.vesting.filter((v) => v.employee_id === "e_maya"),
    ...m.projected.filter((p) => p.grant_date < proj("e_maya").grant_date || (p.grant_date === proj("e_maya").grant_date && p.grant_type === "bonus"))];
  const mb = tableOn(t.guidelines!, AS_OF).table.L5.refresh;
  assert.equal(proj("e_maya").units, refresherUnits(mb, refresherTaper(mh.units, mh.grant_date, "2027-05-01"), 2.375, smoothingAmount(mh.grant_date, "2027-05-01", sched)));
});

test("What It's Worth Today: distributed at the distribution-date close, vested-not-distributed at TTM", () => {
  for (const id of ["e_maya", "e_theo"]) {
    const m = models[id], w = m.worthToday;
    const vested = t.vesting.filter((v) => v.employee_id === id && v.vest_date <= AS_OF);
    const dist = vested.filter((v) => v.distribution_date <= AS_OF), pend = vested.filter((v) => v.distribution_date > AS_OF);
    const dusd = Math.round(dist.reduce((a, v) => a + v.units * priceOn(v.distribution_date)!, 0) * 100) / 100;
    const pu = sumUnits(pend.map((v) => v.units));
    assert.equal(w.distributed_units, sumUnits(dist.map((v) => v.units)), id);
    assert.ok(Math.abs(w.distributed_usd - dusd) <= 0.011, id);
    assert.equal(w.pending_units, pu, id);
    assert.equal(w.ttm_price_usd, m.ttm.price_usd, id);
    assert.equal(w.pending_usd, Math.round(pu * m.ttm.price_usd * 100) / 100, id);
    assert.equal(w.vested_units, fixUnits(w.distributed_units + w.pending_units), id);
    assert.ok(Math.abs(w.vested_usd - (w.distributed_usd + w.pending_usd)) <= 0.011, id);
    assert.equal(w.vested_avg_price_usd, Math.round((w.vested_usd / w.vested_units) * 10_000) / 10_000, id);
    assert.equal(w.estimated, pu > 0, id);
    for (let i = 1; i < w.pending_payouts.length; i++) assert.ok(w.pending_payouts[i - 1].date < w.pending_payouts[i].date);
  }
  assert.deepEqual(models.e_maya.worthToday.pending_payouts, [{ date: "2026-12-31", units: 2.2645 }]);
  assert.deepEqual(models.e_theo.worthToday.pending_payouts, [{ date: "2026-12-31", units: 4.7755 }]);
});

test("YearRow: vested-pending units and payouts, and the estimate flag (Maya and Theo)", () => {
  const row = (id: string, y: number) => models[id].years.find((r) => r.year === y)!;
  // Maya 2026: 0.0412 distributed Jun 30; 2.2645 vested (Oct 1 hire tranche 0.312, Nov 1 Refresher 1.885 and Bonus 0.0675)
  // paying out Dec 31.
  const m26 = row("e_maya", 2026);
  assert.deepEqual([m26.token_units, m26.token_units_actual, m26.token_units_vested_pending, m26.token_units_projected], [2.3057, 0.0412, 2.2645, 0]);
  assert.deepEqual(m26.token_pending_payouts, [{ date: "2026-12-31", units: 2.2645 }]);
  assert.equal(m26.estimate, true);
  const t26 = row("e_theo", 2026);
  assert.deepEqual([t26.token_units, t26.token_units_actual, t26.token_units_vested_pending, t26.token_units_projected], [4.843, 0.0675, 4.7755, 0]);
  assert.deepEqual(t26.token_pending_payouts, [{ date: "2026-12-31", units: 4.7755 }]);
  assert.equal(t26.estimate, true);
  for (const id of ["e_maya", "e_theo"]) {
    const f = row(id, 2027);
    assert.deepEqual([f.forecast, f.estimate, f.token_units_vested_pending, f.token_pending_payouts], [true, true, 0, []]);
    const past = row(id, 2025);
    assert.deepEqual([past.estimate, past.token_units_vested_pending, past.token_pending_payouts], [false, 0, []]);
    for (const r of models[id].years) {
      assert.equal(r.estimate, r.forecast || r.token_units_estimate > 0 || r.fiat_projected > 0, `${id} ${r.year}`);
      assert.equal(sumUnits(r.token_pending_payouts.map((p) => p.units)), r.token_units_vested_pending);
      // pending + still to vest + distributed = all units in the year
      assert.equal(sumUnits([r.token_units_actual, r.token_units_vested_pending, r.token_units_projected]), r.token_units, `${id} ${r.year}`);
    }
  }
});

test("r14 copy: 2x promotion, pays-out rows, distribution-date worth, accuracy fixes", async () => {
  const { readFileSync } = await import("./_src.ts");
  const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const ov = rd("app/e/[id]/page.tsx"), tokenPage = rd("app/e/[id]/token/page.tsx"), ex = rd("lib/explain.ts");
  assert.ok(ov.includes("Vested · pays out") && ov.includes("Still to vest in") && ov.includes("Payouts land on the first quarter-end at least 1 month after vesting."));
  assert.ok(tokenPage.includes("Valued when you receive it, on the Distribution Date.") && tokenPage.includes("(estimate)"));
  assert.ok(ex.includes("PROMOTION_UPLIFT") && !/1\.5\s*[x×] the Refresher/.test(ex + rd("components/AskList.tsx") + rd("components/VestingCard.tsx") + rd("README.md")));
  assert.ok(ex.includes("After a promotion, Refreshers follow the new level's guideline.") && !ex.includes("new hires and promotions") && !ex.includes("actually received"));
  assert.ok(rd("components/VestingCard.tsx").includes("No merit raise or promotion assumed.") && !rd("components/VestingCard.tsx").includes("Later years"));
});
