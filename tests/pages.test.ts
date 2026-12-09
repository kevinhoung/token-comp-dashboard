// Page helpers: year labels, rating score text, the computed vesting summary, grant labels, review copy, no placeholders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { readFileSync } from "./_src.ts";
import { join } from "node:path";
import { PERSONAS } from "../lib/model/personas.ts";
import { buildAll } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { GRANT_LABEL, GRANT_SHORT, axisUnits, compactUnits, price, ratingScore, signedUnits, units, yearLabel } from "../lib/format.ts";
import { forecastGrants, vestingSummary } from "../lib/explain.ts";
import { RATING_MEANING, REVIEWS } from "../lib/model/reviews.ts";
import { RATING_CODES, sumUnits } from "../lib/model/config.ts";
import { niceAxis, zeroTicks } from "../lib/ticks.ts";
import { EVENT_COLOR } from "../lib/colors.ts";

test("one shared color per word: Hire blue, Promotion navy, Downlevel amber", () => {
  assert.equal(EVENT_COLOR.hire, EVENT_COLOR.new_hire);
  assert.deepEqual([EVENT_COLOR.hire, EVENT_COLOR.promotion, EVENT_COLOR.downlevel, EVENT_COLOR.merit], ["#0847F7", "#0B1020", "#B26B00", "#5A6170"]);
  // No component keeps its own event/grant color table.
  const root = new URL("..", import.meta.url).pathname;
  for (const f of ["FiatChart", "LifecycleChart", "VestBands", "GrantsTable"]) {
    const s = readFileSync(join(root, "components", `${f}.tsx`), "utf8");
    assert.match(s, /EVENT_COLOR/, f);
    assert.ok(!/hire: "#/.test(s), f);
  }
});
import { convert } from "../lib/model/derive.ts";
import { TOKEN_SYMBOL } from "../lib/token.ts";

test("Fiat Income y-axis: zoomed to the salary band with round ticks", () => {
  assert.deepEqual(niceAxis(156_000, 200_000), { min: 140_000, max: 210_000, step: 10_000, ticks: [140_000, 150_000, 160_000, 170_000, 180_000, 190_000, 200_000, 210_000] });
  assert.deepEqual(niceAxis(330_000, 370_000).ticks, [320_000, 330_000, 340_000, 350_000, 360_000, 370_000, 380_000]);
  for (const [lo, hi] of [[156_000, 200_000], [57_987, 61_234], [95_000, 95_000], [1, 3], [134_655, 150_813]]) {
    const a = niceAxis(lo, hi);
    assert.ok(a.min <= lo && a.max >= hi && a.min >= 0, `${lo}-${hi}`);
    assert.ok(a.min > 0 || lo < (hi - lo) * 2, `zoomed, not from 0: ${lo}-${hi}`);
    assert.ok(a.ticks.length >= 3 && a.ticks.length <= 9, `${a.ticks}`);
    const k = Math.pow(10, Math.floor(Math.log10(a.step)));
    assert.ok([1, 2, 5, 10].includes(a.step / k), `nice step ${a.step}`);
    for (const t of a.ticks) assert.equal(t % a.step, 0, `round tick ${t}`);
  }
  // Same currency: no FX conversion at all.
  assert.equal(convert(370_000, "CAD", "CAD"), 370_000);
});

test("token amounts: fractional BTC shows sensible decimals, never 0 for a non-zero amount", () => {
  assert.equal(units(0), "0");
  assert.equal(units(0.1234), "0.1234");
  assert.equal(units(0.0412), "0.0412");
  assert.equal(units(0.5), "0.5000"); // under 1: always 4 decimals
  assert.equal(units(0.0001), "0.0001");
  assert.equal(units(0.00004), "<0.0001"); // never 0 for a non-zero amount
  assert.equal(units(3.12), "3.12"); // from 1 up: up to 4 decimals, trailing zeros trimmed
  assert.equal(units(4.75), "4.75");
  assert.equal(units(2), "2");
  assert.equal(units(12.3657), "12.3657");
  assert.equal(units(1234.5), "1,234.5"); // thousands separators
  assert.equal(units(6000), "6,000");
  assert.equal(units(0.1 + 0.2), "0.3000"); // float dust is not shown
  assert.equal(units(-0.25), "-0.2500");
  assert.equal(signedUnits(0.0412), "+0.0412");
  assert.equal(signedUnits(-1.5), "−1.5");
  assert.equal(compactUnits(2.4567), "2.46");
  assert.equal(compactUnits(0.0675), "0.0675");
  assert.equal(compactUnits(12_345), "12.3k");
  assert.equal(price(64816.79), "$64,816.79");
  // Token Timeline axis: ticks for BTC-sized totals are distinct, round and labelled without collapsing.
  for (const max of [0.0007, 0.03, 0.4, 1.2, 3.5, 12.3657 * 1.12, 30.0317 * 1.12, 250, 14_000]) {
    const ticks = zeroTicks(max);
    const labels = ticks.map(axisUnits);
    assert.ok(ticks.length >= 3 && ticks.length <= 6, `${max}: ${ticks}`);
    assert.equal(new Set(labels).size, labels.length, `${max}: ${labels}`);
    assert.equal(labels[0], "0");
  }
  assert.deepEqual(zeroTicks(13.85).map(axisUnits), ["0", "5", "10"]);
  assert.deepEqual(zeroTicks(1.2).map(axisUnits), ["0", "0.5", "1"]);
  assert.deepEqual(zeroTicks(0.03).map(axisUnits), ["0", "0.01", "0.02", "0.03"]);
  assert.deepEqual(zeroTicks(14_000).map(axisUnits), ["0", "5k", "10k"]);
});

const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);
const models = Object.fromEntries(PERSONAS.map((p) => [p.id, deriveEmployee(t, p.id, PRICE, AS_OF)]));

