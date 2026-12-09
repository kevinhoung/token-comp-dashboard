// Round 12: the Promotion grant is issued on the promotion date, replaces the next Refresher (the annual cycle restarts
// 12 months after the promotion) and is always bigger than a Refresher at the new level (2x the one it replaces; was 1.5x).
import { test } from "node:test";
import assert from "node:assert/strict";
import { PERSONAS, type PersonaSpec } from "../lib/model/personas.ts";
import { buildAll, buildPersona } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { addMonths } from "../lib/model/dates.ts";
import { LEVELS, PROMOTION_UPLIFT, promotionUnits, replacedRefresher, sumUnits } from "../lib/model/config.ts";
import { calibrations, tableOn } from "../lib/model/guidelines.ts";
import type { RawTables } from "../lib/model/types.ts";

const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);
const models = Object.fromEntries(PERSONAS.map((p) => [p.id, deriveEmployee(t, p.id, PRICE, AS_OF)]));
type G = { grant_type: string; grant_date: string; units: number };
const isAnnual = (g: G) => g.grant_type === "refresh" || g.grant_type === "promotion";

const spec = (over: Partial<PersonaSpec>): PersonaSpec => ({ id: "x", name: "X", initials: "X", location: "", currency: "USD",
  scenario: "uplevel", hire: "2022-05-01", manager: null, email: "x@example.com",
  salary: [{ date: "2022-05-01", event: "hire", title: "E", level: "L3", amount: 100_000 }], ...over });
const synth = [
  spec({ salary: [...spec({}).salary, { date: "2024-05-01", event: "promotion", title: "E", level: "L4", amount: 120_000 }] }),
  spec({ salary: [...spec({}).salary, { date: "2024-11-01", event: "promotion", title: "E", level: "L4", amount: 120_000 },
    { date: "2025-11-01", event: "promotion", title: "E", level: "L5", amount: 140_000 }] }),
  spec({ hire: "2022-06-01", salary: [{ date: "2022-06-01", event: "hire", title: "E", level: "L3", amount: 100_000 },
    { date: "2022-11-01", event: "promotion", title: "E", level: "L4", amount: 120_000 }] }),
].map((p) => ({ p, t: buildPersona(p, AS_OF, PRICE.price_usd) }));
const people: { p: PersonaSpec; t: RawTables; projected: G[] }[] = [
  ...PERSONAS.map((p) => ({ p, t, projected: models[p.id].projected as G[] })),
  ...synth.map((s) => ({ ...s, projected: deriveEmployee(s.t, "x", PRICE, AS_OF).projected as G[] })),
];
const grantsOf = (x: (typeof people)[number]) => [...x.t.grants.filter((g) => g.employee_id === x.p.id), ...x.projected]
  .sort((a, b) => a.grant_date.localeCompare(b.grant_date));

test("Promotion grant date == promotion date, for every promotion", () => {
  for (const x of people) {
    const ups = x.p.salary.filter((s) => s.event === "promotion").map((s) => s.date);
    assert.deepEqual(x.t.grants.filter((g) => g.employee_id === x.p.id && g.grant_type === "promotion").map((g) => g.grant_date), ups, x.p.id);
  }
  // A promotion must take effect on a review cycle date (the grant is issued that day).
  assert.throws(() => buildPersona(spec({ salary: [...spec({}).salary, { date: "2024-07-01", event: "promotion", title: "E", level: "L4", amount: 120_000 }] }), AS_OF),
    /not on a review cycle date/);
});

test("the Promotion grant replaces the next Refresher in the 12 months after it; the next Refresher is 12 months after the promotion", () => {
  for (const x of people) {
    const all = grantsOf(x).filter(isAnnual);
    for (const pr of all.filter((g) => g.grant_type === "promotion")) {
      const end = addMonths(pr.grant_date, 12);
      assert.equal(all.filter((g) => g.grant_type === "refresh" && g.grant_date >= pr.grant_date && g.grant_date < end).length, 0, `${x.p.id} ${pr.grant_date}`);
      assert.equal(all.filter((g) => g.grant_date === pr.grant_date).length, 1, `${x.p.id} ${pr.grant_date} one annual grant`);
      const next = all.find((g) => g.grant_date > pr.grant_date);
      if (next) assert.equal(next.grant_date, end, `${x.p.id} next after ${pr.grant_date}`);
      else assert.ok(end > `${Number(AS_OF.slice(0, 4)) + 1}-12-31`, `${x.p.id} next Refresher beyond the forecast`);
    }
  }
  // Promoted again exactly 12 months after a promotion: the second Promotion grant replaces that Refresher too.
  assert.deepEqual(grantsOf(people.find((x) => x.p === synth[1].p)!).filter(isAnnual).map((g) => `${g.grant_type}|${g.grant_date}`).slice(0, 4),
    ["refresh|2023-05-01", "refresh|2024-05-01", "promotion|2024-11-01", "promotion|2025-11-01"]);
});

