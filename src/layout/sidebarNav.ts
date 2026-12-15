// The main menu's structure, as data: two groups, HCG's Compliance Dashboard (its three dashboards,
// each with its own tabs as sub-items) and every other page of the app, so nothing that was in the
// old icon rail is lost. Which entry is open, which is the page on screen (the dashboards' tabs
// live in ?view= / ?section=, so a query decides it), and how the menu's state is remembered per
// viewer. AppSidebar draws it, the header's trail reads it (trailCrumbs), Home draws a card per
// top-level entry (portfolio/home/cards) and searches all of it (layout/hubNav): one source for
// every way to a screen.
//
// Pure (no React, relative imports only): the node tests load it.
import { APP_NAME, PAGE_NAMES, SUB_PAGE_NAMES } from "../lib/appName";
import { byKey, byPortfolio, simKpiByKey, simulatedByPortfolio, type SimKpiMeta } from "../lib/kpiRegistry";
import { parentOf } from "../lib/nav";

/** A key of layout/navIcons: a page's own name ("formulary", "home") or a KPI's key. */
export type IconKey = string;
/** `simulated`: a page drawn on representative simulated data (lib/kpiRegistry SIMULATED_KPIS). */
export type NavLeaf = { name: string; title?: string; href: string; icon: IconKey; simulated?: boolean };
/** A level-two entry. `previews` are its simulated KPI pages: Home's "Find a screen" lists
 *  them (tagged Simulated) under the entry; the menu does not, as the entry's own landing links them from its
 *  Simulated panel. */
export type NavItem = NavLeaf & { children?: NavLeaf[]; previews?: NavLeaf[]; adminOnly?: boolean };
export type NavGroup = { key: "compliance" | "other"; label: string; items: NavItem[] };

/** A KPI page of a portfolio as a menu entry. */
const kpiLeaves = (portfolio: string): NavLeaf[] =>
  byPortfolio(portfolio).map((k) => ({ name: k.short, title: k.title, href: `/kpi/${k.key}`, icon: k.key }));

/** A portfolio's simulated KPI pages, as the hub lists them: the KPI's short name, what it is for. */
const previewLeaves = (portfolio: SimKpiMeta["portfolio"]): NavLeaf[] =>
  simulatedByPortfolio(portfolio).map((k) => ({ name: k.short, title: k.why, href: `/kpi/${k.key}`, icon: k.key, simulated: true }));

/** The whole menu. `revenueHistoryName` names the older revenue page with its months and
 *  `revenueHistoryWindow` says them in full for its tooltip (both come from the server's windows:
 *  AppSidebar works them out). Admin pages are listed for admins only. */
