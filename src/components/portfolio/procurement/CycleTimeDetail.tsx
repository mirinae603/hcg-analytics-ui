"use client";
// Cycle Time: how long a purchase order takes to arrive as received goods (PO → GR), and a
// requisition (PR → GR), weighted by receipt lines.
//   band 1  the average PO → GR days on the hero (PR → GR, the swing between the fastest and the
//           slowest month) · the days each month
//   band 2  each hospital's PO → GR days, slowest first
// then every hospital × month. Answer: GET /kpi/procurement-cycle-time/insights for the hospital
// and material type chosen (the means are rebuilt from day sums and line counts per type).
import React from "react";
import { TbClockBolt } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { seriesCol } from "@/components/portfolio/ledger/kit";
import { GOOD, LOSS, MEASURE } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { useMaterialType } from "@/hooks/useMaterialType";
import { num } from "@/lib/kpiFormat";
import { GRN, days } from "./shared";

type Insights = {
  totals?: { avg_po?: number; avg_pr?: number; fast_month?: string; fast_po?: number; slow_month?: string; slow_po?: number };
  timeline?: { label: string; month: string; po: number; pr: number }[];
  plants?: { plant: string; po: number; lines: number }[];
};

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "year", label: "Year" }, { field: "month", label: "Month" },
  { field: "avg_po_to_gr_tat", label: "PO→GR (d)", kind: "num" as const }, { field: "avg_pr_to_gr_tat", label: "PR→GR (d)", kind: "num" as const },
  { field: "gr_lines", label: "GR lines", kind: "num" as const },
];

export default function CycleTimeDetail() {
  const type = useMaterialType("procurement");
  const answer = useKpiAnswer<Insights>("/kpi/procurement-cycle-time/insights", type.params);
  const plants = usePlantNames();
  const name = (c: string) => plants[c] ?? c;

  const about = (
    <p>Days from the purchase order (PO) to the goods receipt (GR), and from the purchase requisition (PR) to it, averaged over the receipt lines (day sums ÷ line counts, never an average of averages).</p>
  );

  return (
    <KpiPage kpiKey="procurement-cycle-time" source={GRN} type={type} about={about}>
      <KpiBand answer={answer} what="the cycle time" ariaLabel="Average cycle time and its months" height={260}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const avg = Number(t.avg_po ?? 0), fast = Number(t.fast_po ?? 0), slow = Number(t.slow_po ?? 0);
          const tl = d.timeline ?? [];
          return (
            <>
              <KpiPanel id="pace" hero icon={TbClockBolt} title="Order to receipt" context="PO → GR" place={{ col: 1, span: 4, row: 1 }}
                label={`An order takes ${days(avg)} on average to be received; ${days(Math.max(slow - fast, 0))} between the fastest and slowest month`}
                drawer={{ figures: [
                  { label: "PO → GR, average", value: days(avg) },
                  { label: "PR → GR, average", value: days(Number(t.avg_pr ?? 0)) },
                  { label: `Fastest month · ${t.fast_month ?? "—"}`, value: days(fast), color: GOOD },
                  { label: `Slowest month · ${t.slow_month ?? "—"}`, value: days(slow), color: LOSS },
                ], about }}>
                <FigureBody value={days(avg)} lines={[
                  `PR → GR ${days(Number(t.avg_pr ?? 0))}`,
                  `${Math.max(slow - fast, 0).toFixed(1)} day swing between the fastest and slowest month`,
                  `Fastest ${t.fast_month ?? "—"} ${days(fast)} · slowest ${t.slow_month ?? "—"} ${days(slow)}`,
                ]} />
              </KpiPanel>
              <KpiPanel id="trend" title="Each month" context="PO → GR and PR → GR days" place={{ col: 5, span: 8, row: 1 }}
                label="Cycle time in days each month"
                drawer={{ table: <DrawerTable title="Each month" rows={tl} rowKey={(m) => m.month} caption="Cycle time by month"
                  columns={[
                    { label: "Month", value: (m) => m.label, text: true },
                    { label: "PO → GR", value: (m) => days(m.po), raw: (m) => m.po },
                    { label: "PR → GR", value: (m) => days(m.pr), raw: (m) => m.pr },
                  ]} />, about }}>
                <MonthCombo ariaLabel="PO to GR and PR to GR days each month" layout="group" format={(v) => `${v.toFixed(1)}d`}
                  series={[{ key: "po", label: "PO → GR", color: seriesCol(0) }, { key: "pr", label: "PR → GR", color: seriesCol(1) }]}
                  months={tl.map((m) => ({ key: m.month, label: m.label, values: { po: m.po, pr: m.pr } }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="each hospital's cycle time" ariaLabel="Cycle time by hospital" height={320}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(d) => {
          const rows = d.plants ?? [];
          return (
            <KpiPanel id="hospitals" title="Hospital speed" context="PO → GR days · slowest first" place={{ col: 1, span: 12, row: 1 }}
              label="Each hospital's PO to GR days"
              drawer={{ table: <DrawerTable title="Every hospital" rows={rows} rowKey={(r) => r.plant} caption="Cycle time by hospital"
                columns={[
                  { label: "Hospital", value: (r) => name(r.plant), text: true },
                  { label: "PO → GR", value: (r) => days(r.po), raw: (r) => r.po },
                  { label: "Receipt lines", value: (r) => num(r.lines), raw: (r) => r.lines },
                ]} /> }}>
              <RankBars ariaLabel="PO to GR days by hospital" color={MEASURE} format={(v) => `${v.toFixed(0)}d`}
                rows={[...rows].sort((a, b) => b.po - a.po).map((r) => ({ key: r.plant, label: name(r.plant), value: r.po, valueLabel: days(r.po), aside: `${num(r.lines)} lines` }))} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <TableCard title="Every hospital and month" note="Sort, search and export below." kpiKey="procurement-cycle-time" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
