// Every rupee the app prints goes through here (DESIGN.md "The Unit In The Header Rule"):
//   lakhs        — the Compliance Dashboard's figures, as HCG's Power BI prints them ("₹ 4,535 L");
//   exactRupees  — drawers and exports, as HCG's MIS sheets carry them ("₹10,20,61,364.55");
//   columnScale  — one unit for a whole column, picked from its largest value, named in the
//   + fmtInScale   column's header ("Spend (₹ Cr)") so 12.88 and 0.99 are read on one scale;
//   rupeeScale   — the unit a single abbreviated figure takes (the older "₹12.88 Cr" style);
//   compactRupees — a chart label's short figure in that unit ("₹12.9Cr");
//   inrAbbr      — a KPI page's figure in that unit, spaced ("₹12.88 Cr", "₹64.3 K");
//   LAKH_SCALE   — the Compliance Dashboard's tables: every money column in lakhs, "(₹ L)" in its
//   + lakhFigure   header, each figure as its chart prints it without the ₹ and the L ("1,234").
// A missing figure prints "—", never 0; a negative one a minus sign (−), not a hyphen.
// tests/dashboard/money checks each.

export const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const LAKH = 1e5;
const CRORE = 1e7;
const INDIAN = "en-IN";

/** A magnitude with its minus, only when the printed figure is not zero: a value that rounds
 *  away never reads "−0.00". */
export const withMinus = (v: number, body: string) => (v < 0 && /[1-9]/.test(body) ? `−${body}` : body);

/** Rupees in lakhs, as HCG's dashboards print them:
 *    a crore and above      → whole lakhs, Indian grouping   "₹ 1,021 L"
 *    a lakh up to a crore   → lakhs to two decimals          "₹ 16.39 L"
 *    below a lakh           → whole rupees                   "₹ 31,030"
 *  The band is chosen on the printed value, so ₹99,999.60 reads "₹ 1.00 L", not "₹ 1,00,000". */
export function lakhs(v: number | null | undefined): string {
  if (!isNum(v)) return "—";
  const a = Math.abs(v);
  const l = a / LAKH;
  let body: string;
  if (a >= CRORE || Math.round(l * 100) >= 10000) body = `₹ ${Math.round(l).toLocaleString(INDIAN)} L`;
  else if (Math.round(a) >= LAKH) body = `₹ ${l.toFixed(2)} L`;
  else body = `₹ ${Math.round(a).toLocaleString(INDIAN)}`;
  return withMinus(v, body);
}