export function buildMenu(o: { isAdmin: boolean; revenueHistoryName: string; revenueHistoryWindow?: string }): NavGroup[] {
  const compliance: NavItem[] = [
    {
      name: PAGE_NAMES.formulary, title: "Share of drug spend on formulary items, by unit, doctor and item", href: "/formulary", icon: "formulary",
      children: [
        { name: "Overview", title: "Compliance on one screen", href: "/formulary", icon: "overview" },
        { name: "Consumption", title: "IP and OP sales by formulary status", href: "/formulary?view=consumption", icon: "consumption" },
        { name: "MNC products", title: "MNC and immunotherapy products, unit-wise", href: "/formulary?view=mnc", icon: "mnc" },
        { name: "Doctors", title: "Out-of-formulary spend by doctor", href: "/formulary?view=doctors", icon: "doctors" },
        { name: "Items", title: "Every item by its formulary status", href: "/formulary?view=items", icon: "items" },
        { name: "Scheme brands", title: "Restricted & preferred brands on GOV schemes", href: "/formulary?view=scheme", icon: "scheme" },
        { name: "Brand rules", title: "Brand rules per payer: breaches and doctors", href: "/formulary?view=rules", icon: "rules" },
      ],
    },
    {
      name: PAGE_NAMES.spend, title: "Margin missed, purchase prices and generic vs branded", href: "/spend", icon: "spend",
      children: [
        { name: "Summary", title: "The margin missed report on one screen", href: "/spend", icon: "overview" },
        { name: "Scheme brands", title: "Cheaper brands for scheme patients", href: "/spend?section=scheme", icon: "scheme" },
        { name: "Cash & TPA margin", title: "Margin missed on cash and insurance patients", href: "/spend?section=cash", icon: "cash" },
        { name: "Out of formulary", title: "Margin missed on brands outside the formulary", href: "/spend?section=oof", icon: "oof" },
        { name: "Prices", title: "One product bought at different prices", href: "/spend?section=prices", icon: "prices" },
        { name: "Generic vs branded", title: "What originator brands cost above generics", href: "/spend?section=generic", icon: "generic" },
        { name: "Duplicate molecules", title: "One molecule sold under several brands", href: "/spend?section=duplicates", icon: "duplicates" },
      ],
    },
    {
      name: PAGE_NAMES.revenue, title: "IP and OP pharmacy sales, margin and margin %", href: "/revenue", icon: "revenue",
      children: [
        { name: "Overview", title: "Revenue and margin on one screen", href: "/revenue", icon: "overview" },
        { name: "Items", title: "Every item sold: revenue, cost and margin", href: "/revenue?view=items", icon: "items" },
        { name: "Molecule margin", title: "Margin per molecule, with its brands", href: "/revenue?view=molecules", icon: "molecules" },
      ],
    },
  ];
  const other: NavItem[] = [
    { name: PAGE_NAMES.home, href: "/", icon: "home" },
    { name: PAGE_NAMES.executive, title: "HCG's first screen, across every portfolio", href: "/executive", icon: "executive" },
    { name: "AI Analyst", title: "Ask about the figures in plain words", href: "/ai", icon: "ai" },
    { name: PAGE_NAMES.inventory, title: "Stock health, aging & risk", href: "/inventory", icon: "inventory", children: kpiLeaves("inventory"), previews: previewLeaves("inventory") },
    { name: PAGE_NAMES.procurement, title: "Spend, vendors & lead time", href: "/procurement", icon: "procurement", children: kpiLeaves("procurement"), previews: previewLeaves("procurement") },
    {
      name: PAGE_NAMES.consumption, title: "Internal consumption", href: "/consumption", icon: "consumptionRevenue",
      previews: previewLeaves("consumption"),
      children: [
        ...kpiLeaves("consumption"),
        {
          name: o.revenueHistoryName, href: "/revenueMargin", icon: "history",
          title: `Revenue & margin on the older billed-sales tables${o.revenueHistoryWindow ? `: ${o.revenueHistoryWindow}` : ""}`,
        },
      ],
    },
    // Forecasting's own KPI pages (fulfillment-rate, stock-radar, aging-risk-forecast) are not
    // listed: since the first menu they fold into the Replenishment page, which carries them.
    {
      name: PAGE_NAMES.forecasting, title: "Demand & replenishment", href: "/forecasting", icon: "forecasting",
      previews: previewLeaves("forecasting"),
      children: [
        { name: SUB_PAGE_NAMES.demandForecast, title: "Expected Demand Forecast", href: "/salesQuantityForecast", icon: "demand" },
        { name: SUB_PAGE_NAMES.cashflowForecast, title: "Cash-Flow Forecast", href: "/cashFlowForecast", icon: "cashflow" },
        { name: SUB_PAGE_NAMES.replenishment, title: "Replenishment · Stock Radar · Aging Risk", href: "/stockReplenishmentForecast", icon: "replenish" },
      ],
    },
    { name: PAGE_NAMES.exports, title: "IP & OP sales by item, GRN purchases", href: "/exports", icon: "exports" },
    { name: PAGE_NAMES.admin, title: "Approve accounts", href: "/admin", icon: "admin", adminOnly: true },
  ];
  return [
    { key: "compliance", label: APP_NAME, items: compliance },
    { key: "other", label: "Other analytics", items: other.filter((i) => !i.adminOnly || o.isAdmin) },
  ];
}

const pathOf = (p: string) => p.replace(/\/+$/, "") || "/";

/** Whether the location (`pathname` + `search`) is the page `href` opens. The same path, and
 *  every query parameter `href` names with the same value. An `href` with no query (a dashboard's
 *  first tab) is not the page when one of its `siblings` (the same dashboard's other tabs) is. */
export function isActive(href: string, pathname: string, search: string, siblings: readonly string[] = []): boolean {
  const target = new URL(href, "http://menu");
  if (pathOf(target.pathname) !== pathOf(pathname)) return false;
  const here = new URLSearchParams(search);
  if (target.search) return [...target.searchParams].every(([k, v]) => here.get(k) === v);
  return !siblings.some((s) => s !== href && new URL(s, "http://menu").search && isActive(s, pathname, search));
}

export type Trail = { group?: string; item?: string; leaf?: string };

/** The entries on the way to the page on screen: its group, its level-two item, and the leaf
 *  under it when the page is one of an item's children. An item is on the trail when one of its
 *  children is the page or when it is the page itself. */
