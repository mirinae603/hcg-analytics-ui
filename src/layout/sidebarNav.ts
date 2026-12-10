// The main menu's structure, as data: two groups, HCG's Compliance Dashboard (its three dashboards,
// each with its own tabs as sub-items) and every other page of the app, so nothing that was in the
// old icon rail is lost. Which entry is open, which is the page on screen (the dashboards' tabs
// live in ?view= / ?section=, so a query decides it), and how the menu's state is remembered per
// viewer. AppSidebar draws it.
//
// Pure (no React, relative imports only): the node tests load it.
import { APP_NAME, PAGE_NAMES } from "../lib/appName";
import { byPortfolio } from "../lib/kpiRegistry";

/** A key of AppSidebar's icon map: a page's own name ("formulary", "home") or a KPI's key. */
export type IconKey = string;
export type NavLeaf = { name: string; title?: string; href: string; icon: IconKey };
export type NavItem = NavLeaf & { children?: NavLeaf[]; adminOnly?: boolean };
export type NavGroup = { key: "compliance" | "other"; label: string; items: NavItem[] };

/** A KPI page of a portfolio as a menu entry. */
const kpiLeaves = (portfolio: string): NavLeaf[] =>
  byPortfolio(portfolio).map((k) => ({ name: k.short, title: k.title, href: `/kpi/${k.key}`, icon: k.key }));

/** The whole menu. `revenueHistoryName` names the older revenue page with its months and
 *  `revenueHistoryWindow` says them in full for its tooltip (both come from the server's windows:
 *  AppSidebar works them out). Admin pages are listed for admins only. */
export function buildMenu(o: { isAdmin: boolean; revenueHistoryName: string; revenueHistoryWindow?: string }): NavGroup[] {
  const compliance: NavItem[] = [
    {
      name: PAGE_NAMES.formulary, title: "Share of drug spend on formulary items, by unit, doctor and item", href: "/formulary", icon: "formulary",
      children: [
        { name: "Overview", title: "Compliance on one screen", href: "/formulary", icon: "overview" },
        { name: "Consumption", title: "IP and OP sales by formulary status, with no compliance %", href: "/formulary?view=consumption", icon: "consumption" },
        { name: "MNC products", title: "MNC and immunotherapy products, unit-wise", href: "/formulary?view=mnc", icon: "mnc" },
        { name: "Doctors", title: "Out-of-formulary spend by doctor", href: "/formulary?view=doctors", icon: "doctors" },
        { name: "Items", title: "Formulary, non-formulary and out-of-formulary items", href: "/formulary?view=items", icon: "items" },
        { name: "Scheme brands", title: "Restricted & preferred brands billed to GOV schemes", href: "/formulary?view=scheme", icon: "scheme" },
        { name: "Brand rules", title: "HCG's brand rules per payer: breaches, doctors and the rule book", href: "/formulary?view=rules", icon: "rules" },
      ],
    },
    {
      name: PAGE_NAMES.spend, title: "Margin missed, purchase prices and generic vs branded", href: "/spend", icon: "spend",
      children: [
        { name: "Summary", title: "Every part of HCG's spend margin missed report, on one screen", href: "/spend", icon: "overview" },
        { name: "Scheme brands", title: "Margin missed on scheme patients: cheaper suggested brands", href: "/spend?section=scheme", icon: "scheme" },
        { name: "Cash & TPA margin", title: "Margin missed on cash and insurance patients", href: "/spend?section=cash", icon: "cash" },
        { name: "Out of formulary", title: "Margin missed on brands outside the formulary", href: "/spend?section=oof", icon: "oof" },
        { name: "Prices", title: "The same product bought at different prices, by supplier and hospital", href: "/spend?section=prices", icon: "prices" },
        { name: "Generic vs branded", title: "What originator brands cost above generics, and where they sit in the formulary", href: "/spend?section=generic", icon: "generic" },
        { name: "Duplicate molecules", title: "The same molecule, strength and form under several brands: cost per unit and an indicative saving", href: "/spend?section=duplicates", icon: "duplicates" },
      ],
    },
    {
      name: PAGE_NAMES.revenue, title: "IP and OP pharmacy sales, margin and margin %", href: "/revenue", icon: "revenue",
      children: [
        { name: "Overview", title: "Revenue and margin on one screen", href: "/revenue", icon: "overview" },
        { name: "Items", title: "Every item sold, with its revenue, cost and margin", href: "/revenue?view=items", icon: "items" },
        { name: "Molecule margin", title: "Revenue, cost and margin per molecule, with its brands", href: "/revenue?view=molecules", icon: "molecules" },
      ],
    },
  ];
  const other: NavItem[] = [
    { name: "Home", href: "/", icon: "home" },
    { name: "Executive overview", title: "HCG's first screen, across every portfolio", href: "/executive", icon: "executive" },
    { name: "AI Analyst", title: "Ask about the figures in plain words", href: "/ai", icon: "ai" },
    { name: "Inventory", title: "Stock health, aging & risk", href: "/inventory", icon: "inventory", children: kpiLeaves("inventory") },
    { name: "Procurement", title: "Spend, vendors & lead time", href: "/procurement", icon: "procurement", children: kpiLeaves("procurement") },
    {
      name: "Consumption & Revenue", title: "Internal consumption", href: "/consumption", icon: "consumptionRevenue",
      children: [
        ...kpiLeaves("consumption"),
        {
          name: o.revenueHistoryName, href: "/revenueMargin", icon: "history",
          title: `Revenue & margin on the older billed-sales tables${o.revenueHistoryWindow ? `: ${o.revenueHistoryWindow}` : ""}`,
        },
      ],
    },
    {
      name: "Forecasting", title: "Demand & replenishment", href: "/forecasting", icon: "forecasting",
      children: [
        { name: "Demand Forecast", title: "Expected Demand Forecast", href: "/salesQuantityForecast", icon: "demand" },
        { name: "Cash-Flow Forecast", title: "Cash-Flow Forecast", href: "/cashFlowForecast", icon: "cashflow" },
        { name: "Replenishment & Aging Risk", title: "Replenishment · Stock Radar · Aging Risk", href: "/stockReplenishmentForecast", icon: "replenish" },
      ],
    },
    { name: "Data exports", title: "IP & OP sales by item, GRN purchases", href: "/exports", icon: "exports" },
    { name: "Admin", title: "Approve accounts", href: "/admin", icon: "admin", adminOnly: true },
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
