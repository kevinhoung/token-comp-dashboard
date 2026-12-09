// token Timeline marker rows: one marker per date per row, nothing hidden, schedule text from config.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PERSONAS } from "../lib/model/personas.ts";
import { buildAll } from "../lib/model/rules.ts";
import { deriveEmployee } from "../lib/model/derive.ts";
import { markerRows, vestingText } from "../lib/markers.ts";

const AS_OF = "2026-11-16";
const PRICE = { date: "2026-11-16", price_usd: 10, source: "test" };
const t = buildAll(PERSONAS, AS_OF, PRICE.price_usd);

test("marker rows: one marker per date, every grant and vest kept, no merits", () => {
  for (const p of PERSONAS) {
    const ev = deriveEmployee(t, p.id, PRICE, AS_OF).timeline;
    const { grants, vests } = markerRows(ev);
    for (const row of [grants, vests]) assert.equal(new Set(row.map((m) => m.date)).size, row.length, p.id);
    assert.equal(vests.reduce((a, m) => a + m.items.length, 0), ev.filter((e) => e.kind === "vest").length);
    assert.equal(grants.reduce((a, m) => a + m.items.length, 0), ev.filter((e) => e.kind !== "vest" && e.kind !== "merit").length);
    assert.ok(grants.every((m) => m.items.every((e) => e.kind !== "merit" && e.kind !== "vest")));
    // the hire event and the hire grant share a date and one color, so they make one dot
    const hire = grants.find((m) => m.items.some((e) => e.kind === "hire"))!;
    assert.deepEqual(hire.kinds.slice(0, 1), ["hire"]);
    assert.equal(new Set(hire.kinds).size, hire.kinds.length);
  }
});

test("vesting text comes from config", () => {
  assert.equal(vestingText("new_hire"), "30/40/20/10 over 4 years");
  assert.equal(vestingText("bonus"), "100% after 6 months");
  assert.equal(vestingText("refresh"), "100% after 12 months");
  assert.equal(vestingText("promotion"), "100% after 12 months");
});
