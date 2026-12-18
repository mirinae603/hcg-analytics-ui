// What the Procurement pages share (v10 slice 4c): where their figures come from, a purchase
// order's months or a goods receipt's (GET /meta/windows says which months each holds), and how
// they print days and shares.
import type { KpiSource } from "@/components/portfolio/ledger/kpipage";

/** The purchase-order pages: spend, orders, vendors, hospitals. */
export const PO: KpiSource = { kind: "window", key: "po", label: "Purchase orders" };
/** The goods-receipt pages: cycle time, lead time, purchase value received, margin. */
export const GRN: KpiSource = { kind: "window", key: "grn", label: "Goods receipts" };

/** Days, one decimal: "5.4 days". */
export const days = (v: number) => `${v.toFixed(1)} days`;
/** A share already in % (the API's): "52.3%". */
export const pct1 = (v: number) => `${v.toFixed(1)}%`;
/** A signed % change: "+4.2%", "−6.8%". */
export const signedPct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
