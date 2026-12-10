// The main menu (src/layout/sidebarNav.ts): its structure, which entry is the page on screen, and
// the state it remembers. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_SIDEBAR_STATE, SIDEBAR_STORAGE_KEY, activeTrail, buildMenu, isActive, parseSidebarState,
} from "../../src/layout/sidebarNav.ts";
import { byPortfolio, PORTFOLIOS } from "../../src/lib/kpiRegistry.ts";

const menu = buildMenu({ isAdmin: false, revenueHistoryName: "Revenue history (Dec–May)" });
const flat = (m) => m.flatMap((g) => g.items.flatMap((i) => [i, ...(i.children ?? [])]));

test("group one is the Compliance Dashboard: three dashboards and their tabs, exactly", () => {
  const [g] = menu;
  assert.equal(g.key, "compliance");
  assert.equal(g.label, "Compliance Dashboard");
  assert.deepEqual(g.items.map((i) => [i.name, i.href, (i.children ?? []).map((c) => `${c.name} ${c.href}`)]), [
    ["Formulary Compliance", "/formulary", [
      "Overview /formulary", "Consumption /formulary?view=consumption", "MNC products /formulary?view=mnc",
      "Doctors /formulary?view=doctors", "Items /formulary?view=items", "Scheme brands /formulary?view=scheme",
      "Brand rules /formulary?view=rules",
    ]],
    ["Spend Analysis", "/spend", [
      "Summary /spend", "Scheme brands /spend?section=scheme", "Cash & TPA margin /spend?section=cash",
      "Out of formulary /spend?section=oof", "Prices /spend?section=prices", "Generic vs branded /spend?section=generic",
      "Duplicate molecules /spend?section=duplicates",
    ]],
    ["IP & OP Revenue", "/revenue", ["Overview /revenue", "Items /revenue?view=items", "Molecule margin /revenue?view=molecules"]],
  ]);
  assert.equal(menu[1].key, "other");
  assert.equal(menu[1].label, "Other analytics");
});

/** Every page route of the app: its (admin) folders holding a page.tsx, less the template's UI
 *  demos and the KPI route (listed by key below). */
function appRoutes(dir = "src/app/(admin)", base = "") {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (name === "(ui-elements)" || name === "kpi") continue;
    const seg = name.startsWith("(") ? base : `${base}/${name}`;
    if (readdirSync(p).includes("page.tsx")) out.push(seg || "/");
    out.push(...appRoutes(p, seg));
  }
  return out;
}

test("every page of the app is in the menu, so nothing is lost", () => {
  const admin = buildMenu({ isAdmin: true, revenueHistoryName: "Revenue history" });
  const hrefs = new Set(flat(admin).map((i) => i.href.split("?")[0]));
  const routes = ["/", ...appRoutes()];
  // Forecasting's KPIs are delivered as its three merged pages (listed as app routes above).
  const kpis = PORTFOLIOS.filter((p) => p.key !== "forecasting").flatMap((p) => byPortfolio(p.key)).map((k) => `/kpi/${k.key}`);
  assert.ok(kpis.length > 20);
  for (const r of [...routes, ...kpis]) assert.ok(hrefs.has(r), `${r} is in the menu`);
});

test("Admin is listed for admins only; the older revenue page carries its months", () => {
  assert.ok(!flat(menu).some((i) => i.href === "/admin"));
  assert.ok(flat(buildMenu({ isAdmin: true, revenueHistoryName: "x" })).some((i) => i.href === "/admin"));
  assert.ok(flat(menu).some((i) => i.href === "/revenueMargin" && i.name === "Revenue history (Dec–May)"));
});

test("a tab entry is the page when its query matches; the first tab when no sibling's does", () => {
  const formulary = menu[0].items[0].children.map((c) => c.href);
  assert.equal(isActive("/formulary?view=items", "/formulary", "?view=items&month=2026-08"), true);
  assert.equal(isActive("/formulary?view=items", "/formulary/", "?view=doctors"), false);
  assert.equal(isActive("/formulary", "/formulary", "", formulary), true);
  assert.equal(isActive("/formulary", "/formulary", "?view=items", formulary), false);
  assert.equal(isActive("/formulary", "/formulary", "?view=pan&unit=HC05", formulary), true, "a tab that no longer exists opens the Overview");
  const spend = menu[0].items[1].children.map((c) => c.href);
  assert.equal(isActive("/spend", "/spend", "?section=cash&view=items", spend), false);
  assert.equal(isActive("/spend?section=cash", "/spend", "?section=cash&view=items", spend), true);
  assert.equal(isActive("/", "/executive", ""), false);
});

test("the trail names the group, the dashboard and the tab on screen", () => {
  assert.deepEqual(activeTrail(menu, "/formulary", "?view=scheme"), { group: "compliance", item: "/formulary", leaf: "/formulary?view=scheme" });
  assert.deepEqual(activeTrail(menu, "/spend", ""), { group: "compliance", item: "/spend", leaf: "/spend" });
  assert.deepEqual(activeTrail(menu, "/revenue", "?view=items&unit=HC05"), { group: "compliance", item: "/revenue", leaf: "/revenue?view=items" });
  // The two views added 09-12: Duplicate molecules (Spend) and Molecule margin (Revenue).
  assert.deepEqual(activeTrail(menu, "/spend", "?section=duplicates&month=2026-08"), { group: "compliance", item: "/spend", leaf: "/spend?section=duplicates" });
  assert.deepEqual(activeTrail(menu, "/revenue", "?view=molecules"), { group: "compliance", item: "/revenue", leaf: "/revenue?view=molecules" });
  assert.deepEqual(activeTrail(menu, "/executive", ""), { group: "other", item: "/executive" });
  assert.deepEqual(activeTrail(menu, "/inventory", ""), { group: "other", item: "/inventory" });
  assert.deepEqual(activeTrail(menu, "/kpi/near-expiry", ""), { group: "other", item: "/inventory", leaf: "/kpi/near-expiry" });
  assert.deepEqual(activeTrail(menu, "/revenueMargin", ""), { group: "other", item: "/consumption", leaf: "/revenueMargin" });
  assert.deepEqual(activeTrail(menu, "/signin", ""), {});
});

test("the remembered state is read safely, whatever storage holds", () => {
  assert.equal(SIDEBAR_STORAGE_KEY, "hcg.sidebar.v1");
  assert.deepEqual(DEFAULT_SIDEBAR_STATE, { collapsed: false, open: ["compliance"] });
  assert.deepEqual(parseSidebarState(null), DEFAULT_SIDEBAR_STATE);
  assert.deepEqual(parseSidebarState("not json"), DEFAULT_SIDEBAR_STATE);
  assert.deepEqual(parseSidebarState("[1,2]"), DEFAULT_SIDEBAR_STATE);
  assert.deepEqual(parseSidebarState('{"isExpanded":true}'), DEFAULT_SIDEBAR_STATE, "an older shape");
  assert.deepEqual(parseSidebarState('{"collapsed":"yes","open":[]}'), DEFAULT_SIDEBAR_STATE);
  assert.deepEqual(parseSidebarState('{"collapsed":true,"open":["other","/spend","/spend"]}'), { collapsed: true, open: ["other", "/spend"] });
});
