"use client";
// The IP & OP Revenue filters, as the one slim strip under the page bar: the dashboards' shared
// chips (portfolio/dashboard/DashboardFilterBar), every one of which applies here (the search chips
// search the sales). Page-level, as
// on the Formulary page: each changes what every panel counts, so all of them answer the same
// question. Options come from GET /revenue/meta: its Unit filter offers the units with sales only.
import React from "react";
import DashboardFilterBar from "@/components/portfolio/dashboard/DashboardFilterBar";
import { revenueApplies } from "@/lib/filterApplicability";
import { EMPTY_FILTERS, type FilterOptions } from "@/lib/dashboardFilters";
import { resetFilters } from "@/lib/filterStrip";
import type { Basis } from "@/context/BasisContext";
import { LAKHS_UNIT } from "@/lib/money";
import { RUPEES_ONLY } from "./shared";
import type { Filters, View } from "./api";

export default function FilterBar({ options, filters, onChange, view, basis }: {
  options: FilterOptions;
  /** The page's filters as picked. */
  filters: Filters;
  onChange: (f: Filters) => void;
  view: View;
  basis: Basis;
}) {
  // Charts and tables print lakhs: said once, at the strip's end, instead of under every chart (the
  // page's (i) says the drawers and downloads give exact rupees). Under the Quantity switch the volume views count units; money stays in rupees.
  // The Items tab reads no basis (its table prints revenue and units side by side), so there the
  // switch is answered in words rather than left to change nothing silently. Molecule margin counts
  // units in its amounts; its margin and margin % stay rupees.
  const unitsNote = basis === "qty" ? `units sold in the size views, revenue and margin ${RUPEES_ONLY}` : LAKHS_UNIT;
  const itemsNote = basis === "qty" ? "Items show revenue and units sold side by side: the Quantity switch applies to the Overview and Molecule margin" : LAKHS_UNIT;
  const moleculesNote = basis === "qty" ? `units sold in the amounts, margin and margin % ${RUPEES_ONLY}` : LAKHS_UNIT;
  return (
    <DashboardFilterBar dashboard="revenue" options={options} filters={filters} onChange={onChange} applies={revenueApplies()} searchSource="sales"
      onReset={() => onChange(resetFilters(filters, EMPTY_FILTERS))}
      unit={view === "overview" ? unitsNote : view === "molecules" ? moleculesNote : itemsNote} />
  );
}
