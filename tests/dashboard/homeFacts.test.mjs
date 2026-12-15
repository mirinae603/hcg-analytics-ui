// Home's words about the data (src/components/portfolio/home/facts): every source's months and the
// page bar's facts, from GET /meta/windows (the cards' periods: tests/dashboard/homeCards). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { barFacts, overallSpan, sourceLines, spanText } from "../../src/components/portfolio/home/facts.ts";

const win = (from, to, months) => ({ from, to, months, gaps: [] });
const W = {
  inventory_snapshot: "2026-08-31",
  windows: {
    sales: win("2026-06", "2026-08", 3), purchases: win("2025-12", "2026-08", 9), grn: win("2025-12", "2026-08", 9),
    po: null, consumption: win("2025-12", "2026-07", 8), consumption_to_snapshot: null, legacy_sales: null,
  },
  skus_total: 12480, skus_in_stock: 9310, stock_value: 60.47e7, hospitals: 6, about: {}, data_as_of: "2026-09-04T06:30:00Z",
};

test("a span is said short: one year once, both years when they differ, one month alone", () => {
  assert.equal(spanText(W.windows.sales), "Jun–Aug 2026");
  assert.equal(spanText(W.windows.purchases), "Dec 2025 – Aug 2026");
  assert.equal(spanText(win("2026-08", "2026-08", 1)), "Aug 2026");
  assert.equal(spanText(null), null);
});

test("every source together runs from the first month any holds to the last", () => {
  assert.deepEqual(overallSpan(W), { from: "2025-12", to: "2026-08" });
  assert.equal(overallSpan(null), null);
});

test("the (i) lists each built source's window in words, and leaves out what is not built", () => {
  const lines = sourceLines(W);
  assert.equal(lines[0], "HIS pharmacy sales: Jun 2026 – Aug 2026, 3 months");
  assert.ok(!lines.some((l) => l.startsWith("Purchase orders")), "purchase orders are not built");
  assert.deepEqual(sourceLines(null), []);
});

test("the bar says the hospitals and the live months; nothing while the windows load", () => {
  assert.deepEqual(barFacts(W, 6), ["6 hospitals", "live data Dec 2025 – Aug 2026"]);
  assert.deepEqual(barFacts(null, 1), ["1 hospital"]);
  assert.deepEqual(barFacts(null, null), []);
});
