// The dashboards' filter strip (src/lib/filterStrip.ts): which chips each dashboard keeps in the
// row and which go under "More filters", which filters are narrowed (tinted, counted), and what
// Reset puts back, URL included. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { PRIMARY_CHIPS, isNarrowed, narrowedKeys, resetFilters, splitChips } from "../../src/lib/filterStrip.ts";
import { EMPTY_FILTERS, writeFilters } from "../../src/lib/dashboardFilters.ts";

/** Every chip a dashboard's strip can draw, in DashboardFilterBar's order, then the page's own. */
const SHARED = ["year", "month", "region", "unit", "type", "segment", "payer", "payerGroup", "status", "mnc", "item", "manufacturer", "generic"];
const MONTHS = ["2026-06", "2026-07", "2026-08"];
const F = (patch = {}) => ({ ...EMPTY_FILTERS, ...patch });

test("each dashboard keeps the chips read on every visit in the row, its own last", () => {
  const common = ["year", "month", "region", "unit", "type", "segment", "payer"];
  assert.deepEqual(PRIMARY_CHIPS.formulary, [...common, "method"]);
  assert.deepEqual(PRIMARY_CHIPS.spend, [...common, "brand"]);
  assert.deepEqual(PRIMARY_CHIPS.revenue, common);
});

test("the rest go under More filters, both in the strip's order", () => {
  const controls = [...SHARED, "method"].map((key) => ({ key }));
  const { primary, more } = splitChips(controls, PRIMARY_CHIPS.formulary);
  assert.deepEqual(primary.map((c) => c.key), ["year", "month", "region", "unit", "type", "segment", "payer", "method"]);
  assert.deepEqual(more.map((c) => c.key), ["payerGroup", "status", "mnc", "item", "manufacturer", "generic"]);
  // A chip a dashboard does not draw is in neither (Spend draws no Item or Status chip).
  const spend = splitChips(controls.filter((c) => c.key !== "item" && c.key !== "status" && c.key !== "method"), PRIMARY_CHIPS.spend);
  assert.deepEqual(spend.more.map((c) => c.key), ["payerGroup", "mnc", "manufacturer", "generic"]);
});

test("a filter is narrowed when it is not the page's default, a list as a set", () => {
  assert.equal(isNarrowed([], []), false);
  assert.equal(isNarrowed(["GOV", "CASH"], ["CASH", "GOV"]), false);
  assert.equal(isNarrowed(["GOV"], []), true);
  assert.equal(isNarrowed("mean", "pooled"), true);
  assert.equal(isNarrowed("pooled", "pooled"), false);
});

test("the defaults narrow nothing; each changed filter narrows its own chip only", () => {
  assert.deepEqual([...narrowedKeys(F({ month: "2026-08" }), MONTHS)], []);
  assert.deepEqual([...narrowedKeys(F({ month: "2026-08", payers: ["GOV"] }), MONTHS)], ["payer"]);
  assert.deepEqual([...narrowedKeys(F({ month: "2026-07" }), MONTHS)], ["month"]);
  assert.deepEqual([...narrowedKeys(F({ month: "2026-08", type: "IP", units: ["HC05"], generics: ["X"] }), MONTHS)].sort(), ["generic", "type", "unit"]);
});

test("picking a year narrows the Year chip, not the Month chip that follows it", () => {
  const all = MONTHS.join(",");
  assert.deepEqual([...narrowedKeys(F({ fys: ["2026-27"], month: all }), MONTHS)], ["year"]);
  assert.deepEqual([...narrowedKeys(F({ fys: ["2026-27"], month: "2026-07" }), MONTHS)].sort(), ["month", "year"]);
});

test("Reset puts every filter back to the page's defaults and keeps what is not a filter", () => {
  const defaults = { ...EMPTY_FILTERS, method: "pooled" };
  const picked = { ...F({ payers: ["GOV"], units: ["HC05"], month: "2026-07", type: "OP" }), method: "mean", basis: "qty" };
  const reset = resetFilters(picked, defaults);
  assert.deepEqual(reset, { ...defaults, basis: "qty" }, "the Value ↔ Quantity basis is a view choice: Reset leaves it");
  assert.deepEqual([...narrowedKeys({ ...reset, month: "2026-08" }, MONTHS)], []);
});

test("Reset gives the page's plain link back: no filter parameter stays in the URL", () => {
  const url = new URL("https://app.test/formulary?view=items&unit=HC05&payer=GOV&type=OP&month=2026-07");
  writeFilters(url, resetFilters(F({ units: ["HC05"], payers: ["GOV"], type: "OP", month: "2026-07" }), EMPTY_FILTERS), { latest: "2026-08" });
  assert.equal(url.search, "?view=items");
});