test("year labels: current year plain, next year Forecast", () => {
  const m = models.e_maya;
  const shown = m.years.filter((y) => y.year >= 2026).map(yearLabel);
  assert.deepEqual(shown, ["2026", "2027 Forecast"]);
});

test("rating card score text for every persona", () => {
  for (const m of Object.values(models)) {
    assert.ok(m.rating, `${m.employee.display_name} has a rating`);
    assert.equal(ratingScore(m.rating!.score), `${m.rating!.score} / 5`);
    assert.equal(m.rating!.period_label, "Nov 2026 Review"); // everyone is reviewed every cycle
  }
  assert.equal(ratingScore(models.e_maya.rating!.score), "3 / 5");
});

test("vesting summary is computed from the data and names finishing Hire grants", () => {
  for (const m of Object.values(models)) {
    const y = m.years.find((r) => r.year === 2027)!, p = m.years.find((r) => r.year === 2026)!;
    const s = vestingSummary(m, 2027);
    assert.ok(s.startsWith(`2027 vesting is ${units(y.token_units)} ${TOKEN_SYMBOL}, ${y.token_units > p.token_units ? "more than" : y.token_units < p.token_units ? "less than" : "the same as"} ${units(p.token_units)} ${TOKEN_SYMBOL} in 2026.`), s);
    assert.ok(s.split(". ").length <= 2, s);
  }
  // Maya's Hire grant vested its last tranche on Oct 1, 2026.
  assert.match(vestingSummary(models.e_maya, 2027), /Your Hire grant finished vesting on Oct 1, 2026\.$/);
});

test("review copy exists for every persona and every rating level", () => {
  for (const id of Object.keys(models)) {
    const r = REVIEWS[id];
    assert.ok(r, id);
    assert.equal(r.nextLevel.length, 3);
    for (const x of [r.summary, r.manager, r.peer.role, r.peer.text, ...r.nextLevel]) assert.ok(x.length > 10);
  }
  for (const c of RATING_CODES) assert.ok(RATING_MEANING[c]);
});

test("no placeholder copy, removed personas or level.step anywhere in app, components or lib", () => {
  const root = new URL("..", import.meta.url).pathname;
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|css)$/.test(f)) files.push(p); } };
  for (const d of ["app", "components", "lib"]) walk(join(root, d));
  assert.ok(files.length > 20);
  // Patterns are built at runtime so this file does not match the repo-wide grep itself.
  const banned = new RegExp([["TBD", "copy"].join(" "), ["Lorem", "ipsum"].join(" ")].join("|"), "i");
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    assert.ok(!banned.test(s), f);
    assert.ok(!/\bL[0-9]\.[0-9]/.test(s), f);
  }
});

