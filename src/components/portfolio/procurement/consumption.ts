// What the Consumption & Revenue pages share (v10 slice 4d): where their figures come from (GET
// /meta/windows says which months each source holds) and how they print a change.
import type { KpiSource } from "@/components/portfolio/ledger/kpipage";

/** Internal goods issue (movement 201): every month received. */
export const ISSUES: KpiSource = { kind: "window", key: "consumption", label: "Internal issues" };
/** The older billed-sales tables (patient billing, IP and OP), kept to their months on purpose. */
export const BILLING: KpiSource = { kind: "window", key: "legacy_sales", label: "Billed sales" };

/** A signed % change, one decimal: "+4.2%", "−6.8%". */
export const signedPct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
/** A share already in %, one decimal: "52.3%". */
export const pct1 = (v: number) => `${(Number(v) || 0).toFixed(1)}%`;
/** Signed points, one decimal: "+2.1 pts". */
export const signedPts = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)} pts`;
/** The change from the month before the last to the last, %; 0 without both. */
export function lastChangePct(values: number[]): number {
  const n = values.length;
  return n >= 2 && values[n - 2] ? ((values[n - 1] - values[n - 2]) / values[n - 2]) * 100 : 0;
}
