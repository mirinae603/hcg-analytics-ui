// Consumption & Revenue and Forecasting (v10 slice 4d): the landings on LandingShell, the KPI pages,
// Revenue history, the three forecasts, the simulated and generic KPI pages on the KPI parts; the
// forecast-against-actual chart's layout (ledger/forecastLine); the Counts chip (lib/
// consumptionScope); the billing arithmetic (ledger/billing); one item's forecast rows
// (forecast/shared); the list search and the summary figures. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { forecastLayout, nextChangePct } from "../../src/components/portfolio/ledger/forecastLine.ts";
import { aheadWithTotal, itemChange, itemPoints, pointsOf } from "../../src/components/portfolio/forecast/shared.ts";
import { COUNT_PARAM, DEFAULT_SCOPE, INTERNAL_SCOPE, SCOPE_OPTIONS, needsInternalBaseline, scopeFromSearch, scopeLabel, withScope } from "../../src/lib/consumptionScope.ts";
import { channelsOf, rateOf, scopeCounts, sitesOf, stakesOf } from "../../src/components/portfolio/ledger/billing.ts";
import { lastChangePct, signedPct, signedPts } from "../../src/components/portfolio/procurement/consumption.ts";
import { matching } from "../../src/lib/listSearch.ts";
import { summaryValue } from "../../src/components/portfolio/ledger/summary.ts";

const read = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");
const exists = (p) => existsSync(new URL(`../../src/${p}`, import.meta.url));

const pt = (label, actual, forecast, lower = null, upper = null) => ({ key: label, label, actual, forecast, lower, upper });

test("a forecast leaves from the last month that happened: ink before, dashed coral after, the range opening from today", () => {
  const L = forecastLayout([pt("Jun", 10, 9), pt("Jul", 12, 11), pt("Aug", 14, 13), pt("Sep", null, 15, 12, 18), pt("Oct", null, 16, 12, 20)]);
  assert.equal(L.today, 2);
  assert.deepEqual(L.actual, [[{ i: 0, v: 10 }, { i: 1, v: 12 }, { i: 2, v: 14 }]]);
  assert.deepEqual(L.fitted, [[{ i: 0, v: 9 }, { i: 1, v: 11 }, { i: 2, v: 13 }]], "the model over the months that happened is solid");
  assert.deepEqual(L.ahead, [{ i: 2, v: 14 }, { i: 3, v: 15 }, { i: 4, v: 16 }], "the dashed part starts at today's actual");
  assert.deepEqual(L.band, [{ i: 2, lo: 14, hi: 14 }, { i: 3, lo: 12, hi: 18 }, { i: 4, lo: 12, hi: 20 }]);
  assert.equal(L.max, 20, "the scale reaches the top of the range");
});

test("a month with no figure breaks the actual line; nothing happened yet means no anchor", () => {
  const L = forecastLayout([pt("Jun", 10, null), pt("Jul", null, null), pt("Aug", 12, null)]);
  assert.deepEqual(L.actual, [[{ i: 0, v: 10 }], [{ i: 2, v: 12 }]]);
  assert.deepEqual(L.ahead, [], "no months ahead, no dashed line");
  const none = forecastLayout([pt("Sep", null, 5), pt("Oct", null, 6)]);
  assert.equal(none.today, -1);
  assert.deepEqual(none.ahead, [{ i: 0, v: 5 }, { i: 1, v: 6 }]);
  assert.equal(forecastLayout([]).max, 0);
});

test("next month against last: the first month ahead over the last actual", () => {
  assert.equal(nextChangePct([pt("Aug", 100, null), pt("Sep", null, 110)]).toFixed(1), "10.0");
  assert.equal(nextChangePct([pt("Aug", 0, null), pt("Sep", null, 110)]), null, "no change from nothing");
  assert.equal(nextChangePct([pt("Aug", 100, null)]), null);
});

