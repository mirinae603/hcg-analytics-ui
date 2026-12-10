"use client";
// The formulary filters, as the one slim strip under the page bar: the dashboards' shared chips
// (portfolio/dashboard/DashboardFilterBar: year, months, region, units, patients, material, payer,
// payer group, formulary status, MNC group, item, manufacturer, generic: the search chips search
// the sales) and this page's own, the compliance Method. Page-level on purpose
// (like ScopeToggle, not CardCategoryFilter): each one changes what "compliance" MEANS, so every
// chart on the Overview must always be answering the same question. Options come from
// /formulary/meta; what the figures count is the header's Value ↔ Quantity switch, said in the
// words on the right. A filter the open tab does not apply shows as a locked chip whose title
// says why (lib/filterApplicability).
import React from "react";
import type { FilterControl } from "@/components/portfolio/ledger/pagebar";
import DashboardFilterBar from "@/components/portfolio/dashboard/DashboardFilterBar";
import { formularyApplies } from "@/lib/filterApplicability";
import { oneSegment, shownFilters, type FilterOptions } from "@/lib/dashboardFilters";
import { effectiveMethod, type Filters, type Meta, type Method, type View } from "./api";

const METHOD_SHORT: Record<string, string> = { pooled: "Pooled", mean: "Mean of onco & non-onco" };

/** Why the method is fixed on a tab, as the locked chip's title. */
const RULES_METHOD = "Brand rules are amounts and shares of spend, not a compliance ratio.";
const AMOUNTS_METHOD = "Consumption and MNC figures are amounts of sales, not a compliance ratio.";
/** The tabs with no compliance ratio, so no method: why, as the locked chip's title. */
export const NO_RATIO: Partial<Record<View, string>> = { rules: RULES_METHOD, consumption: AMOUNTS_METHOD, mnc: AMOUNTS_METHOD };
const ONE_SEGMENT = "With one material type chosen there is a single ratio, so pooled and mean are the same.";
/** The tabs whose cards and charts print lakhs (the list tabs print exact rupees in their rows). */
const LAKHS_VIEWS: readonly View[] = ["overview", "consumption", "mnc"];

export default function FilterBar({ meta, options, filters, onChange, view }: {
  meta: Meta;
  options: FilterOptions;
  /** The page's filters as picked, with the header's basis. */
  filters: Filters;
  onChange: (f: Filters) => void;
  /** The open tab: Scheme brands fixes the payer, Brand rules the payer and the method. */
  view: View;
}) {
  const applies = formularyApplies(view);
  const shown = shownFilters(filters, options, applies);
  const method = effectiveMethod(shown);
  const methodWhy = NO_RATIO[view] ?? (oneSegment(shown) ? ONE_SEGMENT : undefined);

  const methodChip: FilterControl = {
    key: "method", label: "Method", value: method, locked: methodWhy,
    options: (meta.methods ?? [{ key: "pooled", label: "Pooled" }, { key: "mean", label: "Mean of Onco & Non-Onco" }])
      .map((m) => ({ key: m.key, label: METHOD_SHORT[m.key] ?? m.label })),
    onChange: (v) => onChange({ ...filters, method: v as Method }),
  };

  // Charts print lakhs and drawers exact rupees: said once here instead of under every chart. On
  // quantity the same place says what it counts; Brand rules stay in rupees and say that instead.
  // Scheme brands are GOV schemes whatever the Payer chip held, and the mean method is named.
  const units = filters.basis === "qty";
  const counted = view === "rules" ? (units ? "Brand rules in ₹ only" : null)
    : units ? "Quantity: units sold, tablets, vials and bottles added together"
    : LAKHS_VIEWS.includes(view) ? "₹ in lakhs, exact rupees in details" : null;
  const tail = [
    view === "scheme" ? "GOV schemes" : null,
    !NO_RATIO[view] && method === "mean" ? "Mean of onco & non-onco" : null,
    counted,
  ];

  return (
    <DashboardFilterBar options={options} filters={filters} applies={applies} extra={[methodChip]} tail={tail} searchSource="sales"
      onChange={(f) => onChange({ ...filters, ...f })} />
  );
}
