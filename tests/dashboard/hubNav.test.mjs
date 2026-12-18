// Home's index of every screen (src/layout/hubNav.ts, DESIGN.md "Home"), which "Find a screen"
// searches: it holds exactly the menu's entries and their simulated previews, grouped as the menu
// groups them, every KPI page the app exports (bar Forecasting's own, folded into Replenishment);
// the search keeps a card whose head matches, or the children that match; a child's purpose
// shows only when it adds words. (The cards themselves: tests/dashboard/homeCards.)
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { buildMenu } from "../../src/layout/sidebarNav.ts";
import { filterHub, hubGroups, normalise, purposeOf, screensIn } from "../../src/layout/hubNav.ts";
import { KPIS, SIMULATED_KPIS, byPortfolio } from "../../src/lib/kpiRegistry.ts";

const menuFor = (isAdmin) => buildMenu({ isAdmin, revenueHistoryName: "Revenue history (Dec–May)" });
const entries = (groups) => groups.flatMap((g) => g.cards.flatMap((c) => [c.item, ...c.children])).map((e) => `${e.href} ${e.name}`);
const menuEntries = (menu) => menu.flatMap((g) => g.items.flatMap((i) => [i, ...(i.children ?? []), ...(i.previews ?? [])])).filter((e) => e.href !== "/").map((e) => `${e.href} ${e.name}`);

for (const isAdmin of [true, false]) {
  test(`the hub lists every menu entry but Home, and the previews, in menu order (${isAdmin ? "admin" : "member"})`, () => {
    const menu = menuFor(isAdmin);
    const groups = hubGroups(menu);
    assert.deepEqual(entries(groups), menuEntries(menu));
    assert.deepEqual(groups.map((g) => g.label), menu.map((g) => g.label));
    assert.equal(screensIn(groups.flatMap((g) => g.cards)), isAdmin ? 64 : 63);
    assert.equal(filterHub(groups, "").total, isAdmin ? 64 : 63);
  });
}

test("Admin is on the hub for admins only", () => {
  const has = (isAdmin) => entries(hubGroups(menuFor(isAdmin))).some((e) => e.startsWith("/admin "));
  assert.equal(has(true), true);
  assert.equal(has(false), false);
});

const groups = hubGroups(menuFor(true));
const shown = (q) => filterHub(groups, q).groups.flatMap((g) => g.cards.map((c) => [c.item.name, c.children.map((k) => k.name)]));

test("a search for a tab keeps only that tab, under its dashboard", () => {
  // "Brand rules" says doctors in its purpose (its breaches by doctor), which the search reads too.
  assert.deepEqual(shown("doctors"), [["Formulary Compliance", ["Doctors", "Brand rules"]]]);
  assert.deepEqual(shown("doctors formulary spend"), [["Formulary Compliance", ["Doctors"]]]);
  assert.deepEqual(shown("near expiry"), [["Inventory", ["Near Expiry"]]]);
  assert.deepEqual(shown("price"), [["Spend Analysis", ["Prices"]]]);
  assert.equal(filterHub(groups, "near expiry").shown, 2, "the head and the page");
});

test("a head that matches keeps all its children; nothing matching empties the hub; no words keep all", () => {
  const inv = shown("inventory");
  assert.equal(inv[0][0], "Inventory");
  assert.equal(inv[0][1].length, 14, "its 13 KPI pages and its simulated Holding Cost");
  const none = filterHub(groups, "xyz");
  assert.deepEqual([none.groups, none.shown, none.total], [[], 0, 64]);
  assert.equal(filterHub(groups, "   ").shown, 64);
  assert.deepEqual(shown("SPEND  & generic").map(([n]) => n), ["Spend Analysis"], "case, spaces and & do not matter");
  assert.equal(shown("purchase prices")[0][1].length, 7, "a head matched by its purpose alone keeps its children");
});

test("every KPI page the app exports is on the hub; Forecasting's own fold into Replenishment", () => {
  const hrefs = new Set(entries(hubGroups(menuFor(false))).map((e) => e.split(" ")[0]));
  const folded = new Set(byPortfolio("forecasting").map((k) => k.key));
  for (const k of [...KPIS, ...SIMULATED_KPIS]) {
    if (folded.has(k.key)) assert.ok(!hrefs.has(`/kpi/${k.key}`), `${k.key} is folded, not listed`);
    else assert.ok(hrefs.has(`/kpi/${k.key}`), `/kpi/${k.key} is on the hub`);
  }
  const replenish = menuFor(false).flatMap((g) => g.items).find((i) => i.href === "/forecasting").children.find((c) => c.href === "/stockReplenishmentForecast");
  assert.match(replenish.title, /Stock Radar · Aging Risk/, "the page that carries them says so");
});

test("simulated pages are on the hub, tagged and under their portfolio, but not in the menu", () => {
  const menu = menuFor(true);
  const kids = menu.flatMap((g) => g.items.flatMap((i) => i.children ?? []));
  assert.ok(kids.every((k) => !k.simulated), "the menu's children are real pages");
  const sims = hubGroups(menu).flatMap((g) => g.cards.flatMap((c) => c.children.filter((k) => k.simulated).map((k) => [c.item.href, k.href])));
  assert.deepEqual(sims.map(([, h]) => h).sort(), SIMULATED_KPIS.map((k) => `/kpi/${k.key}`).sort());
  for (const [parent, href] of sims) {
    const key = href.slice("/kpi/".length);
    assert.equal(parent, `/${SIMULATED_KPIS.find((k) => k.key === key).portfolio}`);
  }
  assert.deepEqual(shown("sla"), [["Procurement", ["Vendor SLA"]]]);
  assert.deepEqual(shown("simulated").flatMap(([, k]) => k).sort(), SIMULATED_KPIS.map((k) => k.short).sort(), "the tag is searchable");
});

test("the query is normalised: case, accents, & and spaces", () => {
  assert.equal(normalise("  Cash  &  TPA  "), "cash and tpa");
  assert.equal(normalise("Café"), "cafe");
  assert.equal(normalise("Near-Expiry"), "near expiry");
});

test("a child's purpose shows only when it adds words", () => {
  assert.equal(purposeOf({ name: "Stock Value", title: "Current Stock Value" }), null);
  assert.equal(purposeOf({ name: "Fill Rate", title: "Fill Rate" }), null);
  assert.equal(purposeOf({ name: "Days on Hand", title: "Days of Inventory on Hand" }), "Days of Inventory on Hand");
  assert.equal(purposeOf({ name: "Doctors", title: "Out-of-formulary spend by doctor" }), "Out-of-formulary spend by doctor");
  assert.equal(purposeOf({ name: "Overview" }), null);
  assert.equal(purposeOf({ name: "Near Expiry", title: "Near-Expiry Inventory" }), null);
});
