// The three dashboards' colour jobs (DESIGN.md "Semantic jobs") and their say-it-once rules, read
// from the page sources: each measure keeps one pastel family on every page, non formulary is
// always hatched, no panel context restates the filter strip, and the strip names the unit once.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sources } from "./_sources.mjs";

const read = (p) => readFileSync(new URL(`../../src/components/portfolio/${p}`, import.meta.url), "utf8");
/** The value a `export const NAME = …;` line sets, as written. */
const constOf = (src, name) => src.match(new RegExp(`export const ${name}\\s*=\\s*([^;]+);`))?.[1].trim();

test("each measure keeps its family on every dashboard", () => {
  const parts = read("formulary/parts.tsx");
  assert.equal(constOf(parts, "F_COL"), "FILL.sage");
  assert.equal(constOf(parts, "OOF_COL"), "FILL.coral");
  assert.equal(constOf(parts, "NF_COL"), "FILL.stone");
  assert.equal(constOf(parts, "X_COL"), "FILL.mist");
  assert.equal(constOf(parts, "SCHEME_COL"), "EDGE.sage", "classes inside formulary take sage's strong step");

  const spend = read("spend/shared.tsx");
  assert.equal(constOf(spend, "CASH_COL"), "FILL.aqua", "Spend's one cash & TPA bucket is aqua");
  assert.equal(constOf(spend, "SCHEME_COL"), "FILL.rose");
  assert.equal(constOf(spend, "PROPOSED_COL"), "CORAL_WASH");
  assert.equal(constOf(spend, "COUNT_COL"), "FILL.stone");

  const insights = read("spend/insights.tsx");
  assert.equal(constOf(insights, "GENERIC_COL"), "FILL.aqua");
  assert.equal(constOf(insights, "BRANDED_COL"), "FILL.rose");

  const margin = read("margin/shared.tsx");
  assert.equal(constOf(margin, "IP_COL"), "FILL.sky");
  assert.equal(constOf(margin, "OP_COL"), "FILL.apricot");
  assert.equal(constOf(margin, "MARGIN_COL"), "FILL.sage");
  assert.equal(constOf(margin, "COST_COL"), "FILL.stone", "cost is the stone fill, not the scrollbar neutral");
  assert.match(margin, /consumables: FILL\.lavender/);

  assert.match(read("spend/duplicates/DuplicatesView.tsx"), /const DUP_COL = FILL\.aqua;/);
  assert.match(read("formulary/Mnc.tsx"), /const LISTED_HUES = \[FILL\.sky, FILL\.apricot, FILL\.rose\];/);
});

test("non formulary is hatched wherever Revenue draws a bucket", () => {
  const margin = read("margin/shared.tsx");
  assert.match(margin, /export const bucketHatched = \(k: string\): boolean => k === "non_formulary";/);
  for (const f of ["margin/BucketsTile.tsx", "margin/TopItemsTile.tsx"]) {
    const src = read(f);
    const colours = (src.match(/color: bucketCol\(/g) ?? []).length;
    const hatches = (src.match(/hatched: bucketHatched\(/g) ?? []).length;
    assert.ok(colours > 0 && hatches >= colours, `${f}: every bucket colour carries its hatch`);
  }
});

test("no dashboard panel's context restates the filter strip", () => {
  const dash = sources().filter(([p]) => /src\/components\/portfolio\/(formulary|spend|margin)\//.test(p));
  assert.ok(dash.length > 50);
  for (const [p, src] of dash) {
    for (const line of src.split("\n").filter((l) => l.includes("<ChartPanel"))) {
      assert.doesNotMatch(line, /context=\{(s|c|scope)\.(context|where)\}/, `${p}: ${line.trim()}`);
      assert.doesNotMatch(line, /context=\{`\$\{(s|c|scope)\.(context|where|when)\}/, `${p}: ${line.trim()}`);
    }
  }
});

test("each dashboard's strip names the unit once, at its end", () => {
  for (const f of ["formulary/FilterBar.tsx", "spend/FilterBar.tsx", "margin/FilterBar.tsx"]) {
    const src = read(f);
    assert.match(src, /LAKHS_UNIT/, `${f} passes the unit`);
    assert.doesNotMatch(src, /LAKHS_NOTE/, `${f}: the exact-rupees note is the page's (i), not the strip's`);
  }
  assert.match(read("dashboard/DashboardFilterBar.tsx"), /unit=\{unit\}/);
  // The Executive overview's strip too: its unit at the end, never folded into the selection words
  // (which show below 1024px only), and the exact rupees in its (i).
  const exec = read("executive/FilterBar.tsx");
  assert.match(exec, /unit=\{units \? QUANTITY_UNIT : LAKHS_UNIT\}/);
  assert.doesNotMatch(exec, /["`][^"`\n]*exact rupees/, "the exact rupees are the page's (i), not the strip's words");
  assert.match(read("executive/ExecutivePage.tsx"), /const ABOUT = `[^`]*\$\{EXACT_RUPEES_NOTE\}`/);
});
