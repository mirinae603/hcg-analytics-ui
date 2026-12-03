// The product's name and its three dashboards' names, said once: the browser title, the header,
// the menu, each dashboard's page bar and the AI Analyst's page labels all read them from here, so
// a rename is one edit. HCG named the product "Compliance Dashboard" on 01-12-2026, with three
// dashboards under it.
//
// Pure (no React, relative imports only): the menu and its node tests load it.

export const APP_NAME = "Compliance Dashboard";

/** The three dashboards, as HCG names them. */
export const PAGE_NAMES = {
  formulary: "Formulary Compliance",
  spend: "Spend Analysis",
  revenue: "IP & OP Revenue",
} as const;

/** The dashboards' routes: each keeps its own Unit filter, so the header's hospital picker is
 *  hidden on them (the picker stays on every other page). */
export const DASHBOARD_ROUTES = ["/formulary", "/spend", "/revenue"] as const;

/** Whether `pathname` is one of the three dashboards (a trailing slash aside). */
export function isDashboardRoute(pathname: string | null | undefined): boolean {
  const p = (pathname ?? "").replace(/\/+$/, "") || "/";
  return (DASHBOARD_ROUTES as readonly string[]).includes(p);
}
