"use client";
// The legend every ledger chart prints, and its 12px key. Its own module because both the
// charts and the one-screen panel draw it (a panel prints its chart's legend in its header), and
// the charts read the panel: a shared leaf keeps the two from importing each other.
// A legend always prints, and words stay in ink: colour only says which series a mark is.
import React, { useId } from "react";
import { CARD, Hatch, SUB, edgeOf } from "./kit";
import { textW } from "./scale";

/** A 12px square legend key: the mark's fill with a 1px border in its edge (The Edge Rule), so a
 *  pastel key reads on the card; `hatched` draws the 45° hatch of a figure outside the ratio. */
export function Swatch({ color, hatched = false }: { color: string; hatched?: boolean }) {
  const uid = useId().replace(/[:]/g, "");
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ flexShrink: 0 }}>
      {hatched && <defs><Hatch id={`sw-${uid}`} color={color} /></defs>}
      <rect shapeRendering="crispEdges" x="0.5" y="0.5" width="11" height="11" fill={hatched ? `url(#sw-${uid})` : color} stroke={edgeOf(color)} strokeWidth="1" />
    </svg>
  );
}

export type LegendItem = {
  key: string;
  label: string;
  color: string;
  hatched?: boolean;
  /** box = a bar or segment, line = a % line, dashed = a target line, tick = a target tick,
   *  dot = a value drawn as a dot (a % on an axis that does not start at zero). */
  shape?: "box" | "line" | "dashed" | "tick" | "dot";
};

/** The key's width: a line (and a tick, centred in the same box) needs room; a dot less. */
const keyW = (it: LegendItem) => (it.shape === "dot" ? 10 : !it.shape || it.shape === "box" ? 12 : 18);

function Key({ it }: { it: LegendItem }) {
  if (!it.shape || it.shape === "box") return <Swatch color={it.color} hatched={it.hatched} />;
  const w = keyW(it);
  return (
    <svg width={w} height="12" viewBox={`0 0 ${w} 12`} aria-hidden="true" style={{ flexShrink: 0 }}>
      {it.shape === "dot" && <circle cx={w / 2} cy="6" r="3.6" fill={it.color} stroke={edgeOf(it.color)} strokeWidth="1.2" />}
      {it.shape === "tick" && <line shapeRendering="crispEdges" x1={w / 2} y1="0" x2={w / 2} y2="12" stroke={edgeOf(it.color)} strokeWidth="2" />}
      {(it.shape === "line" || it.shape === "dashed") && (
        <line x1="1" y1="6" x2="17" y2="6" stroke={edgeOf(it.color)} strokeWidth={it.shape === "dashed" ? 1.4 : 1.5}
          strokeDasharray={it.shape === "dashed" ? "4 3" : undefined} />
      )}
      {/* A rate's point is a square, as on the chart (a status is a round dot). */}
      {it.shape === "line" && <rect shapeRendering="crispEdges" x="6" y="3" width="6" height="6" fill={CARD} stroke={edgeOf(it.color)} strokeWidth="1.5" />}
    </svg>
  );
}

/** Spans only, so a legend can also sit inside a card's button. `dense` keeps it on one line, for
 *  a panel header; 12px between items either way (round 2: room between them, not around). */
export function Legend({ items, dense = false }: { items: LegendItem[]; dense?: boolean }) {
  return (
    <span className={`flex items-center text-[11px] ${dense ? "flex-nowrap gap-x-3" : "flex-wrap gap-x-3 gap-y-1.5"}`} style={{ color: SUB }}>
      {items.map((it) => (
        <span key={it.key} className={`inline-flex items-center whitespace-nowrap ${dense ? "gap-1" : "gap-1.5"}`}>
          <Key it={it} />
          {it.label}
        </span>
      ))}
    </span>
  );
}

/** The gap between two legend items, px. */
export const LEGEND_GAP = 12;
/** Roughly how wide a dense legend prints (key, 4px, label, the gap to the next), to decide
 *  whether it fits a panel header. */
export const legendWidth = (items: LegendItem[]) => items.reduce((w, it) => w + keyW(it) + 4 + textW(it.label, 11) + LEGEND_GAP, 0);
