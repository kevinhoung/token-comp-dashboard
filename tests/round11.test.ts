// Round 11 cadence: Bonus at every review cycle; annual Refresher. Updated in round 12: the Promotion grant is on the
// promotion date and replaces the next Refresher (tests/round12.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "./_src.ts";
import { PERSONAS, type PersonaSpec } from "../lib/model/personas.ts";
import { buildAll, buildPersona } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { addMonths, yearOf } from "../lib/model/dates.ts";
import { RATINGS, annualGrantCycle, cycleDates, floorUnits, levelNum, replacedRefresher, sumUnits } from "../lib/model/config.ts";
import { tableOn } from "../lib/model/guidelines.ts";
import type { RawTables } from "../lib/model/types.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";

const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);
const models = Object.fromEntries(PERSONAS.map((p) => [p.id, deriveEmployee(t, p.id, PRICE, AS_OF)]));
const isAnnual = (type: string) => type === "refresh" || type === "promotion";
// Stored plus projected annual grants, oldest first.
const annualOf = (tables: RawTables, id: string, projected: { grant_type: string; grant_date: string; units: number }[] = []) =>
  [...tables.grants.filter((g) => g.employee_id === id && isAnnual(g.grant_type)), ...projected.filter((p) => isAnnual(p.grant_type))]
    .map((g) => ({ type: g.grant_type, date: g.grant_date, units: g.units }));

// Made-up people for the edge cases (not in the sample).
const spec = (over: Partial<PersonaSpec>): PersonaSpec => ({ id: "x", name: "X", initials: "X", location: "", currency: "USD",
  scenario: "uplevel", hire: "2022-05-01", manager: null, email: "x@example.com",
  salary: [{ date: "2022-05-01", event: "hire", title: "E", level: "L3", amount: 100_000 }], ...over });
const onMonth = spec({ salary: [...spec({}).salary, { date: "2024-05-01", event: "promotion", title: "E", level: "L4", amount: 120_000 }] });
const offMonth = spec({ salary: [...spec({}).salary, { date: "2024-11-01", event: "promotion", title: "E", level: "L4", amount: 120_000 }] });
const early = spec({ hire: "2022-06-01", salary: [{ date: "2022-06-01", event: "hire", title: "E", level: "L3", amount: 100_000 },
  { date: "2022-11-01", event: "promotion", title: "E", level: "L4", amount: 120_000 }] });
const down = spec({ salary: [...spec({}).salary, { date: "2024-11-01", event: "downlevel", title: "E", level: "L2", amount: 90_000 }] });
const edge = [onMonth, offMonth, early, down].map((p) => buildPersona(p, "2026-11-16", PRICE.price_usd));

// Round 12: a Promotion grant is on the promotion date and may come less than 12 months after the previous Refresher
// (the round 11 "one per 12 months" rule is gone); every Refresher is exactly 12 months after the previous annual grant.
test("Refreshers 12 months after the previous Refresher or Promotion grant; a Promotion grant may come sooner; never both on one date", () => {
  const people = [...PERSONAS.map((p) => annualOf(t, p.id, models[p.id].projected)), ...edge.map((x) => annualOf(x, "x"))];
  for (const a of people) {
    assert.ok(a.length >= 3);
    for (let i = 1; i < a.length; i++) {
      if (a[i].type === "refresh") assert.equal(a[i].date, addMonths(a[i - 1].date, 12), `${a[i - 1].date} -> ${a[i].date}`);
      else assert.ok(a[i].date > a[i - 1].date && a[i].date <= addMonths(a[i - 1].date, 12), `${a[i - 1].date} -> ${a[i].date}`);
    }
    assert.equal(new Set(a.map((g) => g.date)).size, a.length);
  }
  // Maya: Nov 2025 Refresher, then the May 2026 Promotion grant 6 months later (allowed).
  assert.deepEqual(annualOf(t, "e_maya").slice(-2).map((g) => `${g.type}|${g.date}`), ["refresh|2025-11-01", "promotion|2026-05-01"]);
  for (const p of PERSONAS) for (const c of cycleDates(p.hire, AS_OF)) {
    const types = t.grants.filter((g) => g.employee_id === p.id && g.grant_date === c).map((g) => g.grant_type);
    assert.ok(!(types.includes("refresh") && types.includes("promotion")), `${p.id} ${c}`);
  }
});

