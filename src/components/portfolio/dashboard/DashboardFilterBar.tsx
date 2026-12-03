"use client";
// The filter strip the three dashboards share (Formulary Compliance, Spend Analysis, IP & OP
// Revenue): one row of searchable multi-select chips in this order — Year (HCG's April–March
// financial year), Month (the months of the years picked), Region, Unit (the units of the regions
// picked), Patients, Material, Payer, Formulary status and MNC — then the page's own chips (the
// Formulary Method, the Spend Brand), and the selection in words on the right.
//
// Options come from the tab's own meta answer (lib/dashboardFilters FilterOptions), so a list
// only offers what the data holds (IP & OP Revenue's units are the units with sales). The tab's
// rule (lib/filterApplicability) locks a filter it does not apply, with the reason as the chip's
// title, and disables a value it cannot take (consumables on a compliance tab) with the reason
// beside it. The page's filters stay as they were picked; each chip shows them as this tab fits
// them, and a change patches only that filter.
import React from "react";
import { FilterStrip, type FilterControl, type MultiControl } from "@/components/portfolio/ledger/pagebar";
import { fyLabel, fyOptions, monthsIn } from "@/lib/fiscalYear";
import {
  LIST_SEP, monthsWords, selectionWords, shownFilters, shownMonths, unitsOfRegions,
  type DashboardFilters, type FilterOptions, type Option, type PatientType,
} from "@/lib/dashboardFilters";
import type { Applicability, FilterKey } from "@/lib/filterApplicability";
import type { MultiOption, MultiSelectProps } from "@/components/common/MultiSelectFilterWithSearch";

const PATIENTS: Option[] = [{ key: "IP", label: "IP" }, { key: "OP", label: "OP" }];

export default function DashboardFilterBar({ options, filters, onChange, applies, extra = [], children, tail = [], selection }: {
  options: FilterOptions;
  /** The page's filters as picked (not fitted to this tab). */
  filters: DashboardFilters;
  onChange: (f: DashboardFilters) => void;
  /** What the open tab applies. */
  applies: Applicability;
  /** Page-specific chips after the shared ones (Formulary's Method). */
  extra?: FilterControl[];
  /** Controls after the chips (Spend's Brand search). */
  children?: React.ReactNode;
  /** Words after the selection ("₹ in lakhs, exact rupees in details"). */
  tail?: (string | null | undefined)[];
  /** Shown instead of the selection in words (Spend's "If switched" line for a brand). */
  selection?: React.ReactNode;
}) {
  const shown = shownFilters(filters, options, applies);
  const set = (patch: Partial<DashboardFilters>) => onChange({ ...filters, ...patch });

  /** A chip for one filter: locked with its reason when the tab does not apply it. */
  const chip = (key: FilterKey, props: MultiSelectProps): MultiControl => {
    const rule = applies[key];
    return { kind: "multi", key, props: rule.applies ? props : { ...props, locked: rule.why, lockedLabel: rule.shows } };
  };
  /** The options a list filter offers on this tab: the ones its rule leaves out shown disabled,
   *  with the reason. */
  const offered = (key: FilterKey, opts: Option[]): MultiOption[] => {
    const rule = applies[key];
    const only = rule.applies ? rule.only : undefined;
    return opts.map((o) => (only && !only.includes(o.key) ? { ...o, disabled: true, hint: rule.applies ? rule.whyNot : undefined } : o));
  };

  const years = fyOptions(options.months);
  const months = monthsIn(options.months, shown.fys);
  const monthOpts: MultiOption[] = [...months].reverse().map((m) => ({ key: m, label: options.monthLabels[m] ?? m }));
  const monthsPicked = shownMonths(shown, options.months);
  const units = unitsOfRegions(options, shown.regions);
  const segmentOnly = applies.segment.applies ? applies.segment.only : undefined;
  const payerOnly = applies.payer.applies ? applies.payer.only : undefined;

  const controls: FilterControl[] = [
    chip("year", {
      // No year picked: the months alone (the latest by default). A year picked opens on its every
      // month, which can then be narrowed; so picking every year is still a pick.
      label: "Year", allLabel: "Any", noun: "years", value: shown.fys, emptyMeansAll: false,
      options: years.map((y) => ({ key: y.key, label: y.label })),
      onChange: (fys) => set({ fys, month: "" }),
    }),
    chip("month", {
      label: "Month", noun: "months", options: monthOpts,
      allLabel: shown.fys.length ? `All of ${shown.fys.map(fyLabel).join(" + ")}` : "All months",
      value: monthsPicked.length === months.length ? [] : monthsPicked,
      summarize: (picked) => monthsWords(picked.map((o) => o.key).sort(), options),
      onChange: (next) => set({ month: next.length ? [...next].sort().join(LIST_SEP) : shown.fys.length ? "" : "ALL" }),
    }),
    ...(options.regions.length ? [chip("region", {
      label: "Region", allLabel: "All regions", noun: "regions", value: shown.regions,
      options: options.regions.map((r) => ({ key: r.key, label: r.label, hint: `${r.units.length} ${r.units.length === 1 ? "unit" : "units"}` })),
      // Units outside the regions picked go with them.
      onChange: (regions) => {
        const keep = new Set(unitsOfRegions(options, regions).map((u) => u.plant));
        set({ regions, units: filters.units.filter((u) => keep.has(u)) });
      },
    })] : []),
    ...(options.units.length ? [chip("unit", {
      label: "Unit", allLabel: shown.regions.length ? "All units of the region" : "All units", noun: "units", value: shown.units,
      searchable: true,
      options: units.map((u) => ({ key: u.plant, label: u.his_name || u.name, hint: u.plant })),
      onChange: (next) => set({ units: next }),
    })] : []),
    chip("type", {
      label: "Patients", allLabel: "IP + OP", noun: "types", options: PATIENTS,
      value: shown.type === "ALL" ? [] : [shown.type],
      onChange: (next) => set({ type: (next.length === 1 ? next[0] : "ALL") as PatientType }),
    }),
    chip("segment", {
      label: "Material", noun: "types", value: shown.segments, options: offered("segment", options.segments),
      allLabel: segmentOnly && segmentOnly.length < options.segments.length ? "All drugs" : "All",
      onChange: (next) => set({ segments: next }),
    }),
    chip("payer", {
      label: "Payer", noun: "payers", value: shown.payers,
      options: payerOnly ? options.payers.filter((o) => payerOnly.includes(o.key)) : options.payers,
      allLabel: payerOnly ? payerOnly.map((k) => options.payers.find((o) => o.key === k)?.label ?? k).join(" + ") : "All payers",
      onChange: (next) => set({ payers: next }),
    }),
    ...(options.statuses.length ? [chip("status", {
      label: "Status", allLabel: "All statuses", noun: "statuses", value: shown.statuses, options: options.statuses,
      onChange: (next) => set({ statuses: next }),
    })] : []),
    ...(options.mnc.length ? [chip("mnc", {
      label: "MNC", allLabel: "All", noun: "groups", value: shown.mnc, options: options.mnc,
      onChange: (next) => set({ mnc: next }),
    })] : []),
    ...extra,
  ];

  return (
    <FilterStrip controls={controls} selection={selection ?? selectionWords(shown, options, applies, tail)}>
      {children}
    </FilterStrip>
  );
}
