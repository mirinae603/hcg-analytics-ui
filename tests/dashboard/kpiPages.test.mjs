// The Inventory and Procurement pages (v10 slices 4b–4c): the two landings on LandingShell and their
// 22 KPI pages on the KPI page parts (ledger/kpipage), the material-type chip they share
// (lib/categoryChoice, hooks/useMaterialType) and the source words in their title bars
// (ledger/kpiSource). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { kpiSourceLine } from "../../src/components/portfolio/ledger/kpiSource.ts";
import { ALL_TYPES, TYPE_PARAM, offeredTypes, typeChoices, typeFromSearch, typeHasNoData, withType } from "../../src/lib/categoryChoice.ts";

const read = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");
const exists = (p) => existsSync(new URL(`../../src/${p}`, import.meta.url));

/** The KPI pages each slice moved, by registry key: the menu opens /kpi/<key>. */
const INVENTORY = {
  "current-stock-value": "inventory/StockValueDetail", "inventory-aging": "inventory/InventoryAgingDetail",
  "days-on-hand": "inventory/DaysOnHandDetail", "stock-change": "inventory/StockChangeDetail",
  "aging-distribution": "inventory/AgingDistributionDetail", "inventory-health-score": "inventory/HealthScoreDetail",
  "non-moving-inventory": "inventory/NonMovingDetail", "inventory-risk": "inventory/RiskDetail",
  "stock-out-rate": "ledger/StockOutRateDetail", "near-expiry": "inventory/NearExpiryDetail",
  "wastage-rate": "inventory/WastageRateDetail", "inventory-turnover-ratio": "inventory/TurnoverDetail",
  "inventory-valuation": "inventory/ValuationDetail",
};
const PROCUREMENT = {
  "purchase-value": "procurement/PurchaseValueDetail", "monthly-purchase-value": "procurement/MonthlyPurchaseDetail",
  "procurement-variance": "procurement/VarianceDetail", "vendor-volume-contribution": "procurement/VendorVolumeDetail",
  "purchase-by-location": "procurement/PurchaseByLocationDetail", "procurement-cycle-time": "procurement/CycleTimeDetail",
  "vendor-lead-time": "procurement/VendorLeadTimeDetail", "fill-rate": "procurement/FillRateDetail",
  "vendor-volume-vs-margin": "procurement/VendorMarginDetail",
};
const PAGES = { ...INVENTORY, ...PROCUREMENT };
const file = (p) => `components/portfolio/${p}.tsx`;
const LANDINGS = ["components/portfolio/inventory/InventoryOverview.tsx", "components/portfolio/procurement/ProcurementOverview.tsx"];
const MOVED = [...Object.values(PAGES).map(file), ...LANDINGS, "components/portfolio/procurement/ConsumablesDepartments.tsx"];

const WINDOWS = {
  inventory_snapshot: "2026-08-31",
  windows: { po: { from: "2025-12", to: "2026-08", months: 9, gaps: [] }, grn: null },
  skus_total: null, skus_in_stock: null, stock_value: null, hospitals: null, about: {}, data_as_of: "2026-09-04T06:30:00Z",
};

test("the title bar names the stock count and its date, or a source's months, then the data's date", () => {
  assert.deepEqual(kpiSourceLine({ kind: "stock" }, WINDOWS), { source: "Stock count 31 Aug 2026", asOf: "04-Sep-26" });
  assert.deepEqual(kpiSourceLine({ kind: "window", key: "po", label: "Purchase orders" }, WINDOWS),
    { source: "Purchase orders Dec 2025 – Aug 2026, 9 months", asOf: "04-Sep-26" });
  assert.deepEqual(kpiSourceLine({ kind: "window", key: "grn", label: "Goods receipts" }, WINDOWS), { source: "Goods receipts", asOf: "04-Sep-26" },
    "a source not built yet is named without months");
  assert.deepEqual(kpiSourceLine({ kind: "stock" }, null), { source: null, asOf: null }, "nothing is guessed while the windows load");
});