/** Exact rupees with Indian grouping and paise, as HCG's sheets carry them: "₹10,20,61,364.55". */
export function exactRupees(v: number | null | undefined): string {
  if (!isNum(v)) return "—";
  return withMinus(v, `₹${Math.abs(v).toLocaleString(INDIAN, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
}

export type MoneyUnit = "Cr" | "L" | "K" | "";
export type Scale = { unit: MoneyUnit; divisor: number };

/** The units from the largest down; rupees below a thousand take none. */
const SCALES: readonly Scale[] = [
  { unit: "Cr", divisor: CRORE },
  { unit: "L", divisor: LAKH },
  { unit: "K", divisor: 1e3 },
];
const RUPEES: Scale = { unit: "", divisor: 1 };

/** The unit one magnitude takes: crore from ₹1 Cr, lakh from ₹1 L, thousand from ₹1,000. */
export function rupeeScale(v: number): Scale {
  const a = Math.abs(v);
  return SCALES.find((s) => a >= s.divisor) ?? RUPEES;
}

/** A short rupee figure for a chart's label, its unit from its own size: "₹12.9Cr" (whole crores
 *  from ₹100 Cr), "₹98.5L", "₹64K", "₹640". A missing figure prints "₹0", as the charts expect. */
export function compactRupees(v: number): string {
  const n = Number(v) || 0;
  const { unit, divisor } = rupeeScale(n);
  const q = Math.abs(n) / divisor;
  const body = unit === "Cr" ? q.toFixed(q >= 100 ? 0 : 1) : unit === "L" ? q.toFixed(1) : unit === "K" ? q.toFixed(0) : String(Math.round(q));
  return withMinus(n, `₹${body}${unit}`);
}

/** A KPI page's figure in the unit its own size calls for (rupeeScale), spaced and to two decimals
 *  ("₹12.88 Cr", "₹98.50 L"), one in thousands ("₹64.3 K"), whole rupees below ("₹640"). Tables name
 *  one unit per column instead (columnScale). */
export function inrAbbr(v: number | null | undefined): string {
  if (!isNum(v)) return "—";
  const { unit, divisor } = rupeeScale(v);
  const body = unit ? `${(Math.abs(v) / divisor).toFixed(unit === "K" ? 1 : 2)} ${unit}` : Math.round(Math.abs(v)).toLocaleString(INDIAN);
  return withMinus(v, `₹${body}`);
}

/** One unit for a column, from its largest absolute value (missing figures ignored). */
export function columnScale(values: readonly unknown[]): Scale {
  const max = values.reduce<number>((m, v) => (isNum(v) ? Math.max(m, Math.abs(v)) : m), 0);
  return rupeeScale(max);
}

/** A header naming the column's unit: "Spend (₹ Cr)", or "Spend (₹)" for plain rupees. */
export const headerWithUnit = (label: string, s: Scale): string => `${label} (₹${s.unit ? ` ${s.unit}` : ""})`;

/** The dashboards' table unit: lakhs, whatever the column's size, so a table reads on the scale
 *  its charts do. */
export const LAKH_SCALE: Scale = { unit: "L", divisor: LAKH };

/** The unit a dashboard's filter strip names once, at its right end, for every rupee on the page
 *  (charts and tables in lakhs). */
export const LAKHS_UNIT = "₹ in lakhs";

/** Where the exact rupees are: said once in the page's (i), not on the strip. */
export const EXACT_RUPEES_NOTE = "Charts and tables are in ₹ lakhs; every panel's details (↗), its drawer, and each download give exact rupees.";

/** A figure in a lakhs column, as lakhs() prints it on a chart without the ₹ and the L: whole
 *  lakhs with Indian grouping from ₹1 Cr ("1,234"), two decimals below ("16.39", "0.31"), "<0.01"
 *  (or "−<0.01") for a figure too small to show. ₹ 1,234 L on a panel is 1,234 under "(₹ L)" in
 *  its table. Below ₹1 L a panel prints whole rupees ("₹ 31,030") where its table prints the same
 *  amount in lakhs ("0.31"): one unit per column, the exact rupees in the CSV. */
export function lakhFigure(v: number | null | undefined): string {
  if (!isNum(v)) return "—";
  const l = Math.abs(v) / LAKH;
  if (Math.abs(v) >= CRORE || Math.round(l * 100) >= 10000) return withMinus(v, Math.round(l).toLocaleString(INDIAN));
  return fmtInScale(v, LAKH_SCALE);
}

/** A figure in its column's unit, without the ₹ or the unit (the header has them): two decimals
 *  in a unit, whole rupees without one; "<0.01" (or "<1") for a figure too small to show, and
 *  "−<0.01" for a negative one, so a small loss never reads as a small gain. */
export function fmtInScale(v: number | null | undefined, s: Scale): string {
  if (!isNum(v)) return "—";
  const d = s.unit ? 2 : 0;
  const steps = Math.round((Math.abs(v) * 10 ** d) / s.divisor);
  if (steps === 0 && v !== 0) return `${v < 0 ? "−" : ""}<${(1 / 10 ** d).toFixed(d)}`;
  const body = (steps / 10 ** d).toLocaleString(INDIAN, { minimumFractionDigits: d, maximumFractionDigits: d });
  return withMinus(v, body);
}
