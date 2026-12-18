"use client";
// The filter strip the three dashboards share (Formulary Compliance, Spend Analysis, IP & OP
// Revenue): searchable multi-select chips in this order — Year (HCG's April–March financial year),
// Month (the months of the years picked), Region, Unit (the units of the regions picked), Patients,
// Material, Payer, Payer group (the groups of the payers picked: HCG's 'Payer Group Mapping'),
// Formulary status and MNC (with HCG's measures holding several groups as presets) — then the
// search chips Item, Manufacturer and Generic (typed ahead against the server: thousands of items),
// the page's own chips (the Formulary Method, the Spend Brand), Value ↔ Quantity, and the selection
// in words. The chips each dashboard reads on every visit stay in the row (lib/filterStrip
// PRIMARY_CHIPS); the rest sit under "More filters · n set". Reset puts the page's defaults back.
//
// Options come from the tab's own meta answer (lib/dashboardFilters FilterOptions), so a list
// only offers what the data holds (IP & OP Revenue's units are the units with sales). The tab's
// rule (lib/filterApplicability) locks a filter it does not apply, with the reason a tap on the
// chip shows, and disables a value it cannot take (consumables on a compliance tab) with the
// reason beside it. The page's filters stay as they were picked; each chip shows them as this tab
// fits them, and a change patches only that filter (a payer change also drops the groups of payers
// no longer in play). A chip whose value is not the page's default (EMPTY_FILTERS: every unit, the
// latest month …; lib/filterStrip narrowedKeys) is narrowed: tinted, with an × that puts that
// filter back, and counted on More, Reset and the phone's Filters button.
import React from "react";
import { FilterStrip, type FilterControl, type MultiControl, type SearchControl } from "@/components/portfolio/ledger/pagebar";
import { fyLabel, fyOptions, monthsIn } from "@/lib/fiscalYear";
import {
  EMPTY_FILTERS, LIST_SEP, bucketOf, impliedBuckets, monthsWords, payerGroupChoices, selectionWords, shownFilters, shownMonths, unitsOfRegions,
  type DashboardFilters, type FilterOptions, type Option, type PatientType,
} from "@/lib/dashboardFilters";
import { PRIMARY_CHIPS, narrowedKeys, splitChips, type Dashboard } from "@/lib/filterStrip";
import type { Applicability, FilterKey } from "@/lib/filterApplicability";
import type { MultiOption, MultiSelectProps } from "@/components/common/MultiSelectFilterWithSearch";
import type { SearchSelectProps } from "@/components/common/SearchSelectFilter";
import { SEARCH_FILTERS, searchChipProps, type SearchField, type SearchSource } from "./searchApi";
import BasisSwitch from "./BasisSwitch";

const PATIENTS: Option[] = [{ key: "IP", label: "IP" }, { key: "OP", label: "OP" }];

/** Every search chip, in the strip's order. */
const ALL_SEARCH: readonly SearchField[] = SEARCH_FILTERS.map((f) => f.field);

