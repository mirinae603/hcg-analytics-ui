"use client";
// Horizontal bars for the one-screen overviews, each labelled on its face (lakhs on the chart,
// exact rupees in the drawer):
//   RankBars  — rows ranked on ONE scale from zero (niceCeil): spend by group, the top brands,
//               loss by hospital, where the loss sits. Optional month-before ticks; groups of
//               rows a hairline apart. Shows the rows that fit, then "+N more".
//   Waterfall — a bridge read top to bottom: totals from zero, each change floating from where
//               the step before ended (proposed − loss = actual). A gain is drawn in FILL.sage; a
//               step in CORAL_WASH (what HCG's list proposes) wears a dashed coral edge.
//   PartBar   — one whole as a 100% bar of labelled parts, the shares as the API sends them.
// All three are panel-aware (usePanel): in a one-screen panel they fill its body, in a drawer
// they take their natural height. Bars never start anywhere but zero. A negative value draws no
// bar and keeps its minus in the label, unless a ranking is `signed` (a margin missed that is a
// gain): then the scale runs below zero and its bar runs left from the zero line.
// The Edge Rule (DESIGN.md): a bar is one solid pastel fill with a 2px cap in its edge at its end;
// a part of a whole is outlined in its edge, 2px of card between parts. Only a share of a whole
// runs in a track (PartBar); a ranking or a bridge has none.
import React from "react";
import { RowStyles, hatchFill, tween, labelInkOn, edgeOf, CARD, INK, SUB, RULE, TRACK, SEL_BG, CORAL_WASH, FILL } from "./kit";
import { Swatch } from "./legend";
import { useWidth } from "./minis";
import { GroupCaption, MoreRows, fitRows, groupHeads, headH, usePanel } from "./panel";
import { isNum, pct } from "./format";
import { clamp, fitAxisLabels, niceCeil, textW } from "./scale";

const LABEL_FS = 12, VALUE_FS = 12, SUB_FS = 11;
/** The least height RankBars gives a row, in px; below it a row goes to "+N more". A chart
 *  that decides what to hand RankBars from the room it has (SplitTile) reads it from here. */
export const RANK_ROW_MIN = 22;
/** A bar's thickness in a ranking or a bridge, px (≥ 6px of air between two bars at RANK_ROW_MIN). */
const BAR_PX = 12;
/** A horizontal bar's end cap in its edge (The Edge Rule), px. */
const CAP = 2;
/** Below this width a chart drops its secondary labels (a row's sub-line and aside). */
const NARROW_W = 320;

/** A bar's fill: its colour, or the hatch of a figure that is an estimate or outside a ratio
 *  (outlined in its edge). */
const fillOf = (color: string, hatched?: boolean): React.CSSProperties => (hatched
  ? { background: hatchFill(color), boxShadow: `inset 0 0 0 1px ${edgeOf(color)}` }
  : { background: color });

/** A horizontal bar: one solid fill and a 2px cap in its edge at its end (the left end for a bar
 *  that runs left of zero). What HCG's list proposes (CORAL_WASH) is outlined dashed instead.
 *  Exported for the page charts that draw their own bars (Spend's LossSplit). */
export const barFill = (color: string, hatched: boolean | undefined, below = false): React.CSSProperties => {
  const edge = edgeOf(color);
  if (color.toUpperCase() === CORAL_WASH.toUpperCase()) return { background: color, outline: `1px dashed ${edge}`, outlineOffset: -1 };
  return { ...fillOf(color, hatched), [below ? "borderLeft" : "borderRight"]: `${CAP}px solid ${edge}` };
};

/** A row's words for a screen reader. */
const said = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

// ─────────────────────────────────────────────────────────────────────────────
// RankBars
// ─────────────────────────────────────────────────────────────────────────────
export type RankRow = {
  key: string;
  label: string;
  /** A second line under the label: the hospital, the section, the generic name. */
  sub?: string;
  /** Null when there is nothing to draw ("—"). */
  value: number | null;
  /** The figure on the face, already formatted: "₹ 16.39 L". */
  valueLabel: string;
  /** What the figure is a share of, under it: "1.58% of drug spend". */
  aside?: string;
  /** Overrides the chart's colour (a group's own colour). */
  color?: string;
  hatched?: boolean;
  /** The month before, ticked on the same scale. */
  tick?: number | null;
  tickLabel?: string;
  /** Rows of one group sit together under its name, a hairline apart. */
  group?: string;
  selected?: boolean;
  /** The row becomes a button (select that hospital, open that row's drawer). */
  onClick?: () => void;
};

