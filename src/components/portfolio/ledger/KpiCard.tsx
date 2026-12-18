"use client";
// The chips the Formulary & Spend panels and drawer headers carry beside a figure: the change
// since the comparison period (DeltaChip, and deltaText for an accessible name), where the
// figure stands against its budget (StatusChip) and where it comes from (SourceBadge). Spans
// only, so each can sit inside a panel's button. All three are squared badges (2px corners): a
// status tint (or the neutral surface-tint) with the words in its ink, no outline.
import React from "react";
import { SUB, edgeOf, HUE_INK } from "./kit";
import { COLORS } from "@/styles/tokens";
import {
  DELTA_THRESHOLD, SOURCE_LABEL, STATUS_COLOR, STATUS_INK, STATUS_LABEL, STATUS_TINT, TONE_COLOR, TONE_WORD, deltaTone, sourceKind, sourceNote,
  type DeltaUnit, type GoodWhen, type SourceOf, type Status,
} from "./status";
import { lakhs } from "./format";

export type DeltaProps = {
  /** Current minus comparison, in `unit`. */
  value: number;
  unit: DeltaUnit;
  goodWhen: GoodWhen;
  /** "vs Jul-26". */
  vsLabel: string;
  threshold?: number;
};

// Rupee changes in lakhs, as the cards print their figures.
const magnitude = (v: number, unit: DeltaUnit) =>
  unit === "pts" ? `${v.toFixed(2)} pts` : unit === "pct" ? `${v.toFixed(1)}%` : lakhs(v);

/** The words a delta chip says, for the chip itself and for a card's accessible name. */
export function deltaText({ value, unit, goodWhen, vsLabel, threshold }: DeltaProps): string {
  const tone = deltaTone(value, goodWhen, threshold ?? DELTA_THRESHOLD[unit]);
  if (tone === "flat") return `no change ${vsLabel}`;
  return `${value > 0 ? "up" : "down"} ${magnitude(Math.abs(value), unit)} ${vsLabel}${tone === "neutral" ? "" : `, ${TONE_WORD[tone]}`}`;
}

/** A delta's wash: the status tint of its tone, the neutral surface-tint when it says nothing good
 *  or bad (every ink clears 4.5:1 on its wash). */
const TONE_TINT = { good: COLORS["good-tint"], bad: COLORS["bad-tint"], flat: COLORS["surface-tint"], neutral: COLORS["surface-tint"] } as const;

/** A change since the comparison period. Arrow and words carry the direction; colour adds
 *  whether that direction is good for this measure. */
export function DeltaChip(props: DeltaProps) {
  const { value, unit, goodWhen, vsLabel, threshold } = props;
  const tone = deltaTone(value, goodWhen, threshold ?? DELTA_THRESHOLD[unit]);
  const flat = tone === "flat";
  // 22px tall: 3px above and below a 16px line of meta words (12px, the floor for anything read).
  return (
    <span className="inline-flex items-center gap-1 rounded-mark px-2 py-[3px] text-meta font-semibold tnum whitespace-nowrap"
      style={{ color: TONE_COLOR[tone], background: TONE_TINT[tone] }}>
      <span aria-hidden="true">{flat ? "=" : value > 0 ? "▲" : "▼"}</span>
      <span aria-hidden="true">{flat ? `no change ${vsLabel}` : `${magnitude(Math.abs(value), unit)} ${vsLabel}`}</span>
      <span className="sr-only">{deltaText(props)}</span>
    </span>
  );
}

export function StatusChip({ status, label }: { status: Status; label?: string }) {
  if (status === "none") return null;
  const c = STATUS_COLOR[status];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-mark px-2 py-[3px] text-meta font-semibold whitespace-nowrap"
      style={{ color: STATUS_INK[status], background: STATUS_TINT[status] }}>
      <span aria-hidden="true" className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: edgeOf(c) }} />
      {label ?? STATUS_LABEL[status]}
    </span>
  );
}

/** Where a figure comes from. Computed is the default; figures from HCG's MIS and the app's
 *  estimates are marked so they are never mistaken for recomputed ones. A SourceSpec gives the
 *  tooltip its section's own words (purchases, an estimated definition). */
export function SourceBadge({ source, asOf }: { source: SourceOf; asOf?: string | null }) {
  const kind = sourceKind(source);
  const c = kind === "estimate" ? HUE_INK.butter : SUB;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-mark px-2 py-[2px] text-meta font-semibold whitespace-nowrap" title={sourceNote(source)}
      style={{ color: c, background: kind === "estimate" ? COLORS["watch-tint"] : COLORS["surface-tint"] }}>
      <span aria-hidden="true" className="inline-block w-[7px] h-[7px] rounded-full"
        style={{ border: `1px ${kind === "computed" ? "solid" : "dashed"} ${c}`, background: kind === "computed" ? c : "transparent" }} />
      {SOURCE_LABEL[kind]}
      {asOf && <span className="font-medium">· data as of {asOf}</span>}
    </span>
  );
}
