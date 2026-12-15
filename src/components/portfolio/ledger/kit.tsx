"use client";
// The shared "ledger" kit: the surfaces, ink and chart hues every dashboard, landing and KPI page
// draws in, and the small parts they share (Card and Head, the readout, the hatch, the skeleton).
// The values are the design tokens (src/styles/tokens.ts, DESIGN.md): since round 3 (15-12-2026)
// white surfaces framed by 1px hairlines, neutral ink, and the pastel chart families.
import React, { createContext, useState } from "react";
import { InfoPopover } from "@/components/hcg/InfoPopover";
import { CHART_FAMILIES, COLORS, DURATION, EASE as TOKEN_EASE, FAMILY, RAMPS, SERIES as TOKEN_SERIES, type ChartFamily, type FamilySteps } from "@/styles/tokens";
import { compactRupees } from "@/lib/money";
import { edgeOf, inkOn, labelInkOn, tint } from "./ink";

// ─────────────────────────────────────────────────────────────────────────────
// Surfaces and ink: white cards framed by a 1px rule on the white page, neutral (zinc) ink and
// labels. The names here are the ones the dashboards import. Text tokens clear WCAG AA (4.5:1) on
// every ground they sit on: INK 14.9:1 on white, SUB 6.0:1 on white and 5.3:1 on SEL_BG.
// ─────────────────────────────────────────────────────────────────────────────
export const CARD = COLORS.surface;
export const INK = COLORS.ink, SUB = COLORS.sub, LINE = COLORS.line, RULE = COLORS.rule;
/** The track a share bar runs in. */
export const TRACK = COLORS["bar-track"];
/** The wash a selected row or month, or a table's total, sits on: a neutral grey step. */
export const SEL_BG = COLORS.selected;
/** The one accent (HCG magenta) for what is not data: an active mark, a narrowed control, the
 *  analyst's dot. Never a chart, legend, heat map or status (DESIGN.md "The Accent Is Never Data"). */
export const ACCENT = COLORS.accent;
//
// The chart hues (DESIGN.md "Chart hues", round 2): ten pastel FAMILIES (tokens.ts), each a FILL
// (the mark), an EDGE (what carries its meaning against the card: a bar's 2px cap, a segment's 1px
// outline, a line, a dot's ring, the selected month's whole bar) and an INK (its words). A fill is
// under 3:1 on white, so it never carries meaning alone: the chart components draw the edge with
// edgeOf(fill) (The Edge Rule). Only charcoal INK sits on a fill (The Ink On Pastel Rule). One job
// per family, the same on every screen:
//   sage      good · formulary · met budget · margin earned · in stock · the brand used
//             (classes inside formulary — restricted, preferred for scheme — wear EDGE.sage)
//   butter    watch · within budget · estimated (always beside its words)
//   coral     bad · out of formulary · below budget · money missed or paid extra · a one-measure
//             ranking on the Compliance Dashboard
//   CORAL_WASH what HCG's list proposes (margin possible, suggested spend), a dashed coral edge
//   stone     non-formulary (hatched outside a ratio) · a cost or count bar · a budget beside an actual
//   lavender  consumables          mist  not in the Item Master · no alternative
//   sky       IP · a one-measure bar on Other analytics          apricot  OP
//   aqua      cash & TPA · generic · duplicate molecules          rose     scheme (GOV) · branded
//   A rate (compliance %, margin %, % missed) is an INK line or bar, and only ever a rate.
// The validation (contrast, and CIEDE2000 under Machado CVD simulation) is DESIGN.md's tables and
// tests/dashboard/chartPalette, which pins the few pairs under 8 and the non-colour cue each carries.
export { CHART_FAMILIES, type ChartFamily } from "@/styles/tokens";
const steps = (k: keyof FamilySteps) => Object.fromEntries(CHART_FAMILIES.map((f) => [f, FAMILY[f][k]])) as Record<ChartFamily, string>;
/** A family's pastel fill: what a bar, segment, slice, cell or chip is painted. */
export const FILL = steps("fill");
/** A family's edge: caps, outlines, lines, rings, the selected month (≥ 3.36:1 on white and surface-sunk). */
export const EDGE = steps("edge");
/** A family's ink: the hue as words (a status, a delta, a badge), ≥ 4.5:1 on white and surface-sunk. */
export const HUE_INK = steps("ink");
/** What HCG's list proposes, behind what was earned: drawn with a dashed coral edge. */
export const CORAL_WASH = COLORS["chart-coral-wash"];
/** The heat-map ramps (lightest first; step 5 is the family fill). */
export { RAMPS };
/** A chart's value gridlines; the zero baseline is RULE. */
export const GRIDLINE = COLORS.gridline;
/** Things with no hue of their own, in order (fills). Taken in order, never cycled. */
export const SERIES = TOKEN_SERIES;
/** The series fill of the `i`-th thing (0-based), the last one past the end. */
export const seriesCol = (i: number): string => SERIES[Math.min(Math.max(0, i), SERIES.length - 1)];

/** The pulse a loading placeholder is drawn in. */
export const SKELETON = COLORS.skeleton;
export const EASE = TOKEN_EASE;
/** A chart's marks are drawn whole on the first paint (DESIGN.md "The Right-Away Figure Rule");
 *  when the data changes they move to the new values in one short step, no stagger:
 *  tween("width") → "width 200ms <ease>". */
