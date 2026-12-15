// What the Inventory pages share (v10 slice 4b): the stock count as their source, the age bands and
// the expiry slabs on the urgency scale (analyticsColors URGENCY: the age ladder runs sage's solid
// edge, sage, butter, coral, then coral's solid edge for the oldest), and the column of figures most of them rank by. The
// same band wears the same colour on Inventory, Stock value, Aging, Aging distribution and Near
// expiry; every band also prints its name and figure, so colour is never the only cue.
import { URGENCY } from "@/components/portfolio/analyticsColors";
import type { KpiSource } from "@/components/portfolio/ledger/kpipage";

/** Every Inventory page reads the stock count. */
export const STOCK: KpiSource = { kind: "stock" };

/** The stock count's age bands, as GET /kpi/aging-distribution groups them (aging_bucket). `mid` is the band's middle in days, which a value-weighted average age takes for each band. */
export const AGE_BANDS = [
  { key: "0-30", label: "0–30 days", color: URGENCY.fresh, mid: 15, upTo: 30 },
  { key: "31-90", label: "31–90 days", color: URGENCY.fine, mid: 60, upTo: 90 },
  { key: "91-180", label: "91–180 days", color: URGENCY.watch, mid: 135, upTo: 180 },
  { key: "181-365", label: "181–365 days", color: URGENCY.soon, mid: 270, upTo: 365 },
  { key: "365+", label: "365+ days", color: URGENCY.now, mid: 540, upTo: Infinity },
] as const;

export type AgeBandKey = (typeof AGE_BANDS)[number]["key"];
/** An age band's colour, by its key. */
export const ageBandColor = (key: AgeBandKey): string => AGE_BANDS.find((b) => b.key === key)!.color;

/** The age band a line of `days` falls in. */
export const ageBandOf = (days: number) => AGE_BANDS.find((b) => days <= b.upTo) ?? AGE_BANDS[AGE_BANDS.length - 1];

/** The expiry ladder's slabs, as GET /kpi/near-expiry/insights names them, soonest first; the
 *  first four need a decision within 180 days. */
export const EXPIRY_SLABS = [
  { key: "Expired", label: "Expired", color: URGENCY.now, act: true },
  { key: "0-30d", label: "≤ 30 days", color: URGENCY.soon, act: true },
  { key: "31-90d", label: "31–90 days", color: URGENCY.soon, act: true },
  { key: "91-180d", label: "91–180 days", color: URGENCY.watch, act: true },
  { key: "181-365d", label: "181–365 days", color: URGENCY.watch, act: false },
  { key: "365d+", label: "365+ days", color: URGENCY.fine, act: false },
] as const;

/** A share of a whole, as the pages print it: "32%"; "—" without a whole. */
export const shareOf = (part: number, whole: number, d = 0): string => (whole ? `${((part / whole) * 100).toFixed(d)}%` : "—");
