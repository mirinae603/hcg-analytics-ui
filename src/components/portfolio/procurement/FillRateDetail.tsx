"use client";
// Fill Rate: how much of what was ordered has been received, per hospital. A proxy: 1 − open ÷
// ordered, shown capped at 100% (some lines over-receive); the true service level is not in the
// source data.
//   band 1  the fill rate on the hero (ordered, open, hospitals; the raw figure when capped) · fill
//           against order volume per hospital (dot area = open units)
//   band 2  the hospitals in each completion band · the lowest fill rates
// then every hospital's figures. Answer: GET /kpi/fill-rate/insights for the hospital and material
// type chosen.
import React from "react";
import { TbPackageImport } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { Scatter } from "@/components/portfolio/ledger/scatter";
import { LOSS, MEASURE } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { useMaterialType } from "@/hooks/useMaterialType";
import { countAbbr, num } from "@/lib/kpiFormat";
import { PO, pct1 } from "./shared";

type Plant = { plant: string; comp: number; ordered: number; open: number };
type Insights = {
  totals?: { overall?: number; overall_raw?: number; capped?: boolean; plants?: number; open_qty?: number; ordered_qty?: number; perfect?: number; best_plant?: string; worst_plant?: string };
  worst?: Plant[];
  plants?: Plant[];
  dist?: { label: string; plants: number }[];
};

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "ordered_qty", label: "Ordered", kind: "num" as const },
  { field: "open_qty", label: "Open", kind: "num" as const }, { field: "fill_rate_pct", label: "Fill %", kind: "num" as const },
];

export default function FillRateDetail() {
  const type = useMaterialType("procurement");
  const answer = useKpiAnswer<Insights>("/kpi/fill-rate/insights", type.params);
  const plants = usePlantNames();
  const name = (c: string) => plants[c] ?? c;

  const about = (
    <p>A proxy: fill rate = 1 − open quantity ÷ ordered quantity, shown capped at 100% because some lines over-receive. The true service level (an agreed SLA) is not in the source data.</p>
  );
  const plantTable = (rows: Plant[], title: string) => (
    <DrawerTable title={title} rows={rows} rowKey={(r) => r.plant} caption={title}
      columns={[
        { label: "Hospital", value: (r) => name(r.plant), text: true },
        { label: "Fill rate", value: (r) => pct1(r.comp), raw: (r) => r.comp, unit: "%" },
        { label: "Ordered", value: (r) => num(r.ordered), raw: (r) => r.ordered, unit: "units" },
        { label: "Open", value: (r) => num(r.open), raw: (r) => r.open, unit: "units" },
      ]} />
  );

  return (
    <KpiPage kpiKey="fill-rate" source={PO} type={type} about={about}>
      <KpiBand answer={answer} what="the fill rate" ariaLabel="Fill rate and the hospitals by volume" height={300}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const rows = d.plants ?? [];
          return (
            <>
              <KpiPanel id="fill" hero icon={TbPackageImport} title="Order fulfilment" context="a proxy" place={{ col: 1, span: 4, row: 1 }}
                label={`Fill rate ${pct1(Number(t.overall ?? 0))} across ${num(Number(t.plants ?? 0))} hospitals`}
                drawer={{ figures: [
                  { label: "Fill rate", value: pct1(Number(t.overall ?? 0)), note: t.capped ? `shown capped at 100%; the raw figure is ${pct1(Number(t.overall_raw ?? 0))}` : undefined },
                  { label: "Ordered", value: `${num(Number(t.ordered_qty ?? 0))} units` },
                  { label: "Open", value: `${num(Number(t.open_qty ?? 0))} units`, color: LOSS },
                  { label: "Hospitals", value: num(Number(t.plants ?? 0)), note: `${num(Number(t.perfect ?? 0))} fully filled` },
                  { label: "Best · worst", value: `${name(t.best_plant ?? "—")} · ${name(t.worst_plant ?? "—")}` },
                ], about }}>
                <FigureBody value={pct1(Number(t.overall ?? 0))} lines={[
                  `Received ${countAbbr(Math.max(0, Number(t.ordered_qty ?? 0) - Number(t.open_qty ?? 0)))} · open ${countAbbr(Number(t.open_qty ?? 0))} units`,
                  `${num(Number(t.plants ?? 0))} hospitals${t.capped ? " · shown capped at 100%" : ""}`,
                ]} />
              </KpiPanel>
              <KpiPanel id="priority" title="Fulfilment priority" context="dot area = open units" place={{ col: 5, span: 8, row: 1 }}
                label="Each hospital's fill rate against the units it ordered" drawer={{ table: plantTable(rows, "Every hospital"), about: <p>High volume and under-filled (low and to the right) is the place to fix first.</p> }}>
                <Scatter ariaLabel="Fill rate against units ordered by hospital" noun="hospitals" sizeLabel="dot area = open units"
                  series={[{ key: "h", label: "Hospital", color: MEASURE }]} legend={false}
                  x={{ kind: "log", label: "Units ordered", tick: countAbbr }}
                  y={{ kind: "linear", label: "Fill rate", tick: (v) => `${Math.round(v)}%`, floor: 0 }}
                  points={rows.map((r) => ({ key: r.plant, x: Math.max(1, r.ordered), y: r.comp, size: r.open, series: "h", label: name(r.plant), detail: `${pct1(r.comp)} filled · ${countAbbr(r.ordered)} ordered · ${countAbbr(r.open)} open` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the completion bands" ariaLabel="Completion distribution and the lowest fill rates" height={300}
        places={[{ col: 1, span: 6, row: 1 }, { col: 7, span: 6, row: 1 }]}>
        {(d) => {
          const dist = d.dist ?? [], worst = d.worst ?? [];
          return (
            <>
              <KpiPanel id="dist" title="Completion distribution" context="hospitals in each fill band" place={{ col: 1, span: 6, row: 1 }}
                label="The number of hospitals in each fill-rate band"
                drawer={{ table: <DrawerTable title="Every band" rows={dist} rowKey={(b) => b.label} caption="Hospitals by fill-rate band"
                  columns={[{ label: "Fill rate", value: (b) => b.label, text: true }, { label: "Hospitals", value: (b) => num(b.plants), raw: (b) => b.plants }]} /> }}>
                <RankBars ariaLabel="Hospitals in each fill-rate band" color={MEASURE} format={(v) => `${Math.round(v)}`}
                  rows={dist.map((b) => ({ key: b.label, label: b.label, value: b.plants, valueLabel: `${num(b.plants)} hospitals` }))} />
              </KpiPanel>
              <KpiPanel id="worst" title="Lowest fill rates" context="the most incomplete orders" place={{ col: 7, span: 6, row: 1 }}
                label="The hospitals with the lowest fill rates" drawer={{ table: plantTable(worst, "Lowest fill rates") }}>
                <RankBars ariaLabel="The lowest fill rates by hospital" color={LOSS} format={(v) => `${Math.round(v)}%`}
                  rows={worst.map((r) => ({ key: r.plant, label: name(r.plant), value: r.comp, valueLabel: pct1(r.comp), aside: `open ${countAbbr(r.open)} of ${countAbbr(r.ordered)}` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every hospital's fill rate" note="A proxy: 1 − open ÷ ordered. Sort, search and export below." kpiKey="fill-rate" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