export function activeTrail(menu: readonly NavGroup[], pathname: string, search: string): Trail {
  for (const g of menu) {
    for (const it of g.items) {
      const kids = it.children ?? [];
      const hrefs = kids.map((c) => c.href);
      const leaf = kids.find((c) => isActive(c.href, pathname, search, hrefs));
      if (leaf) return { group: g.key, item: it.href, leaf: leaf.href };
    }
  }
  for (const g of menu) {
    const it = g.items.find((i) => isActive(i.href, pathname, search));
    if (it) return { group: g.key, item: it.href };
  }
  return {};
}

// ─────────────────────────────────────────────────────────────────────────────
// The header's trail
// ─────────────────────────────────────────────────────────────────────────────
/** One step of the header's "You are here" trail: a link to a parent, the group's plain words, or
 *  the page on screen (`current`). */
export type Crumb = { label: string; href?: string; current?: boolean };

/** The name of a page the menu does not list (a simulated KPI page): its KPI's title. */
function unlistedName(pathname: string): string | null {
  const m = /^\/kpi\/([^/?#]+)/.exec(pathname);
  if (!m) return null;
  const key = decodeURIComponent(m[1]);
  return byKey(key)?.short ?? simKpiByKey(key)?.title ?? null;
}

/** The trail to the page on screen, as the menu has it: its group (words), its item (a link when a
 *  child is the page) and the child, the last one `current`. Home is itself alone. A page the menu
 *  does not list falls back to its logical parent (lib/nav parentOf, the phone's Back) as a link
 *  and its own name when it has one. */
export function trailCrumbs(menu: readonly NavGroup[], pathname: string, search: string): Crumb[] {
  const t = activeTrail(menu, pathname, search);
  const group = menu.find((g) => g.key === t.group);
  const item = group?.items.find((i) => i.href === t.item);
  if (group && item) {
    if (item.href === "/") return [{ label: item.name, current: true }];
    const leaf = item.children?.find((c) => c.href === t.leaf);
    return [
      { label: group.label },
      leaf ? { label: item.name, href: item.href } : { label: item.name, current: true },
      ...(leaf ? [{ label: leaf.name, current: true }] : []),
    ];
  }
  const parent = parentOf(pathname);
  const name = unlistedName(pathname);
  return [
    ...(parent ? [{ label: parent.label.replace(/^Back to /, ""), href: parent.href }] : []),
    ...(name ? [{ label: name, current: true }] : []),
  ];
}

/** The gap and chevron between two crumbs, px. */
export const CRUMB_SEP_W = 20;

/** The crumbs that fit `width` px, given each label's width (`measure`): all of them; else the
 *  middle ones folded to "…"; else without the group's words; else the page alone. */
export function fitCrumbs(crumbs: readonly Crumb[], width: number, measure: (label: string) => number): Crumb[] {
  const w = (cs: readonly Crumb[]) => cs.reduce((t, c, i) => t + measure(c.label) + (i ? CRUMB_SEP_W : 0), 0);
  const last = crumbs[crumbs.length - 1];
  const tries: Crumb[][] = [[...crumbs]];
  if (crumbs.length >= 3) tries.push([crumbs[0], { label: "…" }, last]);
  if (crumbs.length >= 2 && !crumbs[0].href) tries.push(crumbs.slice(1));
  if (crumbs.length >= 3 && !crumbs[0].href) tries.push([{ label: "…" }, last]);
  return tries.find((cs) => w(cs) <= width) ?? (last ? [last] : []);
}

// ─────────────────────────────────────────────────────────────────────────────
// Remembered state
// ─────────────────────────────────────────────────────────────────────────────
export const SIDEBAR_STORAGE_KEY = "hcg.sidebar.v1";

/** What the menu remembers per viewer: whether the desktop rail is collapsed, and which groups
 *  (by key) and items (by href) are open. The page on screen is always open besides. */
export type SidebarState = { collapsed: boolean; open: string[] };

export const DEFAULT_SIDEBAR_STATE: SidebarState = { collapsed: false, open: ["compliance"] };

/** The remembered state from storage; the default for nothing, a value that is not JSON, or a
 *  shape it does not know. Never throws. */
export function parseSidebarState(raw: string | null): SidebarState {
  if (!raw) return DEFAULT_SIDEBAR_STATE;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return DEFAULT_SIDEBAR_STATE;
    const { collapsed, open } = v as Record<string, unknown>;
    if (typeof collapsed !== "boolean" || !Array.isArray(open) || !open.every((k) => typeof k === "string")) return DEFAULT_SIDEBAR_STATE;
    return { collapsed, open: [...new Set(open as string[])] };
  } catch {
    return DEFAULT_SIDEBAR_STATE;
  }
}