test("1:1 Guide: four fact-only steps in order, no AI talking points, Total by Year legend", () => {
  const g = readFileSync(new URL("../app/e/[id]/guide/page.tsx", import.meta.url), "utf8");
  const order = ["\"Performance Rating\"", "`New Grants", "\"New Compensation\"", "} Forecast`"].map((x) => g.indexOf(x));
  assert.ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), String(order));
  assert.ok(!/talk|AI-drafted talking|{TOKEN_SYMBOL} Granted and Vested/.test(g));
  assert.ok(g.includes(">Facts from the data<"));
  assert.equal(g.match(/<RatingCard /g)?.length, 1); // shown once, inside step 1
  for (const l of ["Fiat", `${TOKEN_SYMBOL} Vested`, "Projected / Estimate", "Forecast (F)"]) assert.ok(g.includes(`/>${l}</span>`), l);
  assert.ok(readFileSync(new URL("../components/AskList.tsx", import.meta.url), "utf8").includes(`Unvested ${TOKEN_SYMBOL} is forfeited when you leave the company.`));
  assert.ok(g.includes(`at Average ${TOKEN_SYMBOL} Price (TTM)`) && !g.includes("yn.token_units * P"), `forecast ${TOKEN_SYMBOL} value uses the TTM average, like the chart`);
  assert.ok(g.includes("<AskList />"));
  assert.ok(!g.includes("month of salary"));
  // Recalibration copy states the real rule (6-month average vs the last calibration's reference price), in one place.
  { const a = readFileSync(new URL("../components/AskList.tsx", import.meta.url), "utf8"); assert.ok(a.includes(`6-month average ${TOKEN_SYMBOL} price`) && a.includes("50%") && a.includes("Existing grants never change.")); }
  const ex = readFileSync(new URL("../lib/explain.ts", import.meta.url), "utf8");
  assert.ok(ex.includes("When Grant Guidelines Reset"));
  assert.ok(readFileSync(new URL("../components/VestingCard.tsx", import.meta.url), "utf8").includes("text={RECALIBRATION_RULE}"));
  for (const f of ["../lib/explain.ts", "../components/VestingCard.tsx", "../app/e/[id]/guide/page.tsx"])
    assert.ok(!readFileSync(new URL(f, import.meta.url), "utf8").includes("between review cycles"), f);
  // New Grants step values each grant at the Average token Price (TTM), like the forecast and chart.
  assert.ok(g.includes("g.value_usd") && !g.includes(`at Present ${TOKEN_SYMBOL} Price`));
});

test("forecast note names only the projected grants that vest in the forecast year", () => {
  for (const m of Object.values(models)) {
    // May 2027 Bonus vests Nov 1, 2027; the May 2027 Refresher and both Nov 2027 grants vest in 2028.
    assert.equal(forecastGrants(m.projected, 2027), "the projected May 2027 Bonus grant at target (vests Nov 1, 2027)");
    assert.ok(!forecastGrants(m.projected, 2027).includes("Refresher"));
  }
  assert.equal(forecastGrants([], 2027), "");
});

test("only the four grant labels exist and every grant and timeline label uses them", () => {
  assert.deepEqual(Object.values(GRANT_LABEL).sort(), ["Bonus Grant", "Hire Grant", "Promotion Grant", "Refresher Grant"]);
  assert.deepEqual(Object.values(GRANT_SHORT), ["Hire", "Promotion", "Bonus", "Refresher"]);
  for (const m of Object.values(models)) {
    for (const g of m.grants) assert.ok(g.grant_type in GRANT_LABEL);
    for (const e of m.timeline.filter((e) => e.kind === "grant")) assert.equal(e.label, GRANT_LABEL[e.grant!.type]);
    assert.ok(m.timeline.every((e) => !e.label.startsWith("Level change")));
    for (const e of m.timeline.filter((e) => e.kind !== "grant" && e.kind !== "vest")) assert.ok(e.label.startsWith(({ hire: "Hire", merit: "Merit", promotion: "Promotion", downlevel: "Downlevel" } as Record<string, string>)[e.kind]), e.label);
    for (const e of m.timeline.filter((e) => e.kind === "vest")) assert.equal(sumUnits(e.vest_parts!.map((p) => p.units)), e.vest_units);
  }
});

test("personas are exactly Maya and Theo, and no page model, data file or copy names a removed persona", () => {
  assert.deepEqual(PERSONAS.map((p) => [p.id, p.name, p.currency]), [["e_maya", "Maya Vale", "USD"], ["e_theo", "Theo Park", "EUR"]]);
  assert.deepEqual(t.employees.map((e) => e.employee_id), ["e_maya", "e_theo"]);
  assert.deepEqual(Object.keys(REVIEWS), ["e_maya", "e_theo"]);
  // Theo's team (and guide index) lists only Maya.
  assert.deepEqual(models.e_theo.reports.map((e) => e.employee_id), ["e_maya"]);
  assert.deepEqual(models.e_maya.reports, []);
  // Everything a page renders from: each page model, the review copy, the bundled data and the README.
  const removed = new RegExp(["E", "sme"].join(""), "i");
  for (const m of Object.values(models)) assert.ok(!removed.test(JSON.stringify(m)), m.employee.employee_id);
  assert.ok(!removed.test(JSON.stringify(REVIEWS)));
  const root = new URL("..", import.meta.url).pathname;
  const files = [join(root, "README.md"), join(root, "data", "snapshot.json"), join(root, "data", "reference_totals.csv"),
    ...readdirSync(join(root, "data", "csv")).map((f) => join(root, "data", "csv", f))];
  for (const f of files) assert.ok(!removed.test(readFileSync(f, "utf8")), f);
});
