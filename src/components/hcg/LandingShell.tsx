"use client";
// The landing pages' frame (Home, and from slices 4b–4d Inventory, Procurement, Consumption and
// Forecasting): one screen of charts, as HCG asked ("graphs, not cards of numbers"; DESIGN.md "The
// One Screen Rule"). PageFrame in fit mode, then:
//   PageBar     — the page's menu name as its <h1>, the (i) with what it shows, and on the right
//                 the sources' months and "data as of" from GET /meta/windows (useWindows);
//   ScopeStrip  — the hospital chip, the page's own chips and the selection in words;
//   OneScreenGrid of 6–9 ChartPanels, each opening its drawer, which ends on the way to the page
//                 that shows it in full (OpenPageLink).
// A failure of the page's one answer takes the grid's place as a Notice and the page scrolls; a
// panel with an answer of its own fails alone, in its place (onescreen PanelNotice).
import React from "react";
import Link from "next/link";
import { TbArrowUpRight } from "react-icons/tb";
import PageFrame from "./PageFrame";
import { buttonClass } from "./Button";
import ScopeStrip, { type ScopeFilters } from "./ScopeStrip";
import { sourcesLine } from "./sourcesLine";
import { PageBar } from "@/components/portfolio/ledger/pagebar";
import { OneScreenGrid, type Place } from "@/components/portfolio/ledger/onescreen";
import { dayLabel } from "@/components/portfolio/ledger/format";
import { useWindows } from "@/lib/useWindows";

/** The last line of a landing panel's drawer: the page that shows the figure in full. */
export function OpenPageLink({ href, name }: { href: string; name: string }) {
  return (
    <Link href={href} className={`${buttonClass("link-pill")} self-start`}>
      Open {name}
      <TbArrowUpRight size={13} aria-hidden="true" />
    </Link>
  );
}

export default function LandingShell({ title, about, sources = [], filters, hospital = true, grid, failure, children }: {
  /** The menu's name for the page (lib/appName PAGE_NAMES). */
  title: string;
  /** What the page shows and where its figures come from, behind the (i). */
  about: React.ReactNode;
  /** The sources' months for the bar's right end ("HIS sales Jun–Aug 2026"); "data as of" follows. */
  sources?: readonly (string | null | undefined)[];
  /** The page's own chips, after the hospital. */
  filters?: ScopeFilters;
  /** The hospital moves the figures (a chip leads the strip). */
  hospital?: boolean;
  grid: {
    /** What the grid shows, for screen readers: "Home, All hospitals". */
    ariaLabel: string;
    /** No answer yet: the skeleton's places are drawn instead of the panels. */
    loading?: boolean;
    /** A new answer is loading while the last one stays on screen, dimmed. */
    stale?: boolean;
    skeleton?: Place[];
    /** The rows' heights when they are not equal (OneScreenGrid `rows`). */
    rows?: string;
  };
  /** In the grid's place when the page's answer failed (a Notice with Try again). */
  failure?: React.ReactNode;
  children: React.ReactNode;
}) {
  const windows = useWindows();
  const right = sourcesLine(sources, dayLabel(windows?.data_as_of));
  return (
    <PageFrame fit={!failure} width="full"
      bar={<PageBar title={title} about={about} right={right || undefined} />}
      filters={<ScopeStrip hospital={hospital} filters={filters} />}>
      {failure ?? (
        <OneScreenGrid ariaLabel={grid.ariaLabel} loading={grid.loading} stale={grid.stale} skeleton={grid.skeleton} rows={grid.rows}>
          {children}
        </OneScreenGrid>
      )}
    </PageFrame>
  );
}