test("an item's forecast rows: the month from the posting date, actuals above zero, the months ahead with their range and running total", () => {
  const pts = itemPoints([
    { "Posting Date": "07-2026", sales_qty: 820, Sales_Quantity_Forecast: 0 },
    { "Posting Date": "08-2026", sales_qty: 0, Sales_Quantity_Forecast: 0 },
    { "Posting Date": "09-2026", sales_qty: 0, Sales_Quantity_Forecast: 960, Lower_Bound_Sales_Quantity_Forecast: 860, Upper_Bound_Sales_Quantity_Forecast: 1060 },
    { "Posting Date": "10-2026", sales_qty: 0, Sales_Quantity_Forecast: 970, Lower_Bound_Sales_Quantity_Forecast: 870, Upper_Bound_Sales_Quantity_Forecast: 1070 },
  ]);
  assert.deepEqual(pts.map((p) => [p.label, p.actual, p.forecast]), [["Jul", 820, null], ["Aug", null, null], ["Sep", null, 960], ["Oct", null, 970]]);
  assert.deepEqual(aheadWithTotal(pts).map((p) => [p.label, p.cumulative, p.lower, p.upper]), [["Sep", 960, 860, 1060], ["Oct", 1930, 870, 1070]]);
  assert.deepEqual(pointsOf([{ month: "Sep-26", actual: null, forecast: 5, lower: 4, upper: 6, is_forecast: true }]).map((p) => [p.label, p.forecast]), [["Sep-26", 5]]);
});

test("an item's month against its last: a third of the horizon without a next month; a new item has no change", () => {
  assert.equal(itemChange({ forecast: 300, next_mo: 120, last_actual: 100 }, 50), 20);
  assert.equal(itemChange({ forecast: 300, last_actual: 50 }, 50), 100, "300 over three months is 100 a month");
  assert.equal(itemChange({ forecast: 300, next_mo: 120, last_actual: 20 }, 50), null);
});

test("Counts lives in the address bar; the default leaves it clean", () => {
  assert.equal(COUNT_PARAM, "counts");
  assert.equal(DEFAULT_SCOPE, "nonbillable");
  assert.deepEqual(SCOPE_OPTIONS.map((o) => o.label), ["Internal only", "Billed only", "Both"]);
  assert.equal(scopeFromSearch("?counts=billable"), "billable");
  assert.equal(scopeFromSearch("?counts=nonsense"), "nonbillable");
  assert.equal(scopeFromSearch(""), "nonbillable");
  assert.equal(withScope("https://x/kpi/unit-sold-per-sku?type=Drugs", "both").search, "?type=Drugs&counts=both");
  assert.equal(withScope("https://x/kpi/unit-sold-per-sku?counts=both", "nonbillable").search, "");
  assert.equal(scopeLabel("both"), "Both");
});