export function RankBars({ rows, format, color, ariaLabel, onMore, signed = false, negativeColor, empty = "Nothing in this selection." }: {
  rows: RankRow[];
  /** Prints the scale's end. */
  format: (v: number) => string;
  /** The bars' colour unless a row sets its own. */
  color: string;
  ariaLabel: string;
  /** In an interactive panel: opens the full list from "+N more". */
  onMore?: () => void;
  /** Negative values are real (a margin missed where the brand used earned more): the scale
   *  runs below zero, a zero line is drawn, and a negative bar runs left from it. */
  signed?: boolean;
  /** A negative bar's colour in a signed ranking (the row's or the chart's colour unless set). */
  negativeColor?: string;
  empty?: string;
}) {
  const panel = usePanel();
  const [ref, measured] = useWidth<HTMLDivElement>(360);
  const W = panel ? panel.size.w : measured;
  const narrow = W < NARROW_W;
  // Say it once: a row's figure and its share share one line ("₹ 8.55 Cr · 28%"); only a sub-line
  // under the label (a different fact: the hospital, the generic) takes a second line.
  const hasSecond = !narrow && rows.some((r) => r.sub);
  const fit = fitRows(rows, panel ? panel.size.h : Infinity, {
    minH: RANK_ROW_MIN, maxH: hasSecond ? 36 : 28, extra: (shown) => groupHeads(shown, rows).reduce((h, g) => h + headH(g), 0),
  });
  const heads = groupHeads(fit.shown, rows);
  // A sub-line needs a second line; a short row keeps it for its tooltip.
  const twoLine = hasSecond && fit.rowH >= 32;
  // One scale for every row, shown or not, so "+N more" never changes a bar's length. A signed
  // ranking reaches below zero only as far as its most negative value needs.
  const values = rows.flatMap((r) => [r.value, r.tick]).filter(isNum);
  const max = niceCeil(Math.max(0, ...values));
  const least = signed ? Math.min(0, ...values) : 0;
  const min = least < 0 ? -niceCeil(-least) : 0;
  const X = (v: number) => ((v - min) / (max - min)) * 100;
  const zeroX = X(0);
  // The label column holds the longer of a row's label and its sub-line, when the sub-line shows.
  const labelW = clamp(Math.max(0, ...fit.shown.map((r) => Math.max(textW(r.label, LABEL_FS), twoLine && r.sub ? textW(r.sub, SUB_FS) : 0))) + 8, 56, W * 0.4);
  // The aside follows the figure on its line when every shown row has room for both; else it stays
  // in the row's name and tooltip.
  const withAside = (r: RankRow) => textW(r.aside ? `${r.valueLabel} · ${r.aside}` : r.valueLabel, VALUE_FS);
  const asides = !narrow && fit.shown.some((r) => r.aside) && Math.max(0, ...fit.shown.map(withAside)) + 4 <= W * 0.42;
  const valueW = clamp(Math.max(0, ...fit.shown.map((r) => (asides ? withAside(r) : textW(r.valueLabel, VALUE_FS)))) + 4, 36, asides ? W * 0.42 : W * 0.38);
  const barH = Math.min(BAR_PX, fit.rowH - 6);
  const cols = `${labelW}px minmax(0,1fr) ${valueW}px`;

  if (!rows.length) return <div ref={ref}><p className="text-[12px]" style={{ color: SUB }}>{empty}</p></div>;

  return (
    <div ref={ref}>
      <div role="list" aria-label={`${ariaLabel}. Bars from ${format(min)} to ${format(max)}.`} className="-mx-2">
        {fit.shown.map((r, i) => {
          const below = isNum(r.value) && r.value < 0 && min < 0;
          const c = below && negativeColor ? negativeColor : r.color ?? color;
          // A bar grows out of the zero line: rightwards for a positive value, leftwards (anchored
          // on its right edge) for a negative one in a signed ranking.
          const w = isNum(r.value) && (r.value > 0 || below) ? Math.abs(X(r.value) - zeroX) : 0;
          const anchor: React.CSSProperties = below ? { right: `${100 - zeroX}%` } : { left: `${zeroX}%` };
          const name = said(r.label, r.sub, r.valueLabel, r.aside, r.tickLabel);
          const cells = (
            <>
              <span className="block min-w-0" aria-hidden="true">
                <span className="block truncate" title={r.label} style={{ fontSize: LABEL_FS, color: INK, fontWeight: r.selected ? 600 : 500 }}>{r.label}</span>
                {twoLine && r.sub && <span className="block truncate" title={r.sub} style={{ fontSize: SUB_FS, color: SUB }}>{r.sub}</span>}
              </span>
              <span aria-hidden="true" className="relative block" style={{ height: barH }}>
                {w > 0 && <span className="absolute top-0 bottom-0" style={{
                  ...barFill(c, r.hatched, below), ...anchor, width: `${w}%`, transition: tween("width"),
                }} />}
                {min < 0 && <span className="absolute w-px -top-[2px] -bottom-[2px]" style={{ left: `${zeroX}%`, background: RULE }} />}
                {isNum(r.tick) && r.tick >= min && (
                  <span className="absolute w-[2px] -top-[3px] -bottom-[3px]" title={r.tickLabel}
                    style={{ left: `calc(${X(r.tick)}% - 1px)`, background: INK, opacity: 0.75 }} />
                )}
              </span>
              <span aria-hidden="true" className="block min-w-0 truncate text-right tabular-nums" style={{ fontSize: VALUE_FS }}
                title={r.aside ? `${r.valueLabel} · ${r.aside}` : r.valueLabel}>
                <span className="font-semibold" style={{ color: INK }}>{r.valueLabel}</span>
                {asides && r.aside && <span style={{ color: SUB }}> · {r.aside}</span>}
              </span>
            </>
          );
          const cls = "grid items-center gap-x-2.5 w-full text-left rounded-control px-2";
          const style: React.CSSProperties = { gridTemplateColumns: cols, height: fit.rowH, background: r.selected ? SEL_BG : undefined };
          const head = heads[i];
          return (
            <div role="listitem" key={r.key}>
              {head && <GroupCaption head={head} />}
              {r.onClick ? (
                <button type="button" onClick={r.onClick} aria-label={name} className={`hcg-row ${cls}`} style={style}>{cells}</button>
              ) : (
                <div className={cls} style={style} title={name}><span className="sr-only">{name}</span>{cells}</div>
              )}
            </div>
          );
        })}
        {fit.hidden > 0 && <div className="px-2"><MoreRows n={fit.hidden} onMore={onMore} /></div>}
      </div>
      <RowStyles />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Waterfall
// ─────────────────────────────────────────────────────────────────────────────
export type WaterStep = {
  key: string;
  label: string;
  /** A total's amount, or a change's (negative for a loss). */
  value: number;
  /** A total starts at zero; a delta floats from where the step before it ended. */
  kind: "total" | "delta";
  color: string;
  hatched?: boolean;
  /** The figure on the face: "₹ 182.55 L", "−₹ 78.08 L". */
  valueLabel: string;
  /** A short line under the figure: "42.77% of proposed". */
  note?: string;
  /** The step becomes a button (open that part's drawer). */
  onClick?: () => void;
};

/** The ₹ 0 · end axis under the bridge: its height and its labels' size, px; the gap between a
 *  row's three columns (gap-x-2.5). */
const WATER_AXIS_H = 16, AXIS_FS = 11, ROW_GAP_X = 10;

export function Waterfall({ steps, format, ariaLabel }: {
  steps: WaterStep[];
  /** Prints the axis ends. */
  format: (v: number) => string;
  ariaLabel: string;
}) {
  const panel = usePanel();
  const [ref, measured] = useWidth<HTMLDivElement>(360);
  const W = panel ? panel.size.w : measured;

  // Where each bar runs: a total from zero to its amount; a change from the running total.
  let run = 0;
  const spans = steps.map((s) => {
    if (s.kind === "total") { run = s.value; return { from: 0, to: s.value }; }
    const from = run;
    run += s.value;
    return { from, to: run };
  });
  const ends = spans.flatMap((sp) => [sp.from, sp.to]);
  const top = niceCeil(Math.max(0, ...ends));
  const least = Math.min(0, ...ends);
  const bottom = least < 0 ? -niceCeil(-least) : 0;
  const X = (v: number) => ((v - bottom) / (top - bottom)) * 100;
  // Every step shows: a bridge with a step missing would not add up.
  const rowH = panel ? clamp(Math.floor((panel.size.h - WATER_AXIS_H) / Math.max(1, steps.length)), 16, 44) : 36;
  const twoLine = rowH >= 30 && W >= NARROW_W && steps.some((s) => s.note);
  const barH = Math.min(BAR_PX + 2, Math.max(8, rowH - 8));
  const labelW = clamp(Math.max(0, ...steps.map((s) => textW(s.label, LABEL_FS))) + 8, 56, W * 0.34);
  const valueW = clamp(Math.max(0, ...steps.map((s) => Math.max(textW(s.valueLabel, VALUE_FS), twoLine && s.note ? textW(s.note, SUB_FS) : 0))) + 4, 40, W * 0.34);
  const cols = `${labelW}px minmax(0,1fr) ${valueW}px`;
  const gapTop = (rowH - barH) / 2;
  // The dashed line that carries one step's end down to the next step's start, drawn half in
  // each row: from the bar's edge to the row's edge.
  const connector = (x: number, edge: "top" | "bottom") => (
    <span aria-hidden="true" className="absolute w-0" style={{
      left: `${x}%`, height: gapTop, borderLeft: `1px dashed ${RULE}`, ...(edge === "top" ? { top: -gapTop } : { bottom: -gapTop }),
    }} />
  );
  // The axis ends and ₹ 0 that fit the plot without touching: the far end first (it gives the
  // scale), then the near end, then ₹ 0 inside a bridge that dips below it.
  const plotW = W - labelW - valueW - 2 * ROW_GAP_X;
  const axisLabels = fitAxisLabels([
    { text: format(top), at: 100 },
    { text: format(bottom), at: 0 },
    ...(bottom < 0 ? [{ text: format(0), at: X(0) }] : []),
  ], plotW, AXIS_FS);

  if (!steps.length) return <div ref={ref} />;

  return (
    <div ref={ref}>
      <div role="list" aria-label={`${ariaLabel}. Bars from ${format(bottom)} to ${format(top)}.`} className="-mx-2">
        {steps.map((s, i) => {
          const sp = spans[i];
          const lo = Math.min(sp.from, sp.to), hi = Math.max(sp.from, sp.to);
          // A change that adds is a gain, whatever the step's own colour says.
          const c = s.kind === "delta" && s.value > 0 ? FILL.sage : s.color;
          const runsLeft = s.kind === "delta" && s.value < 0;
          const name = said(s.label, s.valueLabel, s.note);
          const cells = (
            <>
              <span aria-hidden="true" className="truncate" title={s.label} style={{ fontSize: LABEL_FS, color: INK, fontWeight: s.kind === "total" ? 600 : 500 }}>{s.label}</span>
              <span aria-hidden="true" className="relative block" style={{ height: barH }}>
                {i > 0 && connector(X(spans[i - 1].to), "top")}
                <span className="absolute top-0 bottom-0" style={{
                  ...barFill(c, s.hatched, runsLeft), left: `${X(lo)}%`, width: `${X(hi) - X(lo)}%`,
                  transition: tween("left", "width"),
                }} />
                {i < steps.length - 1 && connector(X(sp.to), "bottom")}
              </span>
              <span aria-hidden="true" className="block min-w-0 text-right tabular-nums">
                <span className="block truncate font-semibold" style={{ fontSize: VALUE_FS, color: INK }}>{s.valueLabel}</span>
                {twoLine && s.note && <span className="block truncate" title={s.note} style={{ fontSize: SUB_FS, color: SUB }}>{s.note}</span>}
              </span>
            </>
          );
          const cls = "grid items-center gap-x-2.5 w-full text-left rounded-control px-2";
          const style: React.CSSProperties = { gridTemplateColumns: cols, height: rowH };
          return (
            <div role="listitem" key={s.key}>
              {s.onClick ? (
                <button type="button" onClick={s.onClick} aria-label={name} className={`hcg-row ${cls}`} style={style}>{cells}</button>
              ) : (
                <div className={cls} style={style} title={name}><span className="sr-only">{name}</span>{cells}</div>
              )}
            </div>
          );
        })}
        <div aria-hidden="true" className="grid gap-x-2.5 px-2" style={{ gridTemplateColumns: cols, height: WATER_AXIS_H }}>
          <span />
          <span className="relative block tabular-nums" style={{ fontSize: AXIS_FS, color: SUB, borderTop: `1px solid ${RULE}` }}>
            {axisLabels.map((l) => (
              <span key={l.at} className={`absolute top-[2px] whitespace-nowrap ${l.anchor === "middle" ? "-translate-x-1/2" : ""}`}
                style={l.anchor === "start" ? { left: 0 } : l.anchor === "end" ? { right: 0 } : { left: `${l.at}%` }}>{l.text}</span>
            ))}
          </span>
          <span />
        </div>
      </div>
      <RowStyles />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PartBar
// ─────────────────────────────────────────────────────────────────────────────
export type Part = {
  key: string;
  label: string;
  /** The part's share of the whole, % as the API sends it; null when it has none. */
  share: number | null;
  /** The part's amount on the face: "₹ 11.86 L". */
  valueLabel: string;
  color: string;
  hatched?: boolean;
};

/** A part's share is printed inside it when it has this many px, and only on a fill where its
 *  ink reads at 4.5:1 (ledger/ink labelInkOn); the legend under the bar always prints it. */
const PART_LABEL_PX = 30;
/** The ink a part's share wears inside it, or null when it stays in the legend only. */
const partInk = (p: Pick<Part, "color" | "hatched">) => (p.hatched ? INK : labelInkOn(p.color));

export function PartBar({ parts, whole, ariaLabel }: {
  parts: Part[];
  /** What the whole bar stands for: "the bill cost of out-of-formulary brands". */
  whole: string;
  ariaLabel: string;
}) {
  const [ref, W] = useWidth<HTMLDivElement>(360);
  // Shares that do not add up to 100% leave the rest of the bar as track: nothing is invented.
  let at = 0;
  const laid = parts.map((p) => {
    const share = isNum(p.share) ? clamp(p.share, 0, 100 - at) : 0;
    const left = at;
    at += share;
    return { ...p, share, left };
  });
  const lastKey = [...laid].reverse().find((p) => p.share > 0)?.key;

  return (
    <div ref={ref} role="img" aria-label={`${ariaLabel}: ${parts.map((p) => `${p.label} ${pct(p.share, 1)}, ${p.valueLabel}`).join("; ")}. The whole bar is ${whole}.`}>
      <div aria-hidden="true" className="relative h-[18px] overflow-hidden" style={{ background: TRACK }}>
        {laid.map((p) => {
          if (p.share <= 0) return null;
          const ink = partInk(p);
          return (
          <span key={p.key} className="absolute top-0 bottom-0 flex items-center justify-center text-meta leading-none font-semibold tabular-nums overflow-hidden"
            style={{
              ...fillOf(p.color, p.hatched), left: `${p.left}%`, width: `${p.share}%`,
              color: ink ?? undefined,
              // The Edge Rule: a 1px outline in the part's edge, a 2px surface gap before the next.
              borderRight: p.key !== lastKey ? `2px solid ${CARD}` : undefined,
              boxShadow: `inset 0 0 0 1px ${edgeOf(p.color)}`,
              transition: tween("left", "width"),
            }}>
            {ink && (p.share / 100) * W >= PART_LABEL_PX ? `${Math.round(p.share)}%` : null}
          </span>
          );
        })}
      </div>
      <div aria-hidden="true" className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] tabular-nums" style={{ color: SUB }}>
        {parts.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Swatch color={p.color} hatched={p.hatched} />
            <span style={{ color: INK }}>{p.label}</span>
            <b style={{ color: INK }}>{pct(p.share, 1)}</b>
            <span>· {p.valueLabel}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
