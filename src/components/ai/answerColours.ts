// How an AI answer is COLOURED: its charts' series, slices and bars, its table's data bars and its
// key figures (DESIGN.md "AI chat: colour"). Round 4 (15-12-2026), the user: "the AI chat cards
// and tables are orange only, make it also more colours". One measure used to be coral on every
// chart, the table bar a grey and the key figures plain; now:
//   - a series, slice, category or column whose name carries a MEANING the dashboards colour wears
//     that family (formulary sage, out of formulary coral, non-formulary stone hatched, consumables
//     lavender, IP sky, OP apricot, cash & TPA aqua, scheme rose, margin sage, cost stone), and a
//     name that means money missed (a loss, a missed saving, expired stock) coral;
//   - anything else takes ANSWER_SERIES in order, skipping a family a meaning took. Coral is never
//     in it: coral means bad (The Coral Means Bad Rule).
// The same `familiesFor` colours a chart's series and its table's columns, so the two agree.
//
// No React and no browser: tests/chat/answerColours.test.mjs runs this file under `node --test`.
import { fmtValue, humanLabels, kindOf } from "@/lib/aiFormat";
import { tint } from "@/components/portfolio/ledger/ink";
import { FAMILY, type ChartFamily } from "@/styles/tokens";

/** The rotation for things with no meaning of their own (vendors, units, an unnamed second
 *  measure): the eight non-coral families, sky first, in the order that keeps the worst
 *  neighbouring pair, fills and edges together, widest for protan, deutan and tritan readers
 *  (≥ 8.5 apart; normal vision ≥ 22), chosen from all 40,320 orders (round4/CHAT_COLOURS_PLAN.md).
 *  SERIES less coral fails: sage beside aqua is 2.6 apart for a tritan reader. */
export const ANSWER_SERIES: readonly ChartFamily[] = ["sky", "apricot", "aqua", "rose", "butter", "sage", "lavender", "stone"];

/** A family, and whether it is hatched (non-formulary, as on the Formulary page). */
export type Slot = { family: ChartFamily; hatched?: boolean };

/** Cash and TPA: one bucket on Spend (aqua). Drawn apart in one answer, TPA takes sky (DESIGN.md
 *  "Chart hues", aqua), so the two never look like one; `familiesFor` tells them by identity. */
const CASH: Slot = { family: "aqua" };
const TPA: Slot = { family: "aqua" };
const TPA_APART: Slot = { family: "sky" };

/** The meanings the dashboards give a hue (DESIGN.md "Chart hues": one job per hue), by a
 *  database name or a label in plain words. */
const MEANING: Record<string, Slot> = {
  formulary: { family: "sage" },
  out_of_formulary: { family: "coral" }, oof: { family: "coral" },
  non_formulary: { family: "stone", hatched: true }, nf: { family: "stone", hatched: true },
  consumables: { family: "lavender" },
  ip: { family: "sky" }, inpatient: { family: "sky" }, inpatients: { family: "sky" },
  op: { family: "apricot" }, outpatient: { family: "apricot" }, outpatients: { family: "apricot" },
  margin: { family: "sage" }, gross_margin: { family: "sage" }, net_margin: { family: "sage" }, actual_margin: { family: "sage" },
  cost: { family: "stone" },
  scheme: { family: "rose" }, gov: { family: "rose" }, government: { family: "rose" },
  cash: CASH, tpa: TPA, insurance: TPA, cash_tpa: { family: "aqua" }, cash_and_tpa: { family: "aqua" },
  generic: { family: "aqua" }, branded: { family: "rose" },
};
/** The words a measure's name may end in after its meaning: "formulary_spend", "ip_mrp", and a
 *  rate's "margin_pct" or "oof_share_pct" (margin is sage as a rate too). */
const MEASURE_TAIL = new Set(["spend", "value", "sales", "mrp", "revenue", "amount", "l", "lakhs", "cr", "inr", "rs", "qty", "units",
  "pct", "percent", "share", "rate"]);
