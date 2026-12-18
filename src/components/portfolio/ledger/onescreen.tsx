"use client";
// One-screen overviews. HCG's own Power BI dashboards, and the hospital formulary-compliance and
// spend dashboards it pointed to, show most of their charts on one screen instead of a page of
// cards to scroll. The Formulary and Spend overviews are framed the same way:
//
//   OneScreenShell — the dashboards' page frame (components/hcg/PageFrame at the full width):
//                    PageBar, FilterStrip, then the content. On an Overview tab (`fit`) it is
//                    exactly the viewport below the app header, and the content row takes whatever
//                    the bar and the strip leave; on a table tab it is a normal scrolling page
//                    under the same bar and strip.
//   OneScreenGrid  — the content of an Overview: 12 columns × 3 rows of panels in fit mode; a
//                    one- or two-column stack that scrolls everywhere else.
//   Place          — where a panel sits in fit mode, typed. It travels through CSS variables, so
//                    no class name has to be generated per placement (Tailwind only sees fixed
//                    class names).
//   PanelSkeleton  — a panel's loading placeholder, in the panel's own place, so nothing jumps
//                    when the answer arrives.
//   PanelNotice    — a panel that holds a Notice in its place (its own answer failed, or there is
//                    nothing to draw): the others keep drawing.
//   ChartBand      — a band of the same panels at the top of a tab that scrolls (Brand rules:
//                    the measures, their trend and hospitals over the tables).
//
// Fit mode is the `fit:` variant in globals.css: at least 1280px wide and 760px tall. A grid that
// scrolls instead (fixed row heights) marks itself data-scroll-grid and places its panels from
// the width alone (the `scrollgrid:` variant), since it never has to fit the height. Below
// either (1366×768 laptops on a one-screen page, tablets, phones) the same panels stack in DOM
// order, which is therefore
// the priority order: the key figure, the trend, the composition, the split, where the unit
// stands, then the lists. Two abreast, a half-width panel moves up into a cell a full-width one
// would leave empty (a key figure followed by its trend), rather than leave a hole in the page.
import React from "react";
import PageFrame from "@/components/hcg/PageFrame";

/** A panel's place in the fit grid, 1-based: column `col` spanning `span` of 12, row `row`
 *  spanning `rows` (1 unless set) of 3. `minH` is its height in px when the page stacks (240
 *  unless set): a list that needs room, such as the ranking of every unit, asks for more. */
export type Place = { col: number; span: number; row: number; rows?: number; minH?: number };

export const GRID_COLS = 12;

/** A panel at least half the grid wide, or more than one row tall, takes both columns of the
 *  two-column stack. */
const isBig = (p: Place) => p.span >= GRID_COLS / 2 || (p.rows ?? 1) > 1;

// Whole class names only (no class glued to an interpolation), so Tailwind's scanner sees each.
// The `scrollgrid:` copies place a panel inside a data-scroll-grid grid at the fit width whatever
// the height; anywhere else they never match, so the one-screen pages are unchanged.
const PLACED = "min-w-0 min-h-[var(--panel-min,240px)] fit:min-h-0 fit:[grid-column:var(--c)] fit:[grid-row:var(--r)]"
  + " scrollgrid:min-h-0 scrollgrid:[grid-column:var(--c)] scrollgrid:[grid-row:var(--r)]";
const PLACED_BIG = `${PLACED} md:col-span-2`;

/** The class names and CSS variables that put an element in `p`'s place. In fit mode (or in a
 *  scroll grid at the fit width) the placement comes from --c / --r; in the stack it is ignored
 *  and --panel-min sets the height. (The `fit:` and `scrollgrid:` rules are emitted after the
 *  `md:` ones, so they win where both match.) */
export function placeProps(p: Place): { className: string; style: React.CSSProperties } {
  return {
    className: isBig(p) ? PLACED_BIG : PLACED,
    style: {
      "--c": `${p.col} / span ${p.span}`,
      "--r": `${p.row} / span ${p.rows ?? 1}`,
      ...(p.minH ? { "--panel-min": `${p.minH}px` } : {}),
    } as React.CSSProperties,
  };
}