test("Units consumed sends its internal-only comparison once: on Internal only it is the page's own answer", () => {
  assert.equal(INTERNAL_SCOPE, DEFAULT_SCOPE);
  assert.equal(needsInternalBaseline("nonbillable"), false, "the same request would go twice");
  assert.equal(needsInternalBaseline("billable"), true);
  assert.equal(needsInternalBaseline("both"), true);
  const page = read("components/portfolio/procurement/UnitsConsumedDetail.tsx");
  assert.match(page, /useKpiAnswer<Insights>\(needsInternalBaseline\(counts\.scope\) \? INSIGHTS : null,/, "no second request on the default");
  assert.match(page, /const baseline = needsInternalBaseline\(counts\.scope\) \? internal : answer;/);
});

test("hospitals by billed revenue: largest first, the book rate, what is at stake and the running share", () => {
  const { sites, rev, margin, rate } = sitesOf([
    { hospital: "HC02", revenue: 100, cost: 70 }, { hospital: "HC01", revenue: 300, cost: 150 }, { hospital: "HC03", revenue: 0, cost: 0 },
  ], { HC01: "Unit A" });
  assert.deepEqual(sites.map((s) => s.name), ["Unit A", "HC02"], "named where the list knows the code; a hospital with no revenue is left out");
  assert.equal(rev, 400); assert.equal(margin, 180); assert.equal(rate, 45);
  assert.equal(sites[0].stake, 150 - 300 * 0.45);
  assert.equal(sites[1].stake, 30 - 100 * 0.45, "a site below the book rate has a negative stake");
  assert.deepEqual(sites.map((s) => s.cum), [75, 100]);
  assert.equal(rateOf(0, 0), null);
});

test("inpatient and outpatient: each month's rates and gap, the shares and the book rate", () => {
  const M = channelsOf([
    { patient: "IP", month: "2026-02", revenue: 90, cost: 54 }, { patient: "OP", month: "2026-02", revenue: 10, cost: 7 },
    { patient: "IP", month: "2026-01", revenue: 80, cost: 40 },
  ]);
  assert.deepEqual(M.rows.map((r) => r.month), ["2026-01", "2026-02"], "months in order");
  assert.equal(M.rows[0].opRate, null, "a month with no outpatient revenue has no rate and no gap");
  assert.equal(M.rows[0].gap, null);
  assert.equal(M.rows[1].gap.toFixed(1), "10.0");
  assert.equal(M.ipShare.toFixed(2), "94.44");
  assert.equal(M.bookRate.toFixed(2), (((180 - 101) / 180) * 100).toFixed(2));
});

test("the billable buckets' counts come from the table's facet, or are unknown (never 0)", () => {
  assert.deepEqual(scopeCounts({ facets: [{ field: "scope", values: [{ value: "Both", count: 1230 }, { value: "Internal only", count: "7" }] }] }), { Both: 1230, "Internal only": 7 });
  assert.equal(scopeCounts({ facets: [{ field: "plant", values: [] }] }), null);
  assert.equal(scopeCounts(null), null);
});

test("margin at stake: largest first, and the rest of the revenue as one residual row", () => {
  const rows = stakesOf([{ name: "Unit A", revenue: 600, margin: 300, margin_pct: 50 }, { name: "Unit B", revenue: 200, margin: 40, margin_pct: 20 }],
    { revenue: 1000, margin: 400, margin_pct: 40 }, 5, "hospitals");
  assert.deepEqual(rows.map((r) => [r.name, r.at_stake, r.resid]), [["Unit A", 60, false], ["All other hospitals (3)", -20, true], ["Unit B", -40, false]]);
  assert.equal(stakesOf([{ name: "Unit A", revenue: 1000, margin: 400, margin_pct: 40 }], { revenue: 1000, margin: 400, margin_pct: 40 }, 1, "hospitals").length, 1, "no residual when the list is the whole");
});

test("changes and points are signed with a real minus", () => {
  assert.equal(signedPct(4.24), "+4.2%");
  assert.equal(signedPct(-6.8), "−6.8%");
  assert.equal(signedPts(-2.05), "−2.0 pts");
  assert.equal(lastChangePct([100, 110]).toFixed(1), "10.0");
  assert.equal(lastChangePct([0, 110]), 0);
  assert.equal(lastChangePct([5]), 0);
});

test("a list's search: any case, name or code; everything for an empty query", () => {
  const rows = [{ n: "Item 100234", c: "100234" }, { n: "Gloves", c: "300111" }];
  assert.deepEqual(matching(rows, " gLoV ", (r) => `${r.n} ${r.c}`).map((r) => r.c), ["300111"]);
  assert.deepEqual(matching(rows, "100234", (r) => `${r.n} ${r.c}`).length, 1);
  assert.equal(matching(rows, "", (r) => r.n).length, 2);
});

test("a summary figure reads its aggregate, a count its distinct values, the sum when the aggregate is absent", () => {
  const s = { qty: { sum: 9, mean: 3 }, material_id: { distinct: 4, count: 12 }, fill: { sum: 5 }, row_count: 7 };
  assert.equal(summaryValue(s, "qty", "mean"), 3);
  assert.equal(summaryValue(s, "material_id", "count"), 4);
  assert.equal(summaryValue(s, "fill", "median"), 5);
  assert.equal(summaryValue(s, "missing", "sum"), 0);
});

const LANDINGS = { "components/portfolio/procurement/ConsumptionOverview.tsx": "consumption", "components/portfolio/procurement/ForecastingOverview.tsx": "forecasting" };
const KPI_PAGES = {
  "unit-sold-per-sku": "procurement/UnitsConsumedDetail", "consumption-by-department": "procurement/ConsumptionByDeptDetail",
  "revenue-per-location": "ledger/RevenuePerLocationDetail", "op-ip-revenue": "ledger/OpIpRevenueDetail", "billable-consumption": "ledger/BillableConsumptionDetail",
};
const FORECASTS = ["forecast/DemandForecastDetail", "forecast/CashflowForecastDetail", "forecast/ReplenishmentRiskDetail"];
const file = (p) => `components/portfolio/${p}.tsx`;
const MOVED = [
  ...Object.keys(LANDINGS), ...Object.values(KPI_PAGES).map(file), ...FORECASTS.map(file),
  file("revenue/RevenueMarginDetail"), file("SimulatedKpiPage"), file("KpiDrilldown"),
  file("forecast/ItemForecast"), file("forecast/ItemPicker"), file("ledger/forecast"), file("ledger/cfgChart"), file("ledger/listDrawer"),
];

test("the landings are one screen of charts on LandingShell, titled as the menu, with the simulated KPI chipped", () => {
  for (const [p, key] of Object.entries(LANDINGS)) {
    const s = read(p);
    assert.match(s, new RegExp(`const TITLE = PAGE_NAMES\\.${key};`), p);
    assert.match(s, /<LandingShell title=\{TITLE\}/, p);
    assert.match(s, /<SimulatedPanel portfolio=/, `${p} shows its simulated KPI`);
    assert.match(s, /filters=\{\{ controls: \[type\.control\]/, `${p} offers the material type in its strip`);
    assert.doesNotMatch(s, /GlassKpiCard|GaugeCard|BrandPanel|DonutCard|opacity:\s*0\.6|saturate|#6d5efc/, `${p} has no glass tile, gauge, brand card or violet, and dims nothing`);
  }
});

test("the KPI pages, Revenue history and the forecasts are KPI pages on the shared parts", () => {
  const router = read("app/(admin)/kpi/[key]/KpiKeyClient.tsx");
  for (const [key, p] of Object.entries(KPI_PAGES)) {
    assert.match(router, new RegExp(`"${key}":\\s*dynamic\\(\\s*\\(\\)\\s*=>\\s*import\\("@/components/portfolio/${p}"\\)`), `/kpi/${key} opens ${p}`);
    assert.match(read(file(p)), new RegExp(`<KpiPage kpiKey="${key}"`), `${p} is a KpiPage for ${key}`);
  }
  for (const p of FORECASTS) assert.match(read(file(p)), /<KpiPage title=\{TITLE\}/, `${p} is titled as the menu`);
  assert.match(read(file("revenue/RevenueMarginDetail")), /<KpiShell title=\{TITLE\}[^>]*hospital=\{false\}/, "Revenue history is network-wide: no hospital chip");
  for (const p of ["ledger/RevenuePerLocationDetail", "ledger/OpIpRevenueDetail", "ledger/BillableConsumptionDetail"]) {
    const s = read(file(p));
    assert.match(s, /hospital=\{false\}/, `${p}: the billing tables are network-wide, so no hospital chip`);
    assert.match(s, /byHospital: false/, `${p} sends no Plant`);
  }
});

test("every moved page fails visibly, uses the tokens and none of the old furniture", () => {
  const OLD = /PageBreadcrumb|PageShell|HeroShell|CountUp|useDrillBind|useCardCategory|ScopeToggle|ApexKpiChart|react-apexcharts|blur-3xl|textShadow|Poppins|\.catch\(\(\) => setData\(null\)\)|useMount|animate-spin|style jsx/;
  const OWN = /^\s*(?:export\s+)?const\s+(?:PAGE|MIST|BG|INK|SUB|MUT|CARD|FONT|SH)\s*=/m;
  for (const p of MOVED) {
    const s = read(p);
    assert.doesNotMatch(s, OLD, `${p} keeps no old page furniture`);
    assert.doesNotMatch(s, OWN, `${p} defines no canvas or ink of its own`);
    assert.doesNotMatch(s, /#[0-9a-fA-F]{3,8}\b/, `${p} takes its colours from the tokens`);
    assert.doesNotMatch(s, /text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]|fontSize:\s*(?:[0-9]|10)(?:\.\d+)?\b/, `${p} prints nothing under 11px`);
  }
  for (const p of [...Object.keys(LANDINGS), ...Object.values(KPI_PAGES).map(file), ...FORECASTS.map(file), file("revenue/RevenueMarginDetail"), file("KpiDrilldown")]) {
    assert.match(read(p), /useKpiAnswer|useFetchState/, `${p} reads its answers as FetchStates (a failure is a notice with Try again)`);
  }
});

test("forecast against actual is drawn in the kit: ink actuals, the coral edge forecast, dashed beyond today, the reliability in the (i)", () => {
  const chart = read("components/portfolio/ledger/forecast.tsx");
  assert.match(chart, /stroke=\{INK\}/);
  assert.match(chart, /const MODEL = EDGE\.coral;/);
  assert.match(chart, /stroke=\{MODEL\} strokeWidth=\{2\} strokeDasharray="5 4"/);
  for (const p of ["forecast/DemandForecastDetail", "forecast/CashflowForecastDetail", "procurement/ForecastingOverview"]) {
    const s = read(file(p));
    assert.match(s, /<ForecastLine /, `${p} draws the forecast line`);
    assert.match(s, /Reliability/, `${p} says how reliable the forecast is in its (i)`);
  }
});

test("a simulated page says so once: one notice, no chip repeated on its panels (The Say It Once Rule)", () => {
  const s = read(file("SimulatedKpiPage"));
  assert.match(s, /<KpiShell title=\{title\} hospital=\{false\}/);
  assert.match(s, /\n\s+simulated=\{<>/, "KpiShell's one SimulatedNotice says what is real and what is modelled");
  assert.doesNotMatch(s, /<SimulatedChip|simulated · representative/, "every panel is simulated and the notice says so: no panel repeats it");
  // Among real panels on a landing, the simulated one keeps its chip.
  assert.match(read("components/portfolio/ledger/kpipage.tsx"), /export function SimulatedPanel[\s\S]*<SimulatedChip/);
  assert.match(s, /<CfgChart /);
  assert.doesNotMatch(s, /opacity:\s*0\.\d|saturate/);
});

test("the retired pieces are gone", () => {
  for (const p of [
    "components/portfolio/ApexKpiChart.tsx", "components/portfolio/DrillTooltip.tsx", "components/portfolio/useDrillBind.tsx", "components/portfolio/ScopeToggle.tsx",
    "components/portfolio/kit.tsx", "components/portfolio/inventory/InventoryGlassKpiCard.tsx", "components/portfolio/inventory/kpiChartFetch.ts",
    "components/portfolio/inventory/MiniSparkChart.tsx", "lib/simKpiVisual.tsx", "lib/drillSelfCheck.ts",
  ]) assert.equal(exists(p), false, `${p} is deleted`);
  assert.doesNotMatch(read("components/portfolio/ledger/kit.tsx"), /export function (?:PageShell|HeroShell)|GRAPHITE|JADE|BRASS|\bCLAY\b/, "the pre-warm hues and the old page shell left the kit");
});
