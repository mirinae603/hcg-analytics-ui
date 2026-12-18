// The Other analytics pages' colour jobs (components/portfolio/analyticsColors, DESIGN.md "Colors")
// and their say-it-once rules: every mark on Inventory, Procurement, Consumption, Forecasting,
// Revenue history and their KPI pages takes its hue from the one module, expiry and age follow the
// urgency scale, the Executive tiles wear their families, and no panel context restates the strip.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONSUMABLES, GOOD, IP, LOSS, MEASURE, OP, PLAIN, URGENCY } from "../../src/components/portfolio/analyticsColors.ts";
import { AGE_BANDS, EXPIRY_SLABS } from "../../src/components/portfolio/inventory/shared.ts";
import { FAMILY } from "../../src/styles/tokens.ts";
import { sources } from "./_sources.mjs";

const read = (p) => readFileSync(new URL(`../../src/components/portfolio/${p}`, import.meta.url), "utf8");

test("each colour job is one pastel family", () => {
  assert.equal(MEASURE, FAMILY.sky.fill, "a one-measure bar on Other analytics is sky");
  assert.equal(LOSS, FAMILY.coral.fill);
  assert.equal(IP, FAMILY.sky.fill);
  assert.equal(OP, FAMILY.apricot.fill);
  assert.equal(CONSUMABLES, FAMILY.lavender.fill);
  assert.equal(PLAIN, FAMILY.stone.fill);
  assert.equal(GOOD, FAMILY.sage.fill);
  assert.deepEqual(URGENCY, {
    now: FAMILY.coral.edge, soon: FAMILY.coral.fill, watch: FAMILY.butter.fill, fine: FAMILY.sage.fill, fresh: FAMILY.sage.edge, unknown: FAMILY.stone.fill,
  }, "the most pressing takes coral's strong step, the youngest stock sage's");
});

test("expiry and stock age follow the urgency scale (DESIGN.md: expired · ≤ 90 d · 91–365 d · 365 d+)", () => {
  const slab = Object.fromEntries(EXPIRY_SLABS.map((s) => [s.key, s.color]));
  assert.deepEqual(slab, {
    Expired: URGENCY.now, "0-30d": URGENCY.soon, "31-90d": URGENCY.soon, "91-180d": URGENCY.watch, "181-365d": URGENCY.watch, "365d+": URGENCY.fine,
  });
  assert.deepEqual(AGE_BANDS.map((b) => b.color), [URGENCY.fresh, URGENCY.fine, URGENCY.watch, URGENCY.soon, URGENCY.now], "fresh to oldest, in order");
  assert.ok(!AGE_BANDS.some((b) => b.color === PLAIN), "stone (no date) is never an age band");
  assert.match(read("inventory/InventoryOverview.tsx"), /ageBandColor\("0-30"\)[\s\S]*ageBandColor\("31-90"\)[\s\S]*ageBandColor\("91-180"\)[\s\S]*ageBandColor\("365\+"\)/,
    "the landing's four age buckets wear the five bands' colours");
  assert.match(read("inventory/RiskDetail.tsx"), /"Expired": URGENCY\.now, "≤90d": URGENCY\.soon, "91–365d": URGENCY\.watch, "365d\+": URGENCY\.fine, "No date": URGENCY\.unknown/);
});

test("the Other analytics pages take their hues from analyticsColors, never a family by hand", () => {
  const pages = sources().filter(([p]) =>
    /src\/components\/portfolio\/(inventory|procurement|forecast|revenue)\//.test(p)
    || /ledger\/(BillableConsumption|OpIpRevenue|RevenuePerLocation|StockOutRate)Detail\.tsx$/.test(p));
  assert.ok(pages.length >= 30, `found ${pages.length}`);
  for (const [p, src] of pages) {
    assert.doesNotMatch(src, /\b(FILL|EDGE|HUE_INK)\.[a-z]+|CORAL_WASH/, `${p}: a mark's hue comes from analyticsColors`);
  }
});

test("the Executive tiles wear their families", () => {
  const s = read("executive/shared.tsx");
  assert.match(s, /KPI_CHIP: Record<KpiKey, ChartFamily> = \{\s*sales: "apricot", margin_pct: "sage", compliance: "sage", oof_share: "coral", losses: "coral", extra_paid: "coral",\s*\}/);
  assert.match(s, /export const TYPE_COL = FILL\.stone;/, "a pass-through is the plain stone fill");
  const tiles = read("executive/KpiTiles.tsx");
  assert.match(tiles, /chip=\{KPI_CHIP\[k\.key\]\}/);
  assert.match(tiles, /color=\{FILL\[KPI_CHIP\[k\.key\]\]\}/, "the sparkline in the tile's family");
});

test("no Other analytics panel restates the filter strip, and every written context fits (≤ 28 characters)", () => {
  const files = sources().filter(([p]) => /src\/components\/portfolio\/(executive|inventory|procurement|forecast)\//.test(p));
  for (const [p, src] of files) {
    assert.doesNotMatch(src, /context=\{`\$\{c\.(where|when|context)\}/, `${p}: the strip already names the hospital and month`);
    for (const m of src.matchAll(/context="([^"]*)"/g)) assert.ok(m[1].length <= 28, `${p}: "${m[1]}" is cut on the face`);
  }
});