test("first Refresher is the first review cycle at least 12 months after hire, then the same month until a promotion", () => {
  for (const p of PERSONAS) {
    const a = annualOf(t, p.id);
    const want = cycleDates(addMonths(p.hire, 12), addMonths(p.hire, 18))[0];
    assert.equal(a[0].date, want, p.id);
    assert.equal(a[0].date, annualGrantCycle(p.hire));
    assert.ok(a[0].date >= addMonths(p.hire, 12) && /-(05|11)-01$/.test(a[0].date));
    const beforePromo = a.slice(0, a.findIndex((g) => g.type === "promotion"));
    assert.ok(beforePromo.every((g) => g.date.slice(5) === a[0].date.slice(5)), p.id);
  }
  assert.equal(annualGrantCycle("2022-10-01"), "2023-11-01"); // Maya: May 2023 is only 7 months
  assert.equal(annualGrantCycle("2021-06-01"), "2022-11-01"); // Theo: May 2022 is 11 months
  assert.equal(annualGrantCycle("2022-05-01"), "2023-05-01"); // exactly 12 months counts
});

test("a Promotion grant is on the promotion date, replaces the next Refresher and restarts the annual cycle", () => {
  const [on, off, first] = edge;
  // On the annual month (May): the Promotion grant replaces that day's Refresher.
  assert.deepEqual(annualOf(on, "x").map((g) => `${g.type}|${g.date}`).slice(0, 4),
    ["refresh|2023-05-01", "promotion|2024-05-01", "refresh|2025-05-01", "refresh|2026-05-01"]);
  // On the other month (Nov): granted Nov 1, 2024, 6 months after the May 2024 Refresher; no May 2025 Refresher; the
  // cycle moves to Nov.
  assert.deepEqual(annualOf(off, "x").map((g) => `${g.type}|${g.date}`).slice(0, 4),
    ["refresh|2023-05-01", "refresh|2024-05-01", "promotion|2024-11-01", "refresh|2025-11-01"]);
  // Promoted before the first annual cycle: the Promotion grant is on the promotion date and the first Refresher is
  // 12 months later.
  assert.deepEqual(annualOf(first, "x").map((g) => `${g.type}|${g.date}`).slice(0, 2), ["promotion|2022-11-01", "refresh|2023-11-01"]);
  // Sample: Maya on May 1, 2026, Theo on Nov 1, 2026 (their promotion dates), never below the Promotion guideline.
  for (const [id, date] of [["e_maya", "2026-05-01"], ["e_theo", "2026-11-01"]]) {
    const p = t.grants.filter((g) => g.employee_id === id && g.grant_type === "promotion");
    assert.deepEqual(p.map((g) => g.grant_date), [date], id);
    const table = tableOn(t.guidelines!, p[0].grant_date).table[p[0].level!];
    assert.ok(p[0].units >= table.promotion && table.promotion > table.refresh, id);
  }
  // Promotions are still at most once per 12 months.
  assert.throws(() => buildPersona(spec({ salary: [...offMonth.salary, { date: "2025-05-01", event: "promotion", title: "E", level: "L5", amount: 140_000 }] }), AS_OF), /less than 12 months apart/);
});

test("Bonus at each review cycle once eligible, sized by level x rating, and smaller than the person's Refresher", () => {
  for (const p of PERSONAS) {
    const bonus = t.grants.filter((g) => g.employee_id === p.id && g.grant_type === "bonus");
    const paid = cycleDates(addMonths(p.hire, 6), AS_OF).filter((c) => RATINGS[p.ratings![c]].multiplier > 0);
    assert.deepEqual(bonus.map((g) => g.grant_date), paid, p.id);
    assert.ok(bonus.some((g) => g.grant_date.endsWith("-05-01")) && bonus.some((g) => g.grant_date.endsWith("-11-01")), p.id);
    const annual = annualOf(t, p.id);
    for (const g of bonus) {
      const table = tableOn(t.guidelines!, g.grant_date).table[g.level!];
      assert.equal(g.units, floorUnits(table.bonus * RATINGS[g.rating!].multiplier), g.grant_id);
      assert.ok(g.units < table.refresh, `${g.grant_id} < level refresher guideline`);
      const ref = annual.filter((a) => a.date <= g.grant_date).at(-1) ?? annual[0];
      assert.ok(g.units < ref.units, `${g.grant_id} < person's refresher`);
    }
  }
});

