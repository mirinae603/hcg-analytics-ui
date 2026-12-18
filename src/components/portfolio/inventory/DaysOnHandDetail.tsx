"use client";
// DOH (days of inventory on hand): how many days the stock at the count would last at the daily
// consumption up to it (internal issue and patient billing together).
//   band 1  the days of cover on the hero (HCG's formula: closing value ÷ average daily value) ·
//           the value at stock-out risk (under 30 days) · overstock (over a year) · idle stock
//   band 2  the value in each coverage band, from stock-out to no movement
//   band 3  the items to reorder first (fewest days left) · the overstock sinks
// then every item's cover. Answer: GET /kpi/days-on-hand/insights for the hospital and type.
import React from "react";
import { TbCalendarStats } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { LOSS, MEASURE, PLAIN, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { countAbbr, inr, num } from "@/lib/kpiFormat";
import { STOCK, shareOf } from "./shared";

type Band = { key: string; label: string; count: number; value: number; qty: number };
type Line = { name: string; material: string; doh: number; value: number; qty: number; daily?: number };
type Insights = {
  totals?: Record<string, number | boolean | null>;
  bands?: Band[];
  reorder?: Line[];
  overstock?: Line[];
};

/** The coverage bands, stock-out first, on the urgency scale both ways from healthy: too little
 *  (coral's strong step, then butter), healthy (sage), plenty (plain stone), then too much (butter,
 *  then coral); no movement is stone. Every band prints its name, so colour is never the only cue. */
const COVER = [
  { key: "critical", label: "< 15 days", color: URGENCY.now },
  { key: "low", label: "15–30 days", color: URGENCY.watch },
  { key: "healthy", label: "30–90 days", color: URGENCY.fine },
  { key: "ample", label: "90–180 days", color: PLAIN },
  { key: "excess", label: "180–365 days", color: URGENCY.watch },
  { key: "overstock", label: "365+ days", color: URGENCY.soon },
  { key: "nonmoving", label: "No movement", color: URGENCY.unknown },
] as const;

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "material_group", label: "Category" }, { field: "stock_qty", label: "Stock qty", kind: "num" as const },
  { field: "avg_daily_consumption", label: "Daily use", kind: "num" as const }, { field: "doh_days", label: "DOH (days)", kind: "num" as const },
];

const n = (v: number | boolean | null | undefined) => Number(v ?? 0);

