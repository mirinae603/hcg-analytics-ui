// Where a KPI page's figures come from, in the words its PageBar prints at the right end (DESIGN.md
// "PageBar"): the stock count and its date, or a source and its months, then "data as of". Read
// from GET /meta/windows, so a new count or month changes the words with no code change; nothing
// is guessed while the windows load.
//
// Pure (no React): tests/dashboard/kpiPages loads it.
import { snapshotLabel, windowLabel, type WindowKey, type Windows } from "../../../lib/windows";
import { dayLabel } from "./format";

/** The stock count (Inventory), or one source's months (Procurement: purchase orders, goods
 *  receipts). */
export type KpiSource = { kind: "stock" } | { kind: "window"; key: WindowKey; label: string };

/** The bar's source words and the data's date; both null until the windows arrive. */
export function kpiSourceLine(source: KpiSource, w: Windows | null): { source: string | null; asOf: string | null } {
  if (!w) return { source: null, asOf: null };
  const asOf = dayLabel(w.data_as_of);
  if (source.kind === "stock") {
    const at = snapshotLabel(w.inventory_snapshot);
    return { source: at ? `Stock count ${at}` : "Stock count", asOf };
  }
  const months = windowLabel(w.windows[source.key]);
  return { source: months ? `${source.label} ${months}` : source.label, asOf };
}
