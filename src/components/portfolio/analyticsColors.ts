// The colour jobs on the Other analytics pages (Executive, Inventory, Procurement, Consumption,
// Forecasting and their KPI pages), in one place (DESIGN.md "Colors": one job per hue, the same on
// every screen). A page takes its marks' hues from here, never a family by hand, so a stock bar on
// Inventory and a spend bar on Procurement wear the same sky, and "expired" is the same coral on
// the landing, the drawer and the Near expiry page. Every value is a FILL: the chart components draw
// its edge (caps, outlines, rings) themselves (The Edge Rule). Pure, so the tests read it.
import { FAMILY } from "@/styles/tokens";

/** One measure, ranked or by month: stock, spend, units, cost, by hospital, category, vendor or
 *  department. Sky, as on the Compliance Dashboard a one-measure ranking is coral. */
export const MEASURE = FAMILY.sky.fill;

/** Money lost, at risk or paid above the usual: price headroom, near-expiry value, blocked or
 *  written-off stock. */
export const LOSS = FAMILY.coral.fill;

/** Inpatients and outpatients, as on IP & OP Revenue. */
export const IP = FAMILY.sky.fill;
export const OP = FAMILY.apricot.fill;

/** Consumables, as on the Compliance Dashboard. */
export const CONSUMABLES = FAMILY.lavender.fill;

/** A cost, a count or a pass-through beside an actual, and a row with no category ("Uncategorised"). */
export const PLAIN = FAMILY.stone.fill;

/** What is good or earned (in stock, on time, margin earned). */
export const GOOD = FAMILY.sage.fill;

/** Urgency, from the most pressing to none, for anything ordered by how soon it needs a decision:
 *  expiry, stock age, a reorder's priority. The most pressing takes coral's strong step (solid
 *  edge), so it stands apart from "soon" without a fourth hue; a five-step ladder (stock age) takes
 *  sage's strong step for its least pressing end, mirroring it. Every step also prints its name,
 *  and neighbouring steps stay ≥ 8 apart for every reader (tests/dashboard/chartPalette). Stone
 *  (`unknown`) only ever closes a ladder, as "none" (no date, no movement, a planned top-up), never
 *  sits between two steps. */
export const URGENCY = {
  /** Expired, already run out, the oldest stock. */
  now: FAMILY.coral.edge,
  /** Within 90 days, high priority, old stock. */
  soon: FAMILY.coral.fill,
  /** 91–365 days, medium priority, ageing stock. */
  watch: FAMILY.butter.fill,
  /** More than a year, low priority, stock 31–90 days old. */
  fine: FAMILY.sage.fill,
  /** The youngest stock (0–30 days), on a five-step age ladder only. */
  fresh: FAMILY.sage.edge,
  /** No date, no band. */
  unknown: FAMILY.stone.fill,
} as const;

export type Urgency = keyof typeof URGENCY;
