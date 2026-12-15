// The data windows' words (GET /meta/windows): each source's months, the stock count's date, and
// how the pages say them ("Dec 2025 – May 2026, 6 months", "6-month window", "31 May 2026"). The
// hook that fetches them is lib/useWindows, which re-exports all of this.
//
// Pure (no React): node tests load it.

/** One source's months: the first and last 'YYYY-MM', how many months hold data, and the months
 *  missing inside that span (the consumption extracts have no Aug 2026). */
export type Window = { from: string; to: string; months: number; gaps: string[] };

export type WindowKey =
  | "consumption"              // internal goods-issue, every month received
  | "consumption_to_snapshot"  // the issues up to the stock count: days on hand, turnover, non-moving, stock-outs
  | "grn"                      // goods receipts: cycle time, purchase value
  | "po"                       // purchase orders
  | "legacy_sales"             // the older billed-sales tables, kept to their months on purpose
  | "sales"                    // HIS pharmacy sales: formulary, spend, revenue, exports
  | "purchases";               // the purchase build: prices, generic vs branded, out of formulary

export type Windows = {
  inventory_snapshot: string | null;           // 'YYYY-MM-DD', the stock count's date
  windows: Record<WindowKey, Window | null>;   // null: that source is not built
  skus_total: number | null;                   // materials held at the count or issued up to it
  skus_in_stock: number | null;                // materials held at the count
  stock_value: number | null;                  // the count's book value at cost, ₹
  hospitals: number | null;                    // plants with any data (the hospital picker's list)
  about: Partial<Record<WindowKey, string>>;   // each window in plain words, for a tooltip
  data_as_of: string | null;                   // newest build time, ISO UTC
};

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** '2026-05' -> 'May 2026'. */
export function monthLabel(ym: string): string {
  const m = MON[Number(ym.slice(5, 7)) - 1];
  return m ? `${m} ${ym.slice(0, 4)}` : ym;
}

/** 6 -> "6 months", 1 -> "1 month"; "" for none. */
export function monthsText(n: number | null | undefined): string {
  return n && n > 0 ? `${n} month${n === 1 ? "" : "s"}` : "";
}

/** A window's month count in words: "6 months"; "" when the window is unknown. */
export function monthsLabel(w: Pick<Window, "months"> | null | undefined): string {
  return monthsText(w?.months);
}

/** "Dec 2025 – May 2026, 6 months"; one month: "Aug 2026, 1 month"; a month with no data inside the
 *  span is named: "Dec 2025 – Sep 2026, 9 months (no Aug 2026)". "" when the window is unknown. */
export function windowLabel(w: (Pick<Window, "from" | "to" | "months"> & { gaps?: string[] }) | null | undefined): string {
  if (!w) return "";
  const span = w.from === w.to ? monthLabel(w.from) : `${monthLabel(w.from)} – ${monthLabel(w.to)}`;
  const gaps = w.gaps?.length ? ` (no ${w.gaps.map(monthLabel).join(", ")})` : "";
  return `${span}, ${monthsText(w.months)}${gaps}`;
}

/** The pill most pages carry: "6-month window"; "" when the window is unknown. */
export function windowPill(w: Pick<Window, "months"> | null | undefined): string {
  return w?.months ? `${w.months}-month window` : "";
}

/** The stock count's date as the pages print it: '2026-05-31' -> "31 May 2026"; "" when unknown. */
export function snapshotLabel(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  return `${Number(iso.slice(8, 10))} ${monthLabel(iso.slice(0, 7))}`;
}