export const tween = (...props: string[]) => props.map((p) => `${p} ${DURATION.tween}ms ${EASE}`).join(", ");

/** A chart label's short rupee figure ("₹12.9Cr", "₹98.5L"): lib/money compactRupees. */
export const inr = compactRupees;
export const pct1 = (v: number) => `${(Number(v) || 0).toFixed(1)}%`;
export const num = (v: number) => Math.round(Number(v) || 0).toLocaleString("en-IN");
export const nm = (s: string, n = 26) => (s && s.length > n ? s.slice(0, n - 1) + "…" : s || "—");

/** A token as a wash, and the ink a label on a fill wears: ledger/ink (pure, so tests can run it). */
export { tint, inkOn, labelInkOn, edgeOf };

/** True inside a Card: a table there drops its own frame (cards are never nested). */
export const InCardContext = createContext(false);

/** A card is white with a 1px rule frame and no shadow (DESIGN.md "Hairlines Not Shadows"): the
 *  hairline separates it from the white page, space separates its head from its body. */
export function Card({ className = "", children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div className={`led-card rounded-card h-full border border-rule bg-surface ${className}`}>
      <div className="p-5 md:p-6"><InCardContext.Provider value>{children}</InCardContext.Provider></div>
    </div>
  );
}
/** A card's head (DESIGN.md "Card + Head"): its title (section role, the page's <h2>), a badge with
 *  the figure or the scope it covers, an optional one-line `note`, and `about`, the longer method
 *  (what a row is, how a share is worked out, what is left out) behind an (i), so the table starts
 *  high on the screen. Never an apology under a chart. */
export function Head({ label, badge, note, about }: {
  /** The title: words, or words with a leading icon chip. */
  label: React.ReactNode;
  /** "List total ₹ 1,234 L · compliance 95.89% · drugs only". */
  badge?: React.ReactNode;
  /** One line under the title. */
  note?: React.ReactNode;
  /** The method, in the (i) popover. */
  about?: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <div className="flex items-start justify-between gap-x-3 gap-y-1 flex-wrap">
        <div className="flex min-w-0 items-center gap-1">
          <h2 className="text-section text-ink [text-wrap:balance]">{label}</h2>
          {about && <InfoPopover topic={typeof label === "string" ? label : "this table"}>{about}</InfoPopover>}
        </div>
        {badge && <span className="text-meta text-sub tnum [text-wrap:pretty]">{badge}</span>}
      </div>
      {note && <p className="mt-1 text-meta text-sub [text-wrap:pretty]">{note}</p>}
    </div>
  );
}
/** Fixed-height crossfading readout, 8px under its chart with no rule (space separates it). No
 *  tooltip box exists on any of these pages, so nothing can flip at a viewBox edge and nothing
 *  reflows as digits change. */
export function Readout({ k, children, minH = 38 }: { k: React.Key; children: React.ReactNode; minH?: number }) {
  return (
    <div className="mt-2 text-[12.5px] tabular-nums" aria-live="polite" style={{ color: INK, minHeight: minH }}>
      <span key={k} style={{ animation: "ledFade 140ms ease both" }}>{children}</span>
    </div>
  );
}
/** The hatch of a figure outside a ratio (non-formulary, an estimate): 1px lines in the family's
 *  edge at 45°, 6px apart, over its fill. userSpaceOnUse so pitch and angle are pixel-identical
 *  everywhere. `color` is the fill, as everywhere in the kit. */
export function Hatch({ id, color }: { id: string; color: string }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
      <rect shapeRendering="crispEdges" width="6" height="6" fill={color} />
      <line x1="0" y1="0" x2="0" y2="6" stroke={edgeOf(color)} strokeWidth="1" />
    </pattern>
  );
}
/** The same hatch as a CSS fill, for bars drawn with divs and spans. */
export const hatchFill = (color: string) => `repeating-linear-gradient(135deg, ${edgeOf(color)} 0 1px, ${color} 1px 6px)`;

/** A hand-built table's heading words (DESIGN.md "Table"): meta 600 in sub, sentence case, the
 *  head every KpiTable draws. The cell's padding and alignment are the table's own. */
export const TABLE_HEAD = "text-meta font-semibold text-sub";

/** Hover and focus for a chart row that is a button (a hospital, a brand, a part). styled-jsx
 *  injects one copy however many charts render it. */
export function RowStyles() {
  return (
    <style jsx global>{`
      .hcg-row{transition:background-color .15s ease}
      .hcg-row:hover{background:${COLORS["surface-tint"]}}
      .hcg-row:focus-visible{outline:2px solid ${ACCENT};outline-offset:-2px}
    `}</style>
  );
}

/** One mousemove on the <svg>; clientX → viewBox x → slot index. Never per-element listeners. */
export function useSlots(W: number, x0: number, slotW: number, n: number) {
  const [hi, setHi] = useState<number | null>(null);
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setHi(Math.max(0, Math.min(n - 1, Math.floor((x - x0) / slotW))));
  };
  return { hi, setHi, onMove, onLeave: () => setHi(null) };
}

export function Skeleton() {
  return <div className="rounded-card animate-pulse bg-skeleton" style={{ height: 420 }} />;
}
