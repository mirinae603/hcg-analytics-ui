"use client";
// The KPI pages' frame (Admin now; the Inventory, Procurement, Consumption and Forecasting KPI
// pages from slices 4b–4d): a detail page that scrolls (DESIGN.md "Two page shapes"). PageFrame at
// the page width, then:
//   PageBar     — the KPI's menu name as its <h1>, the (i) with its method, and "source · data as
//                 of" on the right;
//   ScopeStrip  — the hospital chip and the page's own chips, when the figures have scope;
//   the content — one SimulatedNotice first when any figure is modelled, then rows of Cards and
//                 ChartPanels, and the KpiTable in a Card. Each fetch is a useFetchState, so a
//                 failure is a Notice with Try again in its own place.
import React from "react";
import PageFrame from "./PageFrame";
import SimulatedNotice from "./SimulatedNotice";
import ScopeStrip, { type ScopeFilters } from "./ScopeStrip";
import { useHospitalPickerClaim } from "./HospitalChip";
import { sourcesLine } from "./sourcesLine";
import { PageBar } from "@/components/portfolio/ledger/pagebar";

export default function KpiShell({ title, about, source, asOf, filters, hospital = true, simulated, children }: {
  /** The menu's name for the page (lib/appName PAGE_NAMES, or the KPI registry's short name). */
  title: string;
  /** How the figure is worked out, behind the (i). */
  about?: React.ReactNode;
  /** Where the figures come from ("HCG MIS · Aug-26"); "data as of" follows. */
  source?: string | null;
  /** The data's date, as dayLabel prints it. */
  asOf?: string | null;
  /** The page's own chips, after the hospital. */
  filters?: ScopeFilters;
  /** The hospital moves the figures: a chip leads the strip. Without it, and without filters, the
   *  page has no strip, and no hospital picker anywhere. */
  hospital?: boolean;
  /** What is real and what is modelled, when any figure on the page is simulated. */
  simulated?: React.ReactNode;
  children: React.ReactNode;
}) {
  // A page the hospital does not change offers no picker, not even the header's.
  useHospitalPickerClaim(!hospital);
  const right = sourcesLine([source], asOf);
  const strip = hospital || filters ? <ScopeStrip hospital={hospital} filters={filters} /> : undefined;
  return (
    <PageFrame bar={<PageBar title={title} about={about} right={right || undefined} />} filters={strip}>
      <div className="flex flex-col gap-4 pb-6">
        {simulated && <SimulatedNotice>{simulated}</SimulatedNotice>}
        {children}
      </div>
    </PageFrame>
  );
}
