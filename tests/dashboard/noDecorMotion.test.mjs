// The Right-Away Figure Rule (DESIGN.md): no spinning rings, pings, count-ups or bounce easing.
// Since v10 slice 4e the one left is the voice button's busy glyph while a question is turned into
// text (a 16px button state, not a figure; the voice flow is outside v10). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { sources } from "./_sources.mjs";

const DECOR = /animate-spin|animate-ping|\bCountUp\b|cubic-bezier\(0\.34/g;
/** 175 before slice 4a, 171 after it, 70 after 4b–4c, 32 after 4d, 1 after 4e (the voice button). */
const MAX_DECOR = 1;

test("decorative motion never becomes more common", () => {
  const n = sources().reduce((sum, [, t]) => sum + (t.match(DECOR) ?? []).length, 0);
  assert.ok(n <= MAX_DECOR, `${n} spins, pings, count-ups or bounces in src/ (at most ${MAX_DECOR})`);
});

test("Home, Executive overview, Data exports, Admin, Inventory, Procurement, Consumption, Forecasting and the shells have none", () => {
  const moved = /^src\/components\/(?:hcg|admin|portfolio\/(?:executive|exports|home|inventory))\/|^src\/components\/portfolio\/HomeScreen\.tsx$|^src\/app\/\(admin\)\/(?:admin|inventory|procurement)\/|^src\/components\/portfolio\/procurement\/(?:ProcurementOverview|PurchaseValueDetail|MonthlyPurchaseDetail|VarianceDetail|VendorVolumeDetail|PurchaseByLocationDetail|CycleTimeDetail|VendorLeadTimeDetail|FillRateDetail|VendorMarginDetail|ConsumablesDepartments|shared)\.tsx?$|^src\/components\/portfolio\/ledger\/(?:kpipage|kpiSource|StockOutRateDetail|RevenuePerLocationDetail|OpIpRevenueDetail|BillableConsumptionDetail|forecast|forecastLine|cfgChart|listDrawer|billing|summary)\.tsx?$|^src\/components\/portfolio\/(?:forecast|revenue)\/|^src\/components\/portfolio\/(?:SimulatedKpiPage|KpiDrilldown)\.tsx$|^src\/components\/portfolio\/procurement\/(?:ConsumptionOverview|UnitsConsumedDetail|ConsumptionByDeptDetail|ForecastingOverview|consumption)\.tsx?$/;
  for (const [p, t] of sources()) if (moved.test(p)) assert.doesNotMatch(t, DECOR, p);
});

// The Right-Away Figure Rule also bans staggered page-load sequences: a chart is drawn at its
// final value on first paint, and only a data change tweens (ledger/kit `tween`). So no transition
// or animation is delayed by its item's place in a list (`${80 + i * 12}ms`), and nothing waits a
// beat after mount to start a build-in (the retired ledger/kit `useArmed`).
const STAGGER = /(?:transition|animation)[^\n;]*\$\{[^}]*\*[^}]*\}m?s\b/g;

test("nothing builds in one item after another", () => {
  const hits = sources().flatMap(([p, t]) => (t.match(STAGGER) ?? []).map((m) => `${p}: ${m}`));
  assert.deepEqual(hits, [], hits.join("\n"));
  for (const [p, t] of sources()) assert.doesNotMatch(t, /\buseArmed\b/, p);
});

test("a reader who asks for less motion gets no delays either", () => {
  const css = sources().find(([p]) => p === "src/app/globals.css")[1];
  const rule = css.slice(css.indexOf("prefers-reduced-motion: reduce"));
  assert.match(rule, /transition-delay:\s*0s !important/);
  assert.match(rule, /animation-delay:\s*0s !important/);
});