const OPTIONS = [
  { key: "All", name: "All categories", value: 100, skus: 10, share_pct: 100 },
  { key: "Onco Drugs", name: "Onco Drugs", value: 40, skus: 4, share_pct: 40, coverage: { stock_value: 40, consumption_cost: 0.1, has_stock: true, has_consumption: false } },
  { key: "Unclassified", name: "Unclassified", value: 0, skus: 0, share_pct: 0, coverage: { stock_value: 0, consumption_cost: 9, has_stock: false, has_consumption: true } },
];

test("a material type is offered where it holds anything of the page's figures", () => {
  assert.deepEqual(offeredTypes(OPTIONS, "stock").map((o) => o.key), ["Onco Drugs"], "the whole-portfolio row and a type with ₹0 of stock are not offered on stock");
  assert.deepEqual(offeredTypes(OPTIONS, "consumption").map((o) => o.key), ["Onco Drugs", "Unclassified"]);
  assert.deepEqual(offeredTypes(OPTIONS, "procurement").map((o) => o.key), ["Onco Drugs", "Unclassified"], "procurement measures its own spend, never stock");
  assert.equal(typeHasNoData(OPTIONS[1], "consumption"), true);
  assert.equal(typeHasNoData(OPTIONS[1], "procurement"), false);
  assert.deepEqual(typeChoices(OPTIONS, "consumption"), [ALL_TYPES, { key: "Onco Drugs", label: "Onco Drugs (no data)" }, { key: "Unclassified", label: "Unclassified" }],
    "a type with next to nothing is still offered, said so in its label");
});

test("the type lives in the address bar, and a link with a type not on offer shows every type", () => {
  assert.equal(TYPE_PARAM, "type");
  assert.equal(typeFromSearch("?type=Onco+Drugs"), "Onco Drugs", "kept while the list loads");
  assert.equal(typeFromSearch("?type=Onco+Drugs", [{ key: "Onco Drugs" }]), "Onco Drugs");
  assert.equal(typeFromSearch("?type=Nonsense", [{ key: "Onco Drugs" }]), "");
  assert.equal(typeFromSearch(""), "");
  assert.equal(withType("https://x/kpi/near-expiry?a=1", "Lab").search, "?a=1&type=Lab");
  assert.equal(withType("https://x/kpi/near-expiry?a=1&type=Lab", "").search, "?a=1");
});

test("the menu opens each KPI page on its own page, titled with the menu's name", () => {
  const router = read("app/(admin)/kpi/[key]/KpiKeyClient.tsx");
  for (const [key, p] of Object.entries(PAGES)) {
    assert.match(router, new RegExp(`"${key}":\\s*dynamic\\(\\s*\\(\\)\\s*=>\\s*import\\("@/components/portfolio/${p}"\\)`), `/kpi/${key} opens ${p}`);
    assert.match(read(file(p)), new RegExp(`<KpiPage kpiKey="${key}"`), `${p} is a KpiPage for ${key} (its title is the registry's short name, the menu's)`);
  }
  const kpi = read("components/portfolio/ledger/kpipage.tsx");
  assert.match(kpi, /const title = kpi\?\.short \?\? named \?\? kpiKey \?\? "";/);
  assert.match(kpi, /<KpiShell title=\{title\}/);
});

