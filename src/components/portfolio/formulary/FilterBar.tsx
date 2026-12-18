"use client";
// The formulary filters, as the one slim strip under the page bar: the dashboards' shared chips
// (portfolio/dashboard/DashboardFilterBar: year, months, region, units, patients, material, payer,
// payer group, formulary status, MNC group, item, manufacturer, generic: the search chips search
// the sales) and this page's own, the compliance Method. Page-level on purpose
// (like the consumption pages' Counts chip): each one changes what "compliance" MEANS, so every
// chart on the Overview must always be answering the same question. Options come from
// /formulary/meta; what the figures count is the strip's Value ↔ Quantity switch, said in the
// words on the right. A filter the open tab does not apply shows as a locked chip whose title
// says why (lib/filterApplicability).
import React from "react";
import type { FilterControl } from "@/components/portfolio/ledger/pagebar";
import DashboardFilterBar from "@/components/portfolio/dashboard/DashboardFilterBar";
import { formularyApplies } from "@/lib/filterApplicability";
import { oneSegment, shownFilters, type FilterOptions } from "@/lib/dashboardFilters";
import { isNarrowed, resetFilters } from "@/lib/filterStrip";
import { LAKHS_UNIT } from "@/lib/money";
import { DEFAULT_FILTERS, effectiveMethod, type Filters, type Meta, type Method, type View } from "./api";

/** The method in its chip: a word, the strip's words line names "Mean of onco & non-onco" in full. */
const METHOD_SHORT: Record<string, string> = { pooled: "Pooled", mean: "Mean" };

/** Why the method is fixed on a tab, as the locked chip's title. */
const RULES_METHOD = "Brand rules are amounts and shares of spend, not a compliance ratio.";
const AMOUNTS_METHOD = "Consumption and MNC figures are amounts of sales, not a compliance ratio.";
/** The tabs with no compliance ratio, so no method: why, as the locked chip's title. */
export const NO_RATIO: Partial<Record<View, string>> = { rules: RULES_METHOD, consumption: AMOUNTS_METHOD, mnc: AMOUNTS_METHOD };
const ONE_SEGMENT = "With one material type chosen there is a single ratio, so pooled and mean are the same.";

export default function FilterBar({ meta, options, filters, onChange, view }: {
  meta: Meta;
  options: FilterOptions;
  /** The page's filters as picked, with the strip's basis. */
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
    narrowed: isNarrowed(method, DEFAULT_FILTERS.method),
    onClear: () => onChange({ ...filters, method: DEFAULT_FILTERS.method }),
  };

  // The unit the figures are in, said once at the strip's end instead of under every chart (the
  // page's (i) says where exact rupees are). On quantity it says what it counts (the switch's own
  // (i) says units add tablets, vials and bottles); Brand rules stay in rupees and say that.
  // Scheme brands are GOV schemes whatever the Payer chip held, and the mean method is named: on a
  // phone, in the words under the Filters button (the chips say both from 1024px).
  const units = filters.basis === "qty";
  const unit = !units || view === "rules" ? LAKHS_UNIT : "units sold";
  const tail = [
    view === "scheme" ? "GOV schemes" : null,
    !NO_RATIO[view] && method === "mean" ? "Mean of onco & non-onco" : null,
  ];

  return (
    <DashboardFilterBar dashboard="formulary" options={options} filters={filters} applies={applies} extra={[methodChip]} tail={tail} unit={unit} searchSource="sales"
      onChange={(f) => onChange({ ...filters, ...f })} onReset={() => onChange(resetFilters(filters, DEFAULT_FILTERS))} />
  );
}
