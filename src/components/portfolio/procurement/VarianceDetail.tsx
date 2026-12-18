"use client";
// Variance: how the monthly purchase-order spend shifts, month on month.
//   band 1  the latest month's change on the hero · the average month · the biggest rise · the
//           biggest drop · the volatility of the changes
//   band 2  the spend each month against its average · the change each month
// then every hospital × month. Answer: GET /kpi/procurement-variance/insights for the hospital and
// material type chosen (the change is recomputed inside a type, never scaled).
import React from "react";
import { TbArrowsDiff } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact, withSign } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { inr } from "@/lib/kpiFormat";
import { PO, signedPct } from "./shared";

type Month = { label: string; month: string; value: number; delta: number; pct: number; first: boolean };
type Insights = {
  totals?: { latest_pct?: number; latest_delta?: number; avg_spend?: number; up_month?: string; up_pct?: number; down_month?: string; down_pct?: number; volatility?: number };
  timeline?: Month[];
};

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "year", label: "Year" }, { field: "month", label: "Month" },
  { field: "purchase_value", label: "Spend", kind: "inr" as const }, { field: "prev_value", label: "Prev", kind: "inr" as const },
  { field: "variance_abs", label: "Δ Abs", kind: "inr" as const }, { field: "variance_pct", label: "Δ %", kind: "num" as const },
];

export default function VarianceDetail() {
  const type = useMaterialType("procurement");
  const answer = useKpiAnswer<Insights>("/kpi/procurement-variance/insights", type.params);

  const about = (
    <p>Each month&apos;s purchase-order spend against the month before: the change in rupees and in %. Volatility is the standard deviation of those monthly % changes.</p>
  );

  return (
    <KpiPage kpiKey="procurement-variance" source={PO} type={type} about={about}>
      <KpiBand answer={answer} what="the spend variance" ariaLabel="Latest change, average, rise, drop and volatility" height={190}
        places={[{ col: 1, span: 4, row: 1 }, ...[5, 7, 9, 11].map((col) => ({ col, span: 2, row: 1 }))]}>
        {(d) => {
          const t = d.totals ?? {};
          const tl = d.timeline ?? [];
          const tile = (id: string, title: string, col: number, value: string, line: string, label: string) => (
            <KpiPanel key={id} id={id} title={title} place={{ col, span: 2, row: 1 }} label={label} drawer={{ figures: [{ label: title, value, note: line }], about }}>
              <FigureBody value={value} lines={[line]} />
            </KpiPanel>
          );
          return (
            <>
              <KpiPanel id="latest" hero icon={TbArrowsDiff} title="Latest change" context="month on month" place={{ col: 1, span: 4, row: 1 }}
                label={`Spend changed ${signedPct(Number(t.latest_pct ?? 0))} in the latest month, ${withSign(Number(t.latest_delta ?? 0), inr)}`}
                drawer={{ figures: [
                  { label: "Latest change", value: signedPct(Number(t.latest_pct ?? 0)) },
                  { label: "In rupees", value: withSign(Number(t.latest_delta ?? 0), rupeesExact) },
                ], about }}>
                <FigureBody value={signedPct(Number(t.latest_pct ?? 0))} lines={[`${withSign(Number(t.latest_delta ?? 0), inr)} against the month before`]} />
              </KpiPanel>
              {tile("avg", "Average month", 5, inr(Number(t.avg_spend ?? 0)), tl.length ? `${tl.length}-month mean spend` : "mean monthly spend", `Average monthly spend ${inr(Number(t.avg_spend ?? 0))}`)}
              {tile("rise", "Biggest rise", 7, signedPct(Number(t.up_pct ?? 0)), `in ${t.up_month ?? "—"}`, `Biggest rise ${signedPct(Number(t.up_pct ?? 0))} in ${t.up_month ?? "—"}`)}
              {tile("drop", "Biggest drop", 9, signedPct(Number(t.down_pct ?? 0)), `in ${t.down_month ?? "—"}`, `Biggest drop ${signedPct(Number(t.down_pct ?? 0))} in ${t.down_month ?? "—"}`)}
              {tile("volatility", "Volatility", 11, `${Number(t.volatility ?? 0).toFixed(1)}%`, "std. dev of the monthly changes", `Volatility ${Number(t.volatility ?? 0).toFixed(1)}%`)}
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the monthly spend" ariaLabel="Spend each month and its change" height={300}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {(d) => {
          const tl = d.timeline ?? [];
          const avg = Number(d.totals?.avg_spend ?? 0);
          const table = (
            <DrawerTable title="Each month" rows={tl} rowKey={(m) => m.month} caption="Spend variance by month"
              columns={[
                { label: "Month", value: (m) => m.month, text: true },
                { label: "Spend", value: (m) => rupeesExact(m.value), raw: (m) => m.value, unit: "₹" },
                { label: "Change", value: (m) => (m.first ? "—" : withSign(m.delta, rupeesExact)), raw: (m) => (m.first ? null : m.delta), unit: "₹" },
                { label: "Change %", value: (m) => (m.first ? "—" : signedPct(m.pct)), raw: (m) => (m.first ? null : m.pct), unit: "%" },
              ]} />
          );
          return (
            <>
              <KpiPanel id="momentum" title="Spend momentum" context={`against the ${inr(avg)} average`} place={{ col: 1, span: 7, row: 1 }}
                label="Purchase value each month against the monthly average" drawer={{ table }}>
                <MonthCombo ariaLabel="Purchase value each month" format={inr} target={{ value: avg, label: "Average", axis: "bars" }}
                  series={[{ key: "value", label: "Spend", color: MEASURE }]}
                  months={tl.map((m) => ({ key: m.month, label: m.label, values: { value: m.value }, detail: m.first ? undefined : `${signedPct(m.pct)} on the month before` }))} />
              </KpiPanel>
              <KpiPanel id="change" title="Month-over-month change" context="rise · drop" place={{ col: 8, span: 5, row: 1 }}
                label="The change in spend each month" drawer={{ table }}>
                <RankBars ariaLabel="Change in spend each month" color={MEASURE} negativeColor={PLAIN} signed format={(v) => `${v.toFixed(0)}%`}
                  rows={tl.filter((m) => !m.first).map((m) => ({ key: m.month, label: m.label, value: m.pct, valueLabel: signedPct(m.pct), aside: withSign(m.delta, inr) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every hospital and month" note="Sort, search and export below." kpiKey="procurement-variance" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
