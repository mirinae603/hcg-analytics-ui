// HCG's number styles on the dashboards. Cards print rupees in lakhs the way HCG's own Power BI
// dashboards do ("₹ 4,535 L"); drawers print exact rupees with paise the way its MIS sheets
// carry them ("₹10,20,61,364.55"). Every formatter prints "—" for a missing figure, never 0,
// and a minus sign (−), not a hyphen.

// The rupee formatters live in lib/money (one module for every money style); re-exported under the
// names the dashboards import.
import { exactRupees, isNum, lakhs, withMinus } from "@/lib/money";

export { isNum, lakhs };
export const rupeesExact = exactRupees;

/** A percentage: "98.42%". */
export function pct(v: number | null | undefined, d = 2): string {
  return isNum(v) ? withMinus(v, `${Math.abs(v).toFixed(d)}%`) : "—";
}

/** A difference between two percentages, in points: "1.58 pts". */
export function pts(v: number | null | undefined, d = 2): string {
  return isNum(v) ? withMinus(v, `${Math.abs(v).toFixed(d)} pts`) : "—";
}

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "10-Oct-26" for a date or build stamp ('2026-10-10T09:59:34+00:00'), in the style of HCG's
 *  month labels ("Aug-26"); null without one. Read from the date part, so no time zone moves
 *  the day. */
export function dayLabel(stamp: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(stamp ?? ""));
  const mon = m ? MONTH_ABBR[Number(m[2]) - 1] : undefined;
  return m && mon ? `${m[3]}-${mon}-${m[1].slice(2)}` : null;
}

/** A change printed with its sign spelt out either way: withSign(4.3e6, lakhs) → "+₹ 43.00 L",
 *  withSign(-8.56, pct) → "−8.56%". No plus when the printed figure is zero. */
export function withSign(v: number | null | undefined, fmt: (v: number) => string): string {
  if (!isNum(v)) return "—";
  const s = fmt(v);
  return v > 0 && /[1-9]/.test(s) ? `+${s}` : s;
}
