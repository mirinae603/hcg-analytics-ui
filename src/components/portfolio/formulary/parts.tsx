"use client";
// Shared pieces for the Formulary Compliance page: its colour law, the segmented pills the
// drawers and sub-tabs use, the slide-over the doctor/item drills open in, and the empty /
// error states. The last three are the app's shared components (components/hcg Segmented,
// ledger DetailDrawer, hcg Notice) behind the props this page's callers already use.
//
// COLOUR LAW on this page — one job per pastel family (DESIGN.md "Semantic jobs"), the same on
// every screen that draws HCG's buckets. Each is a FILL; the chart components draw its edge (the
// Edge Rule: caps, outlines, rings), and words stay in ink:
//   F_COL    = formulary spend (group A), the numerator (sage).
//   OOF_COL  = out-of-formulary spend (group B), the only other term in the ratio (coral).
//   NF_COL   = non-formulary spend (group C), OUTSIDE the ratio, so always hatched, never solid
//              (stone; sage/stone is a weak colour-blind pair, the hatch is its cue).
//   X_COL    = not in the Item Master (mist).
//   SCHEME_COL = the classes inside formulary (restricted / preferred for scheme): a part of
//              formulary, so the sage family's strong step (the sage edge as the fill).
//   RATE_COL = a rate (compliance %), and only ever a rate (INK).
import React from "react";
import { INK, SUB, FILL, EDGE, HUE_INK } from "@/components/portfolio/ledger/kit";
import { COLORS } from "@/styles/tokens";
import DetailDrawer from "@/components/portfolio/ledger/DetailDrawer";
import Segmented from "@/components/hcg/Segmented";

// The legend key and the tab-link pill now live in the ledger kit (the one-screen panels and
// drawers use them too); re-exported so this page's imports stand.
export { Swatch } from "@/components/portfolio/ledger/legend";
export { LinkButton } from "@/components/portfolio/ledger/panel";
// The full-width notice in place of a card's content is the app's one Notice now.
export { default as Notice } from "@/components/hcg/Notice";

export const F_COL = FILL.sage;
export const OOF_COL = FILL.coral;
export const RATE_COL = INK;
export const NF_COL = FILL.stone;
export const X_COL = FILL.mist;
export const SCHEME_COL = EDGE.sage;

/** "0.5 pts" — a gap from 100% on a bar scale. */
export const fmtPts = (v: number) => `${Number(v.toFixed(2))} pts`;

export const GROUP_COL: Record<string, string> = { A: F_COL, B: OOF_COL, C: NF_COL, X: X_COL };
export const GROUP_LABEL: Record<string, string> = { A: "Formulary", B: "Out of formulary", C: "Non formulary", X: "Not in Item Master" };

/** Brand-rule verdicts (Brand rules tab and its HCG guidelines card). `color` fills a verdict's
 *  bar; `ink` is the shade its words wear (4.5:1 on white). */
export const VERDICT: Record<string, { label: string; color: string; ink: string; note: string }> = {
  breach: { label: "Breach", color: OOF_COL, ink: COLORS["bad-ink"], note: "against HCG's guidelines" },
  watch: { label: "Watch", color: FILL.butter, ink: HUE_INK.butter, note: "a figure HCG reports" },
  info: { label: "Info", color: NF_COL, ink: SUB, note: "shown for information" },
};

export type PillOpt<T extends string> = { key: T; label: string; title?: string };

/** A segmented control (components/hcg/Segmented) under this page's name for it. `title` names
 *  the group for a screen reader and says why it is disabled. */
export function Pills<T extends string>({ value, options, onChange, disabled = false, title }: {
  value: T; options: PillOpt<T>[]; onChange: (v: T) => void; disabled?: boolean; title?: string;
}) {
  return <Segmented label={title ?? options.map((o) => o.label).join(" or ")} value={value} options={options} onChange={onChange} disabled={disabled} />;
}

/** The page's name on a downloaded table (table/DownloadCsv). */
export const FORMULARY_PAGE = "Formulary compliance";

/** The right-hand panel a table row's drill opens: the detail drawer in its single-view, wide
 *  form, so it traps and returns the focus like every other drawer. */
export function SlideOver({ open, onClose, eyebrow, title, sub, children }: {
  open: boolean; onClose: () => void; eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <DetailDrawer open={open} onClose={onClose} eyebrow={eyebrow} title={title} sub={sub} size="wide"
      tabs={[{ key: "detail", label: "Detail", render: () => children }]} />
  );
}
