// HCG's financial year: April to March, named by its two calendar years ("FY 2026-27" runs from
// Apr-26 to Mar-27; HCG's own files are named 2026-27). The dashboards' Year filter is built from
// each tab's own months with these functions, and the API's FY= takes the same keys ('2026-27';
// backend formulary._fys_arg).
//
// Pure (no React, relative imports only): the node tests load it.

const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** The month a financial year starts in (April). */
export const FY_START_MONTH = 4;

/** The key of the financial year a period belongs to: '2026-03' -> '2025-26', '2026-04' -> '2026-27'.
 *  An empty string for something that is not a YYYY-MM period. */
export function fyOf(period: string): string {
  const m = PERIOD.exec(period);
  if (!m) return "";
  const start = Number(m[2]) >= FY_START_MONTH ? Number(m[1]) : Number(m[1]) - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** 'FY 2026-27' for '2026-27'. */
export const fyLabel = (key: string) => `FY ${key}`;

/** A financial year as written in a link or by hand ('2026-27', 'FY 2026-27', 'FY2026-27') as its
 *  key; null when it is not one, or its two years do not follow each other ('2026-28'). */
export function parseFy(text: string): string | null {
  const m = /^(?:FY\s*)?(\d{4})-(\d{2})$/i.exec(text.trim());
  if (!m) return null;
  const start = Number(m[1]);
  return (start + 1) % 100 === Number(m[2]) ? `${m[1]}-${m[2]}` : null;
}

export type FyOption = { key: string; label: string; months: string[] };

/** The financial years `months` cover, newest first, each with its months oldest first. */
export function fyOptions(months: readonly string[]): FyOption[] {
  const by = new Map<string, string[]>();
  for (const m of [...months].sort()) {
    const fy = fyOf(m);
    if (!fy) continue;
    if (!by.has(fy)) by.set(fy, []);
    by.get(fy)!.push(m);
  }
  return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, ms]) => ({ key, label: fyLabel(key), months: ms }));
}

/** The months of `months` in the financial years `fys`, in their order; every month when no year
 *  is picked. */
export function monthsIn(months: readonly string[], fys: readonly string[]): string[] {
  return fys.length ? months.filter((m) => fys.includes(fyOf(m))) : [...months];
}
