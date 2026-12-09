// basePath "/tokendash": the helper for raw URLs, and no raw <a>/<iframe> with a hard-coded root path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { BASE_PATH, stripBase, withBase } from "../lib/base-path.ts";

const root = new URL("..", import.meta.url).pathname;

test("withBase prefixes root paths and keeps query and hash", () => {
  assert.equal(withBase("/e/e_maya"), "/tokendash/e/e_maya");
  assert.equal(withBase("/"), "/tokendash");
  assert.equal(withBase("/x?y=1"), "/tokendash/x?y=1");
  assert.equal(withBase("/e/e_maya/token?tour=5#grants"), "/tokendash/e/e_maya/token?tour=5#grants");
  assert.equal(withBase("/?tour=1"), "/tokendash?tour=1");
  // Not a root path: left alone.
  assert.equal(withBase("https://example.com/a"), "https://example.com/a");
  assert.equal(withBase("//example.com/a"), "//example.com/a");
  assert.equal(withBase("#grants"), "#grants");
});

test("stripBase undoes the prefix for window.location paths", () => {
  assert.equal(stripBase("/tokendash"), "/");
  assert.equal(stripBase("/tokendash/"), "/");
  assert.equal(stripBase("/tokendash/present/phone"), "/present/phone");
  assert.equal(stripBase("/tokendashx"), "/tokendashx");
  assert.equal(stripBase("/team"), "/team");
});

test("next.config.ts basePath matches BASE_PATH", () => {
  const cfg = readFileSync(join(root, "next.config.ts"), "utf8");
  assert.ok(cfg.includes(`basePath: ${JSON.stringify(BASE_PATH)}`));
});

test("layout pre-paint script strips the base path before checking / and /present", () => {
  const s = readFileSync(join(root, "app", "layout.tsx"), "utf8");
  assert.ok(s.includes("JSON.stringify(BASE_PATH)") && s.includes("p=p.slice(b.length)||\"/\""));
});

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

test("no raw <a href> or <iframe src> starts with a literal / (use withBase)", () => {
  const raw = /<(a|iframe)\b[^>]*?\b(href|src)=\{?\s*["'`]\//g;
  for (const f of [...files(join(root, "app")), ...files(join(root, "components"))]) {
    const hits = readFileSync(f, "utf8").match(raw);
    assert.equal(hits, null, `${f}: ${hits?.join(" | ")}`);
  }
  // The known raw spots go through the helper.
  assert.ok(readFileSync(join(root, "app", "page.tsx"), "utf8").includes("href={withBase(to)}"));
  assert.ok(readFileSync(join(root, "app", "page.tsx"), "utf8").includes("url=${withBase(to)}"));
  assert.ok(readFileSync(join(root, "app", "present", "phone", "page.tsx"), "utf8").includes("<iframe src={withBase("));
  assert.equal(readFileSync(join(root, "components", "PresenterPill.tsx"), "utf8").match(/href=\{n [<>] [^}]*withBase\(tourHref/g)?.length, 2);
});
