// Axis arithmetic the Formulary and Spend charts share: a round ceiling for bars that start at
// zero, a fitted range for a % line drawn on its own axis, a fitted domain for a % drawn as
// dots, a value held inside a range, and how wide a label will print.
import { isNum } from "./format";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A round axis ceiling (1, 2, 5 × 10ⁿ) at or above `v`; also the tick step close to `v`. */
export function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/** A round axis ceiling at or above `v` on a finer ladder than niceMax (1, 1.2, 1.5, 2, 2.5, 3,
 *  4, 5, 6, 8 × 10ⁿ), for bars that must use the room a one-screen panel has: ₹ 1,021 L fills
 *  85% of a ₹ 1,200 L axis, against 51% of niceMax's ₹ 2,000 L. Still from zero. */
export function niceCeil(v: number): number {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8].find((s) => m <= s + 1e-9) ?? 10) * p;
}

/** The % axis range, fitted to the values the way HCG's own charts are (its loss % axis runs
 *  41%–51% for values 44.4%–49.7%), so month-to-month moves of a few points show as a real
 *  rise and fall instead of a flat line pinned to the top. Never below 0 unless a value is (an
 *  out-of-formulary brand can earn more than its formulary match). `cap` stops the axis at a
 *  ceiling the values cannot pass, e.g. 100 for compliance. */
export function pctRange(values: number[], { cap }: { cap?: number } = {}): { lo: number; hi: number; step: number } {
  if (!values.length) return { lo: 0, hi: cap ?? 100, step: 25 };
  const min = Math.min(...values), max = Math.max(...values);
  const step = niceMax(Math.max(max - min, 2) / 4);
  const below = Math.floor(min / step) * step - step;
  const lo = min >= 0 ? Math.max(0, below) : below;
  let hi = Math.ceil(max / step) * step + step;
  if (cap != null && max <= cap) hi = Math.min(hi, cap);
  if (!(hi > lo)) hi = lo + step;
  return { lo, hi, step };
}

/** A whole-number axis around the values (and the target), at least `minSpan` wide and never
 *  above `cap`: a compliance axis stops at 100%. For a % drawn as dots, whose axis need not
 *  start at zero (Few's bullet graph). */
export function fitDomain(values: number[], { cap, minSpan = 2 }: { cap?: number; minSpan?: number } = {}): [number, number] {
  const v = values.filter(isNum);
  if (!v.length) return [0, cap ?? 100];
  let hi = Math.ceil(Math.max(...v) + 0.25);
  if (isNum(cap)) hi = Math.min(cap, hi);
  let lo = Math.floor(Math.min(...v) - 0.25);
  if (hi - lo < minSpan) lo = hi - minSpan;
  return [lo, hi];
}

/** Rough rendered width of a label at font size `fs`, enough to decide whether it fits. */
export const textW = (s: string, fs: number) => s.length * fs * 0.58;

/** The centre of a label `w` px wide, as near `x` as it can be while the whole label stays between
 *  `lo` and `hi`; centred on the span when it is wider than the span. */
export const clampCentre = (x: number, w: number, lo: number, hi: number) =>
  (hi - lo <= w ? (lo + hi) / 2 : clamp(x, lo + w / 2, hi - w / 2));

/** Up to this many points, a % line over month bars labels every one (DESIGN.md "The Say It Once
 *  Rule"); past it only the selected month, the highest and the lowest, the rest in the readout. */
export const RATE_LABEL_ALL = 6;

/** Which points of a % line carry their label: every point when there are at most RATE_LABEL_ALL
 *  with a value; otherwise the selected one (`selectedIdx`, when it has a value), the highest and
 *  the lowest (the first of a tie). Indices into `values`, ascending. */
export function rateLabelIndices(values: readonly (number | null | undefined)[], selectedIdx: number | null): number[] {
  const at = values.map((v, i) => (isNum(v) ? i : -1)).filter((i) => i >= 0);
  if (at.length <= RATE_LABEL_ALL) return at;
  const v = (i: number) => values[i] as number;
  const hi = at.reduce((b, i) => (v(i) > v(b) ? i : b), at[0]);
  const lo = at.reduce((b, i) => (v(i) < v(b) ? i : b), at[0]);
  const keep = new Set([hi, lo]);
  if (selectedIdx != null && at.includes(selectedIdx)) keep.add(selectedIdx);
  return [...keep].sort((a, b) => a - b);
}

/** The target every row with one shares, or null when none has one or two differ: a bullet list
 *  then prints it once, in its legend, instead of under every row (The Say It Once Rule). */
export function sharedTarget(rows: readonly { target?: number | null }[]): number | null {
  const t = rows.map((r) => r.target).filter(isNum);
  return t.length > 0 && t.every((v) => Math.abs(v - t[0]) < 1e-9) ? t[0] : null;
}

/** The month-before label every row with one shares ("Oct-26"), or null when none has one or two
 *  differ: the legend then names that tick once and no row repeats it under its track (The Say It
 *  Once Rule); each row's own figure stays in its readout and its spoken name. */
export function sharedPriorLabel(rows: readonly { prior?: { value: number | null; label: string } | null }[]): string | null {
  const labels = rows.flatMap((r) => (r.prior && isNum(r.prior.value) ? [r.prior.label] : []));
  return labels.length > 0 && labels.every((l) => l === labels[0]) ? labels[0] : null;
}

/** An axis label: its words and where it sits along the axis (0–100%). */
export type AxisLabel = { text: string; at: number };
/** How a kept label is placed: pinned to an end, or centred on its place. */
export type PlacedLabel = AxisLabel & { anchor: "start" | "middle" | "end" };
/** The least space between two axis labels, px. */
export const AXIS_LABEL_GAP = 8;

/** The axis labels that fit an axis `width` px wide at font size `fs` without touching, taken in
 *  the order given (most important first): a label at 0% is pinned to the start, one at 100% to the
 *  end, any other centred on its place; one that would overlap a label already kept (or run off
 *  the axis) is left out. Returned in axis order. */
export function fitAxisLabels(labels: readonly AxisLabel[], width: number, fs: number): PlacedLabel[] {
  const kept: (PlacedLabel & { lo: number; hi: number })[] = [];
  for (const l of labels) {
    const w = textW(l.text, fs), x = (l.at / 100) * width;
    const anchor = l.at <= 0 ? "start" : l.at >= 100 ? "end" : "middle";
    const lo = anchor === "start" ? 0 : anchor === "end" ? width - w : x - w / 2;
    const hi = lo + w;
    if (lo < 0 || hi > width) continue;
    if (kept.some((k) => lo < k.hi + AXIS_LABEL_GAP && hi > k.lo - AXIS_LABEL_GAP)) continue;
    kept.push({ ...l, anchor, lo, hi });
  }
  return kept.sort((a, b) => a.lo - b.lo).map(({ text, at, anchor }) => ({ text, at, anchor }));
}