test("Maya: Promotion grant May 1, 2026; no Nov 2026 Refresher; projected Refresher May 1, 2027", () => {
  const g = grantsOf(people[0]).filter(isAnnual).map((x) => `${x.grant_type}|${x.grant_date}`);
  assert.deepEqual(g, ["refresh|2023-11-01", "refresh|2024-11-01", "refresh|2025-11-01", "promotion|2026-05-01", "refresh|2027-05-01"]);
  assert.equal(t.grants.some((x) => x.employee_id === "e_maya" && x.grant_date === "2026-11-01" && isAnnual(x)), false);
  assert.ok(t.grants.some((x) => x.employee_id === "e_maya" && x.grant_date === "2026-11-01" && x.grant_type === "bonus"));
});

test("Theo: dates unchanged (Promotion grant Nov 1, 2026 in place of the Nov 2026 Refresher; next Refresher Nov 1, 2027)", () => {
  const g = grantsOf(people[1]).filter(isAnnual).map((x) => `${x.grant_type}|${x.grant_date}`);
  assert.deepEqual(g, ["refresh|2022-11-01", "refresh|2023-11-01", "refresh|2024-11-01", "refresh|2025-11-01", "promotion|2026-11-01", "refresh|2027-11-01"]);
});

test("every Promotion grant is bigger than a Refresher at the new level (2x the Refresher it replaces)", () => {
  for (const x of people) {
    const all = grantsOf(x).filter(isAnnual);
    for (const [i, pr] of all.entries()) if (pr.grant_type === "promotion") {
      const g = x.t.grants.find((y) => y.employee_id === x.p.id && y.grant_type === "promotion" && y.grant_date === pr.grant_date)!;
      const row = tableOn(x.t.guidelines ?? t.guidelines!, g.grant_date).table[g.level!];
      // The replaced Refresher is at least the level's Refresher row and the previous Refresher (floor; a previous
      // Promotion grant counts as the pre-uplift Refresher it replaced, round 14).
      const prev = i ? all[i - 1] : null;
      const floor = Math.max(row.refresh, prev ? (prev.grant_type === "promotion" ? replacedRefresher(prev.units) : prev.units) : 0);
      assert.ok(g.units >= promotionUnits(floor) && g.units > floor, `${x.p.id} ${g.grant_date}`);
      assert.ok(g.units >= row.promotion && row.promotion > row.refresh, `${x.p.id} ${g.grant_date} guideline`);
    }
  }
  // Hand-checked replaced Refreshers (as computed at the new level on the promotion date):
  // Maya L5 2.375 BTC -> 4.75; Theo L6 4.895 BTC -> 9.79 (both set by smoothing: 103% of the prior year's vesting).
  const promo = (id: string) => t.grants.find((g) => g.employee_id === id && g.grant_type === "promotion")!;
  assert.equal(promo("e_maya").units, promotionUnits(2.375));
  assert.equal(promo("e_maya").units, 4.75);
  assert.equal(promo("e_theo").units, promotionUnits(4.895));
  assert.equal(promo("e_theo").units, 9.79);
  assert.equal(PROMOTION_UPLIFT, 2);
});

test("Refresher base rises with level in every table; post-promotion Refreshers are bigger than pre-promotion ones", () => {
  for (const c of calibrations(t.guidelines!)) {
    const tb = tableOn(t.guidelines!, c.effective_date).table;
    for (let i = 1; i < LEVELS.length; i++) assert.ok(tb[LEVELS[i]].refresh > tb[LEVELS[i - 1]].refresh, `${c.effective_date} ${LEVELS[i]}`);
  }
  for (const x of people) {
    const all = grantsOf(x).filter(isAnnual);
    const k = all.findIndex((g) => g.grant_type === "promotion");
    const after = all.slice(k + 1).filter((g) => g.grant_type === "refresh"), before = all.slice(0, k).filter((g) => g.grant_type === "refresh");
    for (const a of after) for (const b of before) assert.ok(a.units > b.units, `${x.p.id} ${a.grant_date} > ${b.grant_date}`);
  }
});

test("Bonus every cycle once eligible, always smaller than the person's Refresher and the level's Refresher row", () => {
  for (const x of people) {
    const all = grantsOf(x);
    const annual = all.filter(isAnnual);
    for (const b of all.filter((g) => g.grant_type === "bonus")) {
      const ref = annual.filter((a) => a.grant_date <= b.grant_date).at(-1) ?? annual[0];
      assert.ok(b.units < ref.units, `${x.p.id} ${b.grant_date}`);
    }
    for (const g of x.t.grants.filter((y) => y.employee_id === x.p.id && y.grant_type === "bonus"))
      assert.ok(g.units < tableOn(x.t.guidelines ?? t.guidelines!, g.grant_date).table[g.level!].refresh, g.grant_id);
  }
});

test("vest sums: every grant's tranches add up to its units (Promotion vests in full 12 months after the promotion date)", () => {
  for (const x of people) for (const g of x.t.grants.filter((y) => y.employee_id === x.p.id)) {
    const tr = x.t.vesting.filter((v) => v.grant_id === g.grant_id);
    assert.equal(sumUnits(tr.map((v) => v.units)), g.units, g.grant_id);
    if (g.grant_type === "promotion") assert.deepEqual(tr.map((v) => v.vest_date), [addMonths(g.grant_date, 12)]);
  }
});