export function OneScreenShell({ fit, bar, filters, children }: {
  /** An Overview tab: one screen on a desktop. Table tabs pass false and scroll as pages do. */
  fit: boolean;
  /** The PageBar. */
  bar: React.ReactNode;
  /** The FilterStrip. */
  filters: React.ReactNode;
  children: React.ReactNode;
}) {
  return <PageFrame fit={fit} width="full" bar={bar} filters={filters}>{children}</PageFrame>;
}

/** A panel that holds a Notice in its own place, so its neighbours keep drawing and the grid keeps
 *  its shape: the error (with Try again) when its answer failed, the empty state when there is
 *  nothing to draw. */
export function PanelNotice({ place, title, children }: { place: Place; title: string; children: React.ReactNode }) {
  const p = placeProps(place);
  return (
    <section aria-label={title} className={`${p.className} flex flex-col gap-3 overflow-auto rounded-card border border-rule bg-surface p-4`} style={p.style}>
      <h2 className="text-body-sm font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function PanelSkeleton({ place }: { place: Place }) {
  const p = placeProps(place);
  return <div aria-hidden="true" className={`${p.className} rounded-card bg-skeleton animate-pulse`} style={p.style} />;
}

/** How an answer still on screen while a new one loads is drawn: dimmed (with aria-busy on it). */
export const staleStyle = (stale: boolean): React.CSSProperties => ({ opacity: stale ? 0.6 : 1, transition: "opacity .2s ease" });

export function OneScreenGrid({ ariaLabel, loading = false, stale = false, skeleton = [], rows, children }: {
  /** What the grid shows, for screen readers: "Formulary compliance, KR Bangalore, Aug-26". */
  ariaLabel: string;
  /** The three rows' heights in fit mode, when they are not equal (a short row of headline
   *  figures above two of charts): a grid-template-rows value. */
  rows?: string;
  /** No answer yet: the skeleton's places are drawn instead of the panels. */
  loading?: boolean;
  /** A new answer is loading while the last one stays on screen, dimmed. */
  stale?: boolean;
  /** The places of the panels that will arrive. */
  skeleton?: Place[];
  children: React.ReactNode;
}) {
  return (
    <div role="region" aria-label={ariaLabel} aria-busy={loading || stale || undefined}
      className="grid gap-3 md:gap-4 grid-cols-1 md:grid-cols-2 md:grid-flow-dense fit:grid-cols-12 fit:[grid-template-rows:var(--grid-rows,repeat(3,minmax(0,1fr)))] fit:h-full fit:min-h-0"
      style={{ ...staleStyle(stale), ...(rows ? { "--grid-rows": rows } : {}) } as React.CSSProperties}>
      {loading ? skeleton.map((p) => <PanelSkeleton key={`${p.row}-${p.col}`} place={p} />) : children}
    </div>
  );
}

/** A band of chart panels at the top of a tab that scrolls (its tables below): the overviews'
 *  twelve columns from 1280px wide whatever the screen's height (a scroll grid), `rows` rows each
 *  `height` px tall; narrower, the same panels stack one or two abreast in DOM order, as on the
 *  overviews. */
export function ChartBand({ ariaLabel, height, rows = 1, stale = false, children }: {
  ariaLabel: string;
  /** Each row's height, px. */
  height: number;
  rows?: number;
  /** A new answer is loading while the last one stays on screen, dimmed. */
  stale?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div role="region" aria-label={ariaLabel} aria-busy={stale || undefined} data-scroll-grid=""
      className="grid gap-3 md:gap-4 grid-cols-1 md:grid-cols-2 md:grid-flow-dense scrollgrid:grid-cols-12 scrollgrid:[grid-template-rows:var(--band-row)]"
      style={{ ...staleStyle(stale), "--band-row": `repeat(${rows}, ${height}px)` } as React.CSSProperties}>
      {children}
    </div>
  );
}