export default function DashboardFilterBar({
  dashboard, options, filters, onChange, onReset, applies, extra = [], lead, children, extraNarrowed = 0, tail = [], unit, selection,
  searchChips = ALL_SEARCH, searchSource = "all",
}: {
  /** Which dashboard: the chips it keeps in the row (lib/filterStrip PRIMARY_CHIPS). */
  dashboard: Dashboard;
  options: FilterOptions;
  /** The page's filters as picked (not fitted to this tab). */
  filters: DashboardFilters;
  onChange: (f: DashboardFilters) => void;
  /** Puts the page's filters back to its defaults (lib/filterStrip resetFilters). */
  onReset: () => void;
  /** What the open tab applies. */
  applies: Applicability;
  /** Page-specific chips after the shared ones (Formulary's Method). */
  extra?: FilterControl[];
  /** Before the chips: what the figures are read from (Spend's data source). */
  lead?: React.ReactNode;
  /** Controls after the chips (Spend's Brand search). */
  children?: React.ReactNode;
  /** How many of `children` are narrowed (a Brand picked). */
  extraNarrowed?: number;
  /** Words after the selection in words, which only phones show ("GOV schemes"): from 1024px the
   *  chips already say them. */
  tail?: (string | null | undefined)[];
  /** The unit the figures are in, at the strip's right end at every width ("₹ in lakhs"). */
  unit?: string;
  /** Shown instead of the selection in words (Spend's "If switched" line for a brand). */
  selection?: React.ReactNode;
  /** The search chips drawn (Spend leaves the Item chip out: its Brand filter is its item pick). */
  searchChips?: readonly SearchField[];
  /** Which tables the search chips' items come from. */
  searchSource?: SearchSource;
}) {
  const shown = shownFilters(filters, options, applies);
  const narrowed = narrowedKeys(shown, options.months);
  const set = (patch: Partial<DashboardFilters>) => onChange({ ...filters, ...patch });

  /** A chip for one filter: locked with its reason when the tab does not apply it; narrowed when
   *  its value (as the tab shows it) is not the page's default, its × putting the default back. */
  const chip = (key: FilterKey, props: MultiSelectProps, onClear: () => void = () => props.onChange([])): MultiControl => {
    const rule = applies[key];
    return { kind: "multi", key, props: rule.applies ? { ...props, narrowed: narrowed.has(key), onClear } : { ...props, locked: rule.why, lockedLabel: rule.shows } };
  };
  /** A search chip, locked the same way. */
  const searchChip = (field: SearchField): SearchControl => {
    const key = SEARCH_FILTERS.find((x) => x.field === field)!.key;
    const rule = applies[field];
    const props: SearchSelectProps = {
      ...searchChipProps(field, shown[key], searchSource), onChange: (next) => set({ [key]: next }),
      narrowed: narrowed.has(field), onClear: () => set({ [key]: EMPTY_FILTERS[key] }),
    };
    return { kind: "search", key: field, props: rule.applies ? props : { ...props, locked: rule.why, lockedLabel: rule.shows } };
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
  const groups = payerGroupChoices(options, shown, applies);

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
    }, () => set({ month: EMPTY_FILTERS.month })),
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
      // The groups of payers no longer in play go with them; every payer picked is no payer
      // filter (fitFilters), so no group is in play then either.
      onChange: (next) => {
        const offeredPayers = options.payers.map((o) => o.key).filter((k) => !payerOnly || payerOnly.includes(k));
        const every = offeredPayers.every((k) => next.includes(k));
        const inPlay = impliedBuckets({ payers: every ? [] : next }, applies);
        set({ payers: next, payerGroups: filters.payerGroups.filter((k) => inPlay.includes(bucketOf(k))) });
      },
    }),
    ...(options.payerGroups.length ? [chip("payerGroup", {
      label: "Payer group", allLabel: "All groups", noun: "groups", value: shown.payerGroups, options: groups.options,
      onChange: (next) => set({ payerGroups: next }),
      ...(groups.locked ? { locked: groups.locked, lockedLabel: groups.shows } : {}),
    })] : []),
    ...(options.statuses.length ? [chip("status", {
      label: "Status", allLabel: "All statuses", noun: "statuses", value: shown.statuses, options: options.statuses,
      onChange: (next) => set({ statuses: next }),
    })] : []),
    ...(options.mnc.length ? [chip("mnc", {
      label: "MNC", allLabel: "All", noun: "groups", value: shown.mnc, options: options.mnc,
      presets: options.mncPresets.map((m) => ({ key: m.key, label: m.label, keys: m.groups })),
      onChange: (next) => set({ mnc: next }),
    })] : []),
    ...searchChips.map(searchChip),
    ...extra,
  ];

  const { primary, more } = splitChips(controls, PRIMARY_CHIPS[dashboard]);
  return (
    <FilterStrip controls={primary} more={more} onReset={onReset} lead={lead} trail={<BasisSwitch />} extraNarrowed={extraNarrowed}
      selection={selection ?? selectionWords(shown, options, applies, tail)} unit={unit}>
      {children}
    </FilterStrip>
  );
}
