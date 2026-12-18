"use client";
// The generic KPI page (v10 slice 4d): any registry KPI without a page of its own, reached by its
// link only (today Fulfillment Rate, Stock Radar and Aging Risk Forecast). KpiPage, then
//   band    the headline figure (hero) · every summary figure
//   band    the registry chart, in the ledger set; a slice opens its items where the backend can
//   table   every row
// Answers, for the hospital (and the material type, where the KPI can be split by it): GET
// /kpi/<key> grouped as the registry says, and /kpi/<key>/summary.
import React from "react";
import { TbChartBar } from "react-icons/tb";
import { CATEGORY_CAPABLE_KPIS, PROCUREMENT_KPIS } from "@/components/common/CardCategoryFilter";
import { KeyFigures } from "@/components/portfolio/ledger/DetailDrawer";
import { CfgChart } from "@/components/portfolio/ledger/cfgChart";
import { summaryValue, type Summary } from "@/components/portfolio/ledger/summary";
import { FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer, type KpiSource } from "@/components/portfolio/ledger/kpipage";
import { useMaterialType } from "@/hooks/useMaterialType";
import { DRILL } from "@/lib/drilldown";
import type { Kpi } from "@/lib/kpiRegistry";
import { fmt } from "@/lib/kpiFormat";
import { ISSUES } from "@/components/portfolio/procurement/consumption";
import { PO } from "@/components/portfolio/procurement/shared";
import { USAGE } from "@/components/portfolio/forecast/shared";

type Figure = { label: string; value: string };

/** Where a portfolio's figures come from. */
const SOURCE: Record<Kpi["portfolio"], KpiSource> = { inventory: { kind: "stock" }, procurement: PO, consumption: ISSUES, forecasting: USAGE };

export default function KpiDrilldown({ kpi }: { kpi: Kpi }) {
  const capable = CATEGORY_CAPABLE_KPIS.has(kpi.key);
  const type = useMaterialType(PROCUREMENT_KPIS.has(kpi.key) ? "procurement" : "stock");
  const typeParams = capable ? type.params : {};
  const chart = kpi.chart;
  const rows = useKpiAnswer<Record<string, unknown>[]>(chart ? `/kpi/${kpi.key}` : null, chart ? { group_by: chart.groupBy, measures: chart.measures, top: chart.top ? String(chart.top) : undefined, ...typeParams } : typeParams);
  const summary = useKpiAnswer<Summary>(`/kpi/${kpi.key}/summary`, typeParams);
  const drillCfg = DRILL[kpi.key];
  const drill = useDrillDrawer({ kpi: kpi.key, dim: drillCfg?.dim ?? "", by: drillCfg?.by, noun: drillCfg?.label ?? "items", dimLabel: chart?.type === "donut" ? "Segment" : "Group",
    format: (v) => fmt(v, chart?.valueKind), type: capable ? type.type : undefined });

  const about = <p>{kpi.title}: {kpi.card.label.toLowerCase()} from the KPI&apos;s own table, for the hospital chosen.{kpi.note ? ` ${kpi.note}` : ""}</p>;

  return (
    <KpiPage kpiKey={kpi.key} source={SOURCE[kpi.portfolio]} type={capable ? type : undefined} about={about}>
      <KpiBand answer={summary} what={`the ${kpi.short} summary`} ariaLabel={`${kpi.short}: the headline and the summary`} height={180}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(s) => {
          const head = summaryValue(s, kpi.card.field, kpi.card.agg);
          const figures: Figure[] = [
            ...(s.row_count != null ? [{ label: "Total records", value: fmt(Number(s.row_count), "num") }] : []),
            ...(kpi.summary ?? []).map((c) => ({ label: c.label, value: fmt(summaryValue(s, c.field, c.agg), c.kind) })),
          ];
          return (
            <>
              <KpiPanel id="headline" hero icon={TbChartBar} title={kpi.card.label} place={{ col: 1, span: 4, row: 1 }}
                label={`${kpi.card.label} ${fmt(head, kpi.card.kind)}`}
                drawer={{ figures: [{ label: kpi.card.label, value: fmt(head, kpi.card.kind), note: kpi.note }], about }}>
                <FigureBody value={fmt(head, kpi.card.kind)} lines={kpi.note ? [kpi.note] : []} />
              </KpiPanel>
              <KpiPanel id="summary" title="Summary" place={{ col: 5, span: 8, row: 1 }} label={`Summary: ${figures.map((f) => `${f.label} ${f.value}`).join(", ")}`}
                drawer={{ figures }}>
                <KeyFigures figures={figures} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      {chart && (
        <KpiBand answer={rows} what={`the ${kpi.short} chart`} ariaLabel={`${kpi.short} chart`} height={320} places={[{ col: 1, span: 12, row: 1 }]}>
          {(data) => (
            <KpiPanel id="chart" interactive={!!drillCfg} title={chart.series.map((s) => s.label).join(" and ")}
              context={drillCfg ? `open a ${chart.type === "donut" ? "segment" : "bar"} for its top ${drillCfg.label}` : undefined}
              place={{ col: 1, span: 12, row: 1 }} label={`${kpi.title} by ${chart.x.replace(/_/g, " ")}`}
              drawer={{ figures: (Array.isArray(data) ? data : []).map((r) => ({ label: String(r[chart.x] ?? "—"), value: fmt(r[chart.series[0]?.field ?? ""], chart.valueKind) })) }}>
              <CfgChart cfg={chart} rows={Array.isArray(data) ? data : []} ariaLabel={`${kpi.title} by ${chart.x.replace(/_/g, " ")}`}
                onSlice={drillCfg ? (slice, label) => drill.open(slice, label) : undefined} />
            </KpiPanel>
          )}
        </KpiBand>
      )}
      {drill.drawer}

      <TableCard title="Every record" note="Sort, search and export below." kpiKey={kpi.key} columns={kpi.columns} type={capable ? type.type : undefined} />
    </KpiPage>
  );
}
