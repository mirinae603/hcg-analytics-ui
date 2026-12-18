"use client";
// Stock Change: how the stock level moved over the months up to the count: what was received,
// what was consumed (internal issue and patient billing together) and the net.
//   band 1  the net change on the hero (received · consumed · SKUs) · received and consumed by
//           month with the level they leave
//   band 2  the items that built up most · the items drawn down most
// then every month's movement per item. Answer: GET /kpi/stock-change/insights for the hospital
// and type chosen.
import React from "react";
import { TbArrowsExchange } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { seriesCol } from "@/components/portfolio/ledger/kit";

/** Received and consumed have no hue of their own: the first two SERIES colours. */
const IN_COL = seriesCol(0), OUT_COL = seriesCol(1);
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { useMaterialType } from "@/hooks/useMaterialType";
import { countAbbr, num } from "@/lib/kpiFormat";
import { STOCK } from "./shared";

type Month = { label: string; month: string; year: number; inflow: number; outflow: number; net: number };
type Mover = { name: string; material: string; inflow: number; outflow: number; net: number };
type Insights = { totals?: { inflow?: number; outflow?: number; net?: number; skus?: number; months?: number }; monthly?: Month[]; risers?: Mover[]; fallers?: Mover[] };

const COLUMNS = [
  { field: "month", label: "Month" }, { field: "plant", label: "Hospital" }, { field: "material", label: "Material" },
  { field: "material_desc", label: "Description" }, { field: "inflow", label: "Inflow", kind: "num" as const },
  { field: "outflow", label: "Outflow", kind: "num" as const }, { field: "stock_change", label: "Net change", kind: "num" as const },
];

const signed = (v: number) => `${v >= 0 ? "+" : "−"}${countAbbr(Math.abs(v))}`;

export default function StockChangeDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/stock-change/insights", type.params);

  const about = (
    <p>Units received and consumed each month, per item. &quot;Consumed&quot; in the totals includes both internal goods issue and patient billing (IP and OP); the months and the table are internal only, since billed data has no month grain. The level is the running sum of the net change.</p>
  );

  const movers = (rows: Mover[], title: string) => (
    <DrawerTable title={title} rows={rows} rowKey={(r) => r.material} caption={title}
      columns={[
        { label: "Item", value: (r) => r.name, text: true },
        { label: "Received", value: (r) => num(r.inflow), raw: (r) => r.inflow, unit: "units" },
        { label: "Consumed", value: (r) => num(r.outflow), raw: (r) => r.outflow, unit: "units" },
        { label: "Net", value: (r) => signed(r.net), raw: (r) => r.net, unit: "units" },
      ]} />
  );

  return (
    <KpiPage kpiKey="stock-change" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the stock movement" ariaLabel="Net change and the months" height={280}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const months = d.monthly ?? [];
          let level = 0;
          const levels = months.map((m) => (level += m.net));
          return (
            <>
              <KpiPanel id="net" hero icon={TbArrowsExchange} title="Net change" context="units" place={{ col: 1, span: 4, row: 1 }}
                label={`Net change ${signed(Number(t.net ?? 0))} units: received ${countAbbr(Number(t.inflow ?? 0))}, consumed ${countAbbr(Number(t.outflow ?? 0))}`}
                drawer={{
                  figures: [
                    { label: "Net change", value: `${signed(Number(t.net ?? 0))} units` },
                    { label: "Received", value: `${num(Number(t.inflow ?? 0))} units`, color: IN_COL },
                    { label: "Consumed", value: `${num(Number(t.outflow ?? 0))} units`, color: OUT_COL },
                    { label: "SKUs that moved", value: num(Number(t.skus ?? 0)), note: `over ${num(Number(t.months ?? 0))} months` },
                  ],
                  about,
                }}>
                <FigureBody value={`${signed(Number(t.net ?? 0))} units`} lines={[
                  `Received ${countAbbr(Number(t.inflow ?? 0))} · consumed ${countAbbr(Number(t.outflow ?? 0))}`,
                  `${num(Number(t.skus ?? 0))} SKUs over ${num(Number(t.months ?? 0))} months`,
                ]} />
              </KpiPanel>
              <KpiPanel id="months" title="Received and consumed" context="units each month" place={{ col: 5, span: 8, row: 1 }}
                label="Units received and consumed each month"
                drawer={{
                  table: <DrawerTable title="Each month" rows={months.map((m, i) => ({ ...m, level: levels[i] }))} rowKey={(m) => `${m.year}-${m.month}`} caption="Stock movement by month"
                    columns={[
                      { label: "Month", value: (m) => m.label, text: true },
                      { label: "Received", value: (m) => num(m.inflow), raw: (m) => m.inflow, unit: "units" },
                      { label: "Consumed", value: (m) => num(m.outflow), raw: (m) => m.outflow, unit: "units" },
                      { label: "Net", value: (m) => signed(m.net), raw: (m) => m.net, unit: "units" },
                      { label: "Level", value: (m) => signed(m.level), raw: (m) => m.level, unit: "units" },
                    ]} />,
                  about,
                }}>
                <MonthCombo ariaLabel="Units received and consumed each month" layout="group" format={countAbbr}
                  series={[{ key: "inflow", label: "Received", color: IN_COL }, { key: "outflow", label: "Consumed", color: OUT_COL }]}
                  months={months.map((m, i) => ({ key: `${m.year}-${m.month}`, label: m.label, values: { inflow: m.inflow, outflow: m.outflow }, detail: `net ${signed(m.net)} · level ${signed(levels[i])}` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the items that moved most" ariaLabel="Items built up and drawn down most" height={320}
        places={[{ col: 1, span: 6, row: 1 }, { col: 7, span: 6, row: 1 }]}>
        {(d) => (
          <>
            <KpiPanel id="up" title="Built up most" context="net increase over the period" place={{ col: 1, span: 6, row: 1 }}
              label="The items whose stock built up most" drawer={{ table: movers(d.risers ?? [], "Built up most") }}>
              <RankBars ariaLabel="Net increase of the items built up most" color={IN_COL} format={countAbbr}
                rows={(d.risers ?? []).slice(0, 7).map((r) => ({ key: r.material, label: r.name, value: Math.abs(r.net), valueLabel: signed(r.net) }))} />
            </KpiPanel>
            <KpiPanel id="down" title="Drawn down most" context="net decrease over the period" place={{ col: 7, span: 6, row: 1 }}
              label="The items whose stock was drawn down most" drawer={{ table: movers(d.fallers ?? [], "Drawn down most") }}>
              <RankBars ariaLabel="Net decrease of the items drawn down most" color={OUT_COL} format={countAbbr}
                rows={(d.fallers ?? []).slice(0, 7).map((r) => ({ key: r.material, label: r.name, value: Math.abs(r.net), valueLabel: signed(r.net) }))} />
            </KpiPanel>
          </>
        )}
      </KpiBand>

      <TableCard title="Every month's movement" note="Internal only: billed data has no month grain. Sort, search and export below." kpiKey="stock-change" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