export default function DaysOnHandDetail() {
  const type = useMaterialType("consumption");
  const answer = useKpiAnswer<Insights>("/kpi/days-on-hand/insights", type.params);

  const about = (
    <>
      <p>Days of cover is HCG&apos;s formula: the closing stock value at the count ÷ the average daily value consumed (internal goods issue and patient billing, IP and OP) up to it.</p>
      <p>The bands count each item by its own cover: its stock ÷ its average daily consumption. An item with no consumption has no cover and is idle.</p>
    </>
  );

  const lineTable = (rows: Line[], title: string, caption: string) => (
    <DrawerTable title={title} rows={rows} rowKey={(r) => r.material} caption={caption}
      columns={[
        { label: "Item", value: (r) => r.name, text: true },
        { label: "Material", value: (r) => r.material, text: true },
        { label: "Days on hand", value: (r) => r.doh.toFixed(1), raw: (r) => r.doh },
        { label: "Value", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
        { label: "Stock", value: (r) => num(r.qty), raw: (r) => r.qty, unit: "units" },
      ]} />
  );

  return (
    <KpiPage kpiKey="days-on-hand" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the days of cover" ariaLabel="Days of cover, stock-out risk, overstock and idle stock" height={210}
        places={[1, 4, 7, 10].map((col) => ({ col, span: 3, row: 1 }))}>
        {(d) => {
          const t = d.totals ?? {};
          const days = n(t.days_inventory_value);
          const bandBy = new Map((d.bands ?? []).map((b) => [b.key, b]));
          const moving = COVER.filter((c) => c.key !== "nonmoving").reduce((s, c) => s + Number(bandBy.get(c.key)?.value ?? 0), 0);
          const critical = bandBy.get("critical"), low = bandBy.get("low");
          return (
            <>
              <KpiPanel id="cover" hero icon={TbCalendarStats} title="Days of cover" place={{ col: 1, span: 3, row: 1 }}
                label={`${Math.round(days)} days of cover, against a 30 to 90 day target`}
                drawer={{
                  figures: [
                    { label: "Days of cover", value: `${days.toFixed(1)} days` },
                    { label: "Closing stock value", value: rupeesExact(n(t.closing_inventory_value)) },
                    { label: "Average daily value consumed", value: rupeesExact(n(t.avg_daily_value)) },
                    { label: "Median item cover", value: `${n(t.median_doh).toFixed(1)} days`, note: "by quantity, items that moved" },
                  ],
                  about,
                }}>
                <FigureBody value={`${Math.round(days)} days`} lines={[
                  `${inr(n(t.closing_inventory_value))} closing value · vs a 30–90 day target`,
                  ...(t.billed_applicable === false ? ["Internal consumption only: patient-billed cost has no per-hospital split in the source data"] : []),
                ]} />
              </KpiPanel>
              <KpiPanel id="risk" title="Stock-out risk" context="under 30 days" place={{ col: 4, span: 3, row: 1 }}
                label={`Stock-out risk ${inr(n(t.risk_value))}, ${num(n(t.risk_count))} items under 30 days of cover`}
                drawer={{ figures: [
                  { label: "Under 15 days", value: rupeesExact(critical?.value ?? 0), note: `${num(critical?.count ?? 0)} items`, color: URGENCY.now },
                  { label: "15–30 days", value: rupeesExact(low?.value ?? 0), note: `${num(low?.count ?? 0)} items`, color: URGENCY.watch },
                ] }}>
                <FigureBody value={inr(n(t.risk_value))} lines={[`${num(n(t.risk_count))} items · ${num(critical?.count ?? 0)} under 15 days`]} />
              </KpiPanel>
              <KpiPanel id="overstock" title="Overstock" context="over a year of cover" place={{ col: 7, span: 3, row: 1 }}
                label={`Overstock ${inr(n(t.overstock_value))}, ${num(n(t.overstock_count))} items`}
                drawer={{ figures: [{ label: "Overstock value", value: rupeesExact(n(t.overstock_value)), note: `${shareOf(n(t.overstock_value), moving)} of the value that moves` }] }}>
                <FigureBody value={inr(n(t.overstock_value))} lines={[`${num(n(t.overstock_count))} items · ${shareOf(n(t.overstock_value), moving)} of moving value`]} />
              </KpiPanel>
              <KpiPanel id="idle" title="Idle stock" context="no movement" place={{ col: 10, span: 3, row: 1 }}
                label={`Idle stock ${inr(n(t.nonmoving_value))}, ${num(n(t.nonmoving_skus))} items`}
                drawer={{ figures: [{ label: "Idle value", value: rupeesExact(n(t.nonmoving_value)), note: `${shareOf(n(t.nonmoving_value), n(t.total_value))} of the stock value` }], link: { href: "/kpi/non-moving-inventory", name: "Non-Moving" } }}>
                <FigureBody value={inr(n(t.nonmoving_value))} lines={[`${num(n(t.nonmoving_skus))} of ${num(n(t.total_skus))} items · ${shareOf(n(t.nonmoving_value), n(t.total_value))} of value`]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the coverage bands" ariaLabel="Stock value by days of cover" height={300}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(d) => {
          const bandBy = new Map((d.bands ?? []).map((b) => [b.key, b]));
          const rows = COVER.map((c) => ({ ...c, value: Number(bandBy.get(c.key)?.value ?? 0), count: Number(bandBy.get(c.key)?.count ?? 0), qty: Number(bandBy.get(c.key)?.qty ?? 0) }));
          const total = rows.reduce((s, r) => s + r.value, 0);
          return (
            <KpiPanel id="bands" title="Value by days of cover" context="short → healthy → idle" place={{ col: 1, span: 12, row: 1 }}
              label="Stock value in each coverage band"
              drawer={{
                table: <DrawerTable title="Every coverage band" rows={rows} rowKey={(r) => r.key} caption="Stock value by days of cover"
                  columns={[
                    { label: "Cover", value: (r) => r.label, text: true },
                    { label: "Value", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                    { label: "Share", value: (r) => shareOf(r.value, total, 1), raw: (r) => (total ? (r.value / total) * 100 : null), unit: "%" },
                    { label: "Items", value: (r) => num(r.count), raw: (r) => r.count },
                    { label: "Stock", value: (r) => num(r.qty), raw: (r) => r.qty, unit: "units" },
                  ]} />,
                about,
              }}>
              <RankBars ariaLabel="Stock value by days of cover" color={MEASURE} format={inr}
                rows={rows.map((r) => ({ key: r.key, label: r.label, value: r.value, valueLabel: inr(r.value), color: r.color, hatched: r.key === "nonmoving", aside: `${countAbbr(r.count)} items · ${shareOf(r.value, total)}` }))} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the items to reorder" ariaLabel="Reorder first and overstock sinks" height={340}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {(d) => {
          const reorder = d.reorder ?? [], over = d.overstock ?? [];
          return (
            <>
              <KpiPanel id="reorder" title="Reorder first" context="fewest days of cover left" place={{ col: 1, span: 7, row: 1 }}
                label="The items with the fewest days of cover"
                drawer={{ table: lineTable(reorder, "The items with the fewest days left", "Reorder priority") }}>
                <RankBars ariaLabel="Days of cover of the items to reorder first" color={LOSS} format={(v) => `${v.toFixed(0)} d`}
                  rows={reorder.map((r) => ({ key: r.material, label: r.name, value: r.doh, valueLabel: `${r.doh.toFixed(1)} days`, aside: `${inr(r.value)} · ${num(r.daily ?? 0)}/day` }))} />
              </KpiPanel>
              <KpiPanel id="sinks" title="Overstock sinks" context="over a year of cover" place={{ col: 8, span: 5, row: 1 }}
                label="The overstocked items holding the most value"
                drawer={{ table: lineTable(over, "The overstocked items worth most", "Overstock sinks") }}>
                <RankBars ariaLabel="Value of the overstocked items" color={LOSS} format={inr}
                  rows={over.map((r) => ({ key: r.material, label: r.name, value: r.value, valueLabel: inr(r.value), aside: `${num(r.doh)} days` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every item's cover" note="Each item at each hospital with its days on hand; sort, search and export below." kpiKey="days-on-hand" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