/** Words that make a measure money missed or at risk: always coral. */
const BAD_WORDS = new Set(["loss", "losses", "lost", "missed", "leakage", "wastage", "shortfall", "expired", "overpaid", "oof"]);
const BAD: Slot = { family: "coral" };

/** "Out of formulary spend" → "out_of_formulary_spend". */
const keyOf = (name: string) =>
  name.trim().toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** Whether a name means money missed, at risk or out of formulary: coral's only jobs. */
export function meansBad(name: unknown): boolean {
  if (typeof name !== "string") return false;
  const key = keyOf(name);
  return key.split("_").some((w) => BAD_WORDS.has(w)) || /(^|_)out_of_formulary(_|$)/.test(key);
}

/** The family a name carries, or null: the name itself, else the name less a measure word at its
 *  end ("formulary_spend" is formulary; "cost" alone is cost), else coral when it means money
 *  missed ("margin_loss", "saving_missed"). */
export function meaningOf(name: unknown): Slot | null {
  if (typeof name !== "string") return null;
  const key = keyOf(name);
  if (MEANING[key]) return MEANING[key];
  const parts = key.split("_");
  while (parts.length > 1 && MEASURE_TAIL.has(parts[parts.length - 1])) {
    parts.pop();
    const k = parts.join("_");
    if (MEANING[k]) return MEANING[k];
  }
  return meansBad(name) ? BAD : null;
}

/** One family per name: its meaning's, else the next ANSWER_SERIES family no meaning took (the
 *  last one again past the end: never coral, never cycled). Cash beside a separate TPA: TPA sky. */
export function familiesFor(names: readonly unknown[]): Slot[] {
  const found = names.map(meaningOf);
  const apart = found.includes(CASH) && found.includes(TPA);
  const meant = apart ? found.map((m) => (m === TPA ? TPA_APART : m)) : found;
  const taken = new Set(meant.flatMap((m) => (m ? [m.family] : [])));
  const free = ANSWER_SERIES.filter((f) => !taken.has(f));
  const pool = free.length ? free : ANSWER_SERIES;
  let k = 0;
  return meant.map((m) => m ?? { family: pool[Math.min(k++, pool.length - 1)] });
}

