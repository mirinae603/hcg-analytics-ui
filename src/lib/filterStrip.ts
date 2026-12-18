// How the dashboards' filter strip is laid out and what it counts (DESIGN.md "Filter strip and
// chips"): which chips sit in the strip's row on each dashboard and which go under "More filters",
// which filters are narrowed (their value is not the page's default, so the chip is tinted and
// counted), and what Reset puts back. The URL keys and the defaults stay lib/dashboardFilters';
// this only reads them.
//
// Pure (no React, relative imports only): tests/dashboard/filterStrip checks it.
import { EMPTY_FILTERS, monthValue, type DashboardFilters } from "./dashboardFilters";
import type { FilterKey } from "./filterApplicability";

/** A chip of the strip: a shared filter, or a page's own (Formulary's Method, Spend's Brand). */
export type StripKey = FilterKey | "method" | "brand";

export type Dashboard = "formulary" | "spend" | "revenue";

/** The chips each dashboard keeps in the strip's row, in its order: the filters read on every
 *  visit (period, where, who, what, who paid) and the page's own. Every other chip is under "More
 *  filters". */
export const PRIMARY_CHIPS: Record<Dashboard, readonly StripKey[]> = {
  formulary: ["year", "month", "region", "unit", "type", "segment", "payer", "method"],
  spend: ["year", "month", "region", "unit", "type", "segment", "payer", "brand"],
  revenue: ["year", "month", "region", "unit", "type", "segment", "payer"],
};

/** `controls` split into the strip's row (`primary`, in `controls`' order) and the rest. */
export function splitChips<T extends { key: string }>(controls: readonly T[], primary: readonly string[]): { primary: T[]; more: T[] } {
  const inRow = new Set(primary);
  return { primary: controls.filter((c) => inRow.has(c.key)), more: controls.filter((c) => !inRow.has(c.key)) };
}

/** Whether a filter's value differs from the page's default for it: a list is compared as a set
 *  (the order picked does not matter), a single value exactly. */
export function isNarrowed(value: string | readonly string[], pageDefault: string | readonly string[]): boolean {
  if (typeof value === "string" || typeof pageDefault === "string") return value !== pageDefault;
  if (value.length !== pageDefault.length) return true;
  const want = new Set(pageDefault);
  return value.some((v) => !want.has(v));
}

/** The shared filters whose value, as a tab shows it (shownFilters), is not the page's default.
 *  The month is compared as the months it covers: the default is the latest month, or every
 *  month of the years picked, so picking a year narrows the Year chip only. */
export function narrowedKeys(shown: DashboardFilters, months: readonly string[]): Set<FilterKey> {
  const pairs: [FilterKey, boolean][] = [
    ["year", isNarrowed(shown.fys, EMPTY_FILTERS.fys)],
    ["month", isNarrowed(shown.month, monthValue({ ...shown, month: EMPTY_FILTERS.month }, months))],
    ["region", isNarrowed(shown.regions, EMPTY_FILTERS.regions)],
    ["unit", isNarrowed(shown.units, EMPTY_FILTERS.units)],
    ["type", isNarrowed(shown.type, EMPTY_FILTERS.type)],
    ["segment", isNarrowed(shown.segments, EMPTY_FILTERS.segments)],
    ["payer", isNarrowed(shown.payers, EMPTY_FILTERS.payers)],
    ["payerGroup", isNarrowed(shown.payerGroups, EMPTY_FILTERS.payerGroups)],
    ["status", isNarrowed(shown.statuses, EMPTY_FILTERS.statuses)],
    ["mnc", isNarrowed(shown.mnc, EMPTY_FILTERS.mnc)],
    ["item", isNarrowed(shown.items, EMPTY_FILTERS.items)],
    ["manufacturer", isNarrowed(shown.manufacturers, EMPTY_FILTERS.manufacturers)],
    ["generic", isNarrowed(shown.generics, EMPTY_FILTERS.generics)],
  ];
  return new Set(pairs.filter(([, on]) => on).map(([k]) => k));
}

/** The page's filters put back to its defaults (Reset): every filter the defaults name, while
 *  anything else the page keeps beside them (the basis it copies in) stays. Written back to the
 *  address bar, the defaults leave their parameters out, so the link is the page's plain one. */
export function resetFilters<F extends DashboardFilters>(f: F, defaults: F): F {
  return { ...f, ...defaults };
}
