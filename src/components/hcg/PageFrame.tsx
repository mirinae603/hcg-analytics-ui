"use client";
// The frame of every screen (DESIGN.md "The One Frame Rule"): on the white page, the PageBar
// (the page's <h1>, its (i), its tabs, the source), then the FilterStrip when the page has scope,
// then the content. Two shapes:
//   fit     — an overview: exactly the viewport below the app header on a desktop that is wide and
//             tall enough (the `fit:` variant, 1280×760), the content row taking what the bar and
//             the strip leave; below that size it scrolls like any page. With `fitShort` (Home,
//             whose KPI cards need less height than a chart grid) the frame marks
//             <html data-fit-short> and `fit:` holds from 600px tall (globals.css).
//   scroll  — a detail page: its column at most 1440px wide, centred (`width="page"`), or the
//             whole width (`"full"`, the dashboards' table tabs, so their bar does not move when
//             the reader switches from the overview).
// The frame paints its own white ground and padding (16px on a phone, 24px from 768px); the signed-in
// layout drops its padding around it (data-page-frame), so no page bleeds with negative margins.
// Heights use the measured --app-header-h, never a guessed header height.
import React, { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useState } from "react";

type FrameApi = {
  /** The id of the content: the page bar's tabs control it. */
  contentId: string;
  /** The page bar names its open tab, which labels the content. */
  setLabelledBy: (id: string | null) => void;
};

const FrameContext = createContext<FrameApi | null>(null);

/** The frame the page bar sits in, or null outside one. */
export const usePageFrame = (): FrameApi | null => useContext(FrameContext);

// Sized to the viewport below the header (AppHeader writes --app-header-h). svh, not dvh: dvh
// resizes as a phone's address bar slides, which would re-lay the grid while scrolling.
const FIT_OUTER = "fit:h-[calc(100svh-var(--app-header-h))] fit:overflow-hidden";
const FIT_ROWS = { withStrip: "fit:h-full fit:grid fit:grid-rows-[auto_auto_minmax(0,1fr)]", bare: "fit:h-full fit:grid fit:grid-rows-[auto_minmax(0,1fr)]" };
// The bar and the strip each sit in ONE slot, whatever they render: the PageBar draws its row and,
// with sub-tabs (Spend's Overview | Brands | Doctors), a second element beside it. Unwrapped, that
// element took the strip's grid row, the strip the content's 1fr row, and the panels an implicit
// auto row, so on one screen they shrank to their titles. A slot stacks its parts as the column did.
const SLOT = "flex min-w-0 flex-col gap-y-3";

export default function PageFrame({ bar, filters, fit = false, fitShort = false, width = "page", children }: {
  /** The PageBar. */
  bar: React.ReactNode;
  /** The FilterStrip, when the page has scope. */
  filters?: React.ReactNode;
  /** An overview: one screen on a desktop. */
  fit?: boolean;
  /** With `fit`: one screen from 600px tall rather than 760px (Home's compact KPI cards). */
  fitShort?: boolean;
  /** A scrolling page's column: at most 1440px, or the full width. */
  width?: "page" | "full";
  children: React.ReactNode;
}) {
  const contentId = useId();
  const [labelledBy, setLabelledBy] = useState<string | null>(null);
  const api = useMemo(() => ({ contentId, setLabelledBy }), [contentId]);

  // While an overview is on one screen the AI Analyst's launcher docks at the end of the
  // PageBar (AiFloater, `onescreen:`), off the bottom-right panel it would otherwise cover.
  useEffect(() => {
    if (!fit) return;
    const root = document.documentElement;
    root.dataset.onescreen = "fit";
    return () => { delete root.dataset.onescreen; };
  }, [fit]);
  // Before the first paint, so a short screen never shows the stacked layout for a frame.
  useLayoutEffect(() => {
    if (!fit || !fitShort) return;
    const root = document.documentElement;
    root.dataset.fitShort = "";
    return () => { delete root.dataset.fitShort; };
  }, [fit, fitShort]);

  const column = fit ? (filters ? FIT_ROWS.withStrip : FIT_ROWS.bare) : width === "page" ? "mx-auto w-full max-w-[1440px]" : "";
  return (
    <div data-page-frame="" className={`bg-surface px-4 pt-3 pb-4 md:px-6 min-h-[calc(100svh-var(--app-header-h))] ${fit ? FIT_OUTER : ""}`}>
      <div className={`flex flex-col gap-y-3 ${column}`}>
        <FrameContext.Provider value={api}>
          <div data-frame-slot="bar" className={SLOT}>{bar}</div>
          {filters && <div data-frame-slot="filters" className={SLOT}>{filters}</div>}
          <div data-frame-slot="content" id={contentId} role={labelledBy ? "tabpanel" : undefined} aria-labelledby={labelledBy ?? undefined}
            className={fit ? "min-w-0 fit:min-h-0" : "min-w-0"}>
            {children}
          </div>
        </FrameContext.Provider>
      </div>
    </div>
  );
}