/** Most one-series categories that each get their own family; more is a long ranking in one. */
export const MAX_CATEGORY_HUES = 8;
const MONTH = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?([\s\-'’/]*\d{2,4})?$/i;
const DATE = /^\d{4}([-/]\d{1,2}){0,2}([ t]\d{1,2}:\d{2}.*)?$/i;
const PERIOD = /^(q[1-4]|h[12]|fy|w(ee)?k)\b/i;

/** Whether categories are points in time (months, dates, years, quarters): a trend, one hue. */
export function isTimeAxis(values: readonly unknown[], axisType?: string): boolean {
  if (axisType === "date") return true;
  if (!values.length) return false;
  return values.every((v) => {
    if (v instanceof Date) return true;
    const s = String(v ?? "").trim();
    return MONTH.test(s) || DATE.test(s) || PERIOD.test(s);
  });
}

/** Whether ONE series over these categories gets a family per category: 2–8 named categories
 *  that are not points in time. */
export const huePerCategory = (categories: readonly unknown[] | null | undefined, axisType?: string): boolean =>
  !!categories && categories.length >= 2 && categories.length <= MAX_CATEGORY_HUES && !isTimeAxis(categories, axisType);

/** How much of the fill a key figure's wash keeps: the most at which every family's ink still
 *  reads on it at 4.5:1 (coral, the tightest, 4.66). */
export const KEY_FIGURE_WASH = 0.3;
/** A key figure card's colours: a wash of its family on the white (ledger/ink tint, as a good
 *  figure's wash on the dashboards), framed in the family's edge (a pastel never stands alone:
 *  DESIGN.md "The Edge Rule"), its label in the family's ink. */
export function keyFigureColours(s: Slot): { background: string; border: string; label: string } {
  const f = FAMILY[s.family];
  return { background: tint(f.fill, KEY_FIGURE_WASH), border: f.edge, label: f.ink };
}

// ── Tables ──────────────────────────────────────────────────────────────────────

/** A result table's column as the backend sends it, and a row. */
export type AnswerColumn = { key: string; label?: string; kind?: string };
export type AnswerRow = Record<string, unknown>;
/** Columns that read as text: left-aligned, never a data bar or a key figure. */
export const LEFT_KINDS = ["text", "id", "bool"];

/** A data bar behind one column: its family and the largest value (the full bar). */
export type DataBar = Slot & { max: number };

/** A data bar per numeric column, null for the others.
 *
 *  A result table here is nearly always a ranking, and a column of right-aligned numbers makes you
 *  do the comparison yourself: a bar behind each figure answers it at a glance, as a sheet's data
 *  bars do. Every money or count column gets one, in its own family (by meaning, else the answer
 *  series in column order); a column with a negative value is a change, not a magnitude, and gets
 *  none; two rows compare fine unaided. */
export function dataBars(cols: readonly AnswerColumn[], rows: readonly AnswerRow[], kinds: readonly string[]): (DataBar | null)[] {
  const out: (DataBar | null)[] = cols.map(() => null);
  if (rows.length < 3) return out;
  const barred: { i: number; max: number }[] = [];
  cols.forEach((c, i) => {
    if (kinds[i] !== "inr" && kinds[i] !== "num") return;
    let max = 0;
    for (const r of rows) {
      const n = Number(r[c.key]);
      if (!Number.isFinite(n) || n < 0) return;
      if (n > max) max = n;
    }
    if (max > 0) barred.push({ i, max });
  });
  const slots = familiesFor(barred.map(({ i }) => cols[i].key || cols[i].label));
  barred.forEach(({ i, max }, k) => { out[i] = { ...slots[k], max }; });
  return out;
}

/** The width (in `ch`) of a barred column's figure slot: its widest figure. The figure sits in this
 *  slot at the cell's right and the bar runs only in the room left of it, so a bar never passes
 *  under a digit (its edge cap would strike one through). The table's digits are tabular, one `ch`
 *  each, and its separators narrower, so the widest text always fits. */
export function figureSlotCh(texts: readonly string[]): number {
  return texts.reduce((w, s) => Math.max(w, [...s].length), 0);
}

/** The column a narrow table shows next to its name: the first barred money column, else the
 *  first barred one, else none (-1). */
export function leadMeasure(bars: readonly (DataBar | null)[], kinds: readonly string[]): number {
  const money = bars.findIndex((b, i) => b && kinds[i] === "inr");
  return money >= 0 ? money : bars.findIndex(Boolean);
}

// ── Key figures ─────────────────────────────────────────────────────────────────

export type KeyFigure = Slot & { label: string; value: string };

/** The key figures of a ONE-ROW result, each with its family, or null.
 *
 *  A single-row table is not really a table: it is the answer's key figures wearing a grid. "How
 *  much is expiring in 90 days" returns one row of value/qty/items, and a header over one lonely
 *  line of cells buries the figures the reader came for. Two to four figures; otherwise null. */
export function keyFigures(t?: { columns?: unknown[]; rows?: unknown[] } | null): KeyFigure[] | null {
  if (!t || !t.rows || t.rows.length !== 1) return null;
  const all = (t.columns || []) as AnswerColumn[];
  const row = (t.rows[0] || {}) as AnswerRow;
  // The same unit rules as the table: a year prints 2026, never 2,026.
  const kinds = all.map((c) => kindOf(c.key || c.label || "", row[c.key], c.kind));
  const labels = humanLabels(all.map((c) => c.label || c.key));
  const idx = all.map((_, i) => i).filter((i) => !LEFT_KINDS.includes(kinds[i]));
  if (idx.length < 2 || idx.length > 4) return null;
  const slots = familiesFor(idx.map((i) => all[i].key || all[i].label));
  return idx.map((i, k) => ({ ...slots[k], label: labels[i], value: fmtValue(row[all[i].key], kinds[i]) }));
}
