"use client";
// The export filters, as the one slim FilterStrip row under the page bar: Month on both tabs
// (the months the open table holds, newest first, then All months), on the sales tab Patients,
// Material type (consumables included) and Payer, and on both the dashboards' search chips (Item,
// Manufacturer, Generic: typed ahead against the sales items, or the purchased ones on GRN).
// Which of these a tab shows and the values each offers come from /export/meta (each dataset's
// `params` and `options`), so a chip never offers a value the server would refuse. The hospital
// chip (the global selection) leads the strip and is named in the words on the right. The table's own filters add
// the rest (on sales: region, payer group, material type, formulary status and MNC group).
import React from "react";
import { FilterStrip, type FilterControl } from "@/components/portfolio/ledger/pagebar";
import { useStripHospital } from "@/components/hcg/HospitalChip";
import { searchChipProps, type SearchSource } from "../dashboard/searchApi";
import { choicesOf, monthLabel, monthWords, narrowing, searchesOf, type DatasetKey, type ExportDataset, type Filters } from "./api";

/** Where each dataset's items come from, for its search chips. */
const SOURCE: Record<DatasetKey, SearchSource> = { sales: "sales", grn: "purchase" };

export default function FilterBar({ ds, filters, onChange, where }: {
  ds: ExportDataset;
  /** Already fitted to `ds` (fitFilters): every value is one the chips offer. */
  filters: Filters;
  onChange: (f: Filters) => void;
  /** The hospital in words: "HCG KR, Bangalore", or "All hospitals". */
  where: string;
}) {
  const hospital = useStripHospital();
  const controls: FilterControl[] = [
    {
      key: "month", label: "Month", value: filters.month,
      options: [...[...ds.months].reverse().map((m) => ({ key: m, label: monthLabel(ds, m) })), { key: "ALL", label: "All months" }],
      onChange: (v) => onChange({ ...filters, month: v }),
    },
    ...choicesOf(ds).map((c): FilterControl => ({
      key: c.field, label: c.label, value: filters[c.field],
      options: [{ key: "ALL", label: c.all }, ...c.options],
      onChange: (v) => onChange({ ...filters, [c.field]: v }),
    })),
    ...searchesOf(ds).map((s): FilterControl => ({
      kind: "search", key: s.key,
      props: { ...searchChipProps(s.field, filters[s.key], SOURCE[ds.key as DatasetKey] ?? "all"), onChange: (next) => onChange({ ...filters, [s.key]: next }) },
    })),
  ];
  const selection = [where, monthWords(ds, filters.month), ...narrowing(ds, filters)].join(" · ");
  return <FilterStrip lead={hospital} controls={controls} selection={selection} />;
}