test("the landings are one screen of charts on LandingShell, with the simulated KPIs chipped at full colour", () => {
  for (const p of LANDINGS) {
    const s = read(p);
    assert.match(s, /<LandingShell title=\{TITLE\}/, p);
    assert.match(s, /<SimulatedPanel portfolio=/, `${p} shows its simulated KPIs`);
    assert.match(s, /filters=\{\{ controls: \[type\.control\]/, `${p} offers the material type in its strip`);
    assert.doesNotMatch(s, /GlassKpiCard|GaugeCard|BrandPanel|DonutCard|opacity:\s*0\.6|saturate/, `${p} has no glass tile, gauge or brand card, and dims nothing`);
  }
  const kpi = read("components/portfolio/ledger/kpipage.tsx");
  assert.match(kpi, /<SimulatedChip \/>/, "each simulated KPI carries the chip");
  assert.equal(read("app/(admin)/inventory/page.tsx").includes("<InventoryOverview />"), true);
  assert.equal(read("app/(admin)/procurement/page.tsx").includes("<ProcurementOverview />"), true);
});

test("every moved page fails visibly, uses the design tokens and none of the old page furniture", () => {
  const OLD = /PageBreadcrumb|ProcShell|ProcHero|CountUp|useDrillBind|DrillTooltip|blur-3xl|textShadow|Outfit|Poppins|\.catch\(\(\) => setData\(null\)\)|useMount/;
  const OWN = /^\s*(?:export\s+)?const\s+(?:PAGE|MIST|BG|INK|SUB|SUBTLE|MUT|FONT|CARD_SH|PANEL_SHADOW)\s*=/m;
  const HEX = /#[0-9a-fA-F]{6}\b/;
  for (const p of MOVED) {
    const s = read(p);
    assert.doesNotMatch(s, OLD, `${p} keeps no old page furniture`);
    assert.doesNotMatch(s, OWN, `${p} defines no canvas or ink of its own`);
    assert.doesNotMatch(s, HEX, `${p} takes its colours from the tokens`);
    assert.doesNotMatch(s, /text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]/, `${p} prints nothing under 12px`);
  }
  for (const p of Object.values(PAGES)) assert.match(read(file(p)), /useKpiAnswer|useFetchState/, `${p} reads its answer as a FetchState (a failure is a notice with Try again)`);
  const kpi = read("components/portfolio/ledger/kpipage.tsx");
  assert.match(kpi, /<ErrorState what=\{what\} status=\{answer\.error\.status\} message=\{answer\.error\.message\} onRetry=\{answer\.retry\} \/>/);
});

test("the retired furniture is gone", () => {
  assert.equal(exists("components/ecommerce/AnalyticsHomeScreenCards/analyticsHomeScreenCard.tsx"), false);
  assert.equal(exists("components/portfolio/procurement/parts.tsx"), false);
  assert.equal(exists("components/portfolio/procurement/ExecCards.tsx"), false, "the gauge, brand and donut cards went with the last landings that drew them (4d)");
});

test("the category control is the strip's chip, in the tokens", () => {
  const s = read("components/common/CardCategoryFilter.tsx");
  assert.doesNotMatch(s, /useCardCategory|useCardScope|CategoryChip|#[0-9a-fA-F]{6}/, "the per-card chip is retired (4d): the Type chip is the strip's");
  assert.match(s, /export function useCategoryOptions\(\)/);
  const hook = read("hooks/useMaterialType.ts");
  assert.match(hook, /label: "Type"/);
  assert.match(hook, /replaceUrl\(withType\(window\.location\.href, t\)\)/, "the type is kept in the address bar");
});

// The Sentence Case Rule on the Other analytics pages, as on the dashboards: a table head or a
// figure's label capitalises its first word and its acronyms only ("Stock qty", "Selling price
// (MRP)", "GR lines"). And a page's title is its menu name, so that name is words, not a code.
test("table heads and figure labels are sentence case; menu names are not abbreviations", () => {
  const files = ["lib/kpiRegistry.ts", "lib/simulatedKpi.ts", "components/portfolio/inventory/DaysOnHandDetail.tsx",
    "components/portfolio/procurement/VendorMarginDetail.tsx", "components/portfolio/inventory/NearExpiryDetail.tsx"];
  const titled = /^[A-Za-z][\w%]*(?:[\s-]+\S+)*?[\s-]\(?[A-Z][a-z]/;
  for (const f of files) {
    const bad = [...read(f).matchAll(/\blabel: "([^"]+)"/g)].map((m) => m[1]).filter((l) => titled.test(l));
    assert.deepEqual(bad, [], `${f}: Title Case labels`);
  }
  const shorts = [...read("lib/kpiRegistry.ts").matchAll(/\bshort: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(shorts.length > 30);
  for (const s of shorts) {
    assert.doesNotMatch(s, /\.$/, `${s}: a cut word`);
    assert.doesNotMatch(s, /^[A-Z]{2,}$/, `${s}: a bare abbreviation`);
  }
  assert.ok(shorts.includes("Days on Hand") && shorts.includes("Aging Distribution") && shorts.includes("Revenue by Location"));
});
