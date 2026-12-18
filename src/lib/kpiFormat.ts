import type { Kind } from "./kpiRegistry";
import { inrAbbr, lakhs } from "./money";

/** A rupee figure in the unit its own size calls for: "₹12.88 Cr" (lib/money inrAbbr). A figure
 *  the API sent as text is read as the number it spells. */
export const inr = (v: number | null | undefined) => inrAbbr(v == null ? v : Number(v));

/** A count, exact while small ("3,416"), abbreviated when large ("250k", "1.2M"). */
export const countAbbr = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${Math.round(v / 1e3)}k`;
  return Math.round(v).toLocaleString("en-IN");
};

/** A material category without its SAP prefix: "M01-Drugs" -> "Drugs". */
export const catName = (g: string) => String(g).replace(/^M\d+-/, "");

export const num = (v: number | null | undefined, d = 0) =>
  v == null || isNaN(v as number) ? "—" : Number(v).toLocaleString("en-IN", { maximumFractionDigits: d });
export const pct = (v: number | null | undefined, d = 1) =>
  v == null || isNaN(v as number) ? "—" : `${Number(v).toFixed(d)}%`;

export const fmt = (v: any, kind?: Kind) => {
  if (v == null || v === "") return "—";
  switch (kind) {
    case "inr": return inr(Number(v));
    case "lakhs": return lakhs(Number(v));
    case "pct": return pct(Number(v));
    case "pct2": return pct(Number(v), 2);
    case "num": return num(Number(v), 2);
    case "date": return String(v).slice(0, 10);
    case "bool": return v === true || v === "true" ? "Yes" : "No";
    default: return Array.isArray(v) ? v.join(", ") : String(v);
  }
};