// Round 14: the floor is the Refresher, not the Promotion grant. A Promotion grant counts as the pre-uplift Refresher
// it replaced (units / PROMOTION_UPLIFT), so the Refresher after a promotion may be below the Promotion grant.
test("Refresher never decreases except after a downlevel (a Promotion grant counts as the Refresher it replaced)", () => {
  const check = (tables: RawTables, id: string, projected: { grant_type: string; grant_date: string; units: number }[] = []) => {
    const a = annualOf(tables, id, projected), sal = tables.salary.filter((s) => s.employee_id === id);
    const asRefresher = (g: (typeof a)[number]) => g.type === "promotion" ? replacedRefresher(g.units) : g.units;
    for (let i = 1; i < a.length; i++) {
      const downlevel = sal.some((s, k) => k && s.effective_date > a[i - 1].date && s.effective_date <= a[i].date
        && levelNum(s.level) < levelNum(sal[k - 1].level));
      if (!downlevel) assert.ok(asRefresher(a[i]) >= asRefresher(a[i - 1]), `${id} ${a[i].date}`);
      if (!downlevel && a[i].type === "promotion") assert.ok(a[i].units > asRefresher(a[i - 1]), `${id} ${a[i].date} promotion`);
    }
  };
  for (const p of PERSONAS) check(t, p.id, models[p.id].projected);
  edge.forEach((x) => check(x, "x"));
  // The downlevel resets the floor to the lower level's amount (the next Refresher may be smaller).
  const d = annualOf(edge[3], "x");
  assert.equal(d.find((g) => g.date === "2025-05-01")!.type, "refresh");
});

test(`annual vested ${TOKEN_SYMBOL} units rise every year (first vest year through the forecast year)`, () => {
  for (const p of PERSONAS) {
    const ys = models[p.id].years.filter((y) => y.token_units > 0);
    assert.equal(ys.at(-1)!.year, 2027);
    for (let i = 1; i < ys.length; i++) assert.ok(ys[i].token_units > ys[i - 1].token_units, `${p.id} ${ys[i].year}`);
  }
});

test("vest sums: every grant's tranches add up to its units, on the type's schedule", () => {
  for (const x of [t, ...edge]) for (const g of x.grants) {
    const tr = x.vesting.filter((v) => v.grant_id === g.grant_id);
    assert.equal(sumUnits(tr.map((v) => v.units)), g.units, g.grant_id);
    if (g.grant_type !== "new_hire") assert.deepEqual(tr.map((v) => v.vest_date), [addMonths(g.grant_date, g.grant_type === "bonus" ? 6 : 12)]);
  }
});

test("projected forecast follows the annual cadence; a known promotion already has its grant, so none is projected", () => {
  // As of Oct 15, 2026 Maya's May Promotion grant is stored; no Nov 2026 Refresher; next Refresher May 1, 2027.
  const oct = buildAll(PERSONAS, "2026-10-15", PRICE.price_usd);
  const m = deriveEmployee(oct, "e_maya", PRICE, "2026-10-15");
  assert.deepEqual(m.projected.map((x) => `${x.grant_type}|${x.grant_date}`),
    ["bonus|2026-11-01", "bonus|2027-05-01", "refresh|2027-05-01", "bonus|2027-11-01"]);
  // Theo's Nov 2026 promotion is not known on Oct 15: a Refresher is projected for Nov 1, 2026.
  const theo = deriveEmployee(oct, "e_theo", PRICE, "2026-10-15");
  assert.deepEqual(theo.projected.filter((x) => x.grant_type !== "bonus").map((x) => `${x.grant_type}|${x.grant_date}`),
    ["refresh|2026-11-01", "refresh|2027-11-01"]);
});

test("cadence copy describes annual Refresher/Promotion and Bonus every cycle", () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const readme = read("README.md");
  assert.ok(!readme.includes("never both") && !readme.includes("annual month never moves"));
  assert.ok(!readme.includes("a Bonus and a Refresher each cycle"));
  const explain = read("lib/explain.ts");
  assert.ok(explain.includes("CADENCE_RULE") && explain.includes("Bonus: May 1 / Nov 1 reviews, from 6 months after hire."));
  for (const f of ["components/GrantsTable.tsx", "components/VestingCard.tsx"]) assert.ok(read(f).includes("CADENCE_RULE"), f);
  assert.ok(read("sql/schema.sql").includes("annual"));
});
