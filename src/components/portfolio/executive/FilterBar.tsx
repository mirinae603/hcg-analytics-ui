"use client";
// The Executive overview's filters, as the one slim FilterStrip row under the page bar: Month,
// Patients and Material type. Page-level, as on the Formulary page: each changes what every panel
// counts, so they all answer the same question. The months come from the overview's own answer
// (its sales months and its purchase months); the hospital chip (the global selection, hcg/
// HospitalChip) leads the strip and the Value ↔ Quantity switch (the global basis) ends it. The
// unit the figures are in sits once at the strip's right end at every width; "All months" names its
// span in its own chip; the selection in words shows below 1024px only (FilterStrip), where the
// chips scroll. The exact rupees are said in the page's (i) (EXACT_RUPEES_NOTE).
import React from "react";
import { FilterStrip, type FilterControl } from "@/components/portfolio/ledger/pagebar";
import BasisSwitch from "@/components/portfolio/dashboard/BasisSwitch";
import { useStripHospital } from "@/components/hcg/HospitalChip";
import { LAKHS_UNIT } from "@/lib/money";
import { SEGMENT_LABEL, spanOf } from "./shared";
import type { ExecOverview, Filters, PatientType, Segment } from "./api";

const TYPES: Exclude<PatientType, "ALL">[] = ["IP", "OP"];
const SEGMENTS: Exclude<Segment, "ALL">[] = ["onco", "non-onco", "consumables"];

/** The strip's unit on the Quantity basis: short enough to stay whole beside the filters at 1280px. */
export const QUANTITY_UNIT = "units sold where counted, money in ₹";

/** The filters that narrow the page, in words ("IP only · Onco"); empty when none does. */
export function narrowing(f: Pick<Filters, "type" | "segment">): string {
  return [f.type !== "ALL" ? `${f.type} only` : null, f.segment !== "ALL" ? SEGMENT_LABEL[f.segment] : null].filter(Boolean).join(" · ");
}

export default function FilterBar({ d, filters, onChange, where, units }: {
  /** The last overview answer: its months, and the month it was asked for. */
  d: ExecOverview;
  filters: Filters;
  onChange: (f: Filters) => void;
  /** The hospital in words: "HCG KR, Bangalore", or "All hospitals". */
  where: string;
  /** The strip's Value ↔ Quantity switch is on Quantity. */
  units: boolean;
}) {
  const hospital = useStripHospital();
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  // Until a month is picked the server answers for its latest sales month: the chip shows it.
  const shown = filters.month || d.scope.month;
  const month = (m: ExecOverview["months"][number]) => (m.sales ? m.label : `${m.label} (purchases only)`);
  const allMonths = `All months (${spanOf(d.months)})`;

  const controls: FilterControl[] = [
    {
      key: "month", label: "Month", value: shown,
      options: [...[...d.months].reverse().map((m) => ({ key: m.period, label: month(m) })), { key: "ALL", label: allMonths }],
      onChange: (v) => set({ month: v }),
    },
    {
      key: "type", label: "Patients", value: filters.type,
      options: [{ key: "ALL", label: "IP + OP" }, ...TYPES.map((t) => ({ key: t, label: t }))],
      onChange: (v) => set({ type: v as PatientType }),
    },
    {
      key: "segment", label: "Material", value: filters.segment,
      options: [{ key: "ALL", label: "All" }, ...SEGMENTS.map((s) => ({ key: s, label: SEGMENT_LABEL[s] }))],
      onChange: (v) => set({ segment: v as Segment }),
    },
  ];

  const when = shown === "ALL" ? allMonths : d.months.find((m) => m.period === shown)?.label ?? shown;
  const selection = [where, when, narrowing(filters)].filter(Boolean).join(" · ");
  return <FilterStrip lead={hospital} controls={controls} selection={selection} unit={units ? QUANTITY_UNIT : LAKHS_UNIT} trail={<BasisSwitch />} />;
}
