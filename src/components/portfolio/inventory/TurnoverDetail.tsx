"use client";
// Turnover: how many times a year the stock turns, the yearly cost of what is consumed (internal
// issue and patient billing) over the stock value at the count, and where it does not turn.
//   band 1  the turnover on the hero (months on hand, its speed) · the capital frozen in categories
//           turning under 1× · the value that actually turns
//   band 2  the consumption by month · the value by speed of turn
//   band 3  each category's turnover · the cash traps (categories under 1×, by value)
// then every item's turnover. Answer: GET /kpi/inventory-turnover-ratio/insights for the hospital
// and type chosen.
import React from "react";
import { TbGauge } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { INK } from "@/components/portfolio/ledger/kit";
import { GOOD, LOSS, MEASURE, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, inr, num } from "@/lib/kpiFormat";
import { STOCK, shareOf } from "./shared";

type Cat = { name: string; itr: number; cogs: number; inv: number; skus: number };
type Insights = {
  timeline_billed_available?: boolean;
  totals?: { portfolio_itr?: number; cogs_6mo?: number; cogs_annual?: number; inventory?: number; months_on_hand?: number; total_skus?: number; movers?: number; movers_itr?: number };
  categories?: Cat[];
  bands?: { key: string; label: string; count: number; value: number }[];
  timeline?: { label: string; month: string; value: number }[];
};

const SPEED: Record<string, string> = { dead: URGENCY.unknown, slow: URGENCY.soon, moderate: URGENCY.watch, fast: URGENCY.fine };
const speedColor = (itr: number) => (itr <= 0.001 ? SPEED.dead : itr < 1 ? SPEED.slow : itr < 4 ? SPEED.moderate : SPEED.fast);
const speedLabel = (itr: number) => (itr <= 0.001 ? "Dead" : itr < 1 ? "Slow" : itr < 4 ? "Moderate" : "Fast");
const times = (v: number) => `${v.toFixed(2)}×`;

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "material_group", label: "Category" }, { field: "consumption_cost", label: "COGS", kind: "inr" as const },
  { field: "closing_stock_value", label: "Inventory", kind: "inr" as const }, { field: "turnover_annualized", label: "Turnover", kind: "num" as const },
];

export default function TurnoverDetail() {
  const type = useMaterialType("consumption");
  const answer = useKpiAnswer<Insights>("/kpi/inventory-turnover-ratio/insights", type.params);
  const catDrill = useDrillDrawer({ kpi: "inventory-turnover-ratio", dim: "material_group", measure: "closing_stock_value", noun: "items", dimLabel: "Category", format: inr, type: type.type });

  const about = (
    <p>Turnover = the yearly cost of goods consumed ÷ the stock value at the count. &quot;COGS&quot; includes both internal goods issue and patient billing (IP and OP). 4× a year is the healthy mark; months on hand is 12 ÷ turnover. A category under 1× freezes its capital.</p>
  );
  const catColumns = [
    { label: "Category", value: (c: Cat) => catName(c.name), text: true },
    { label: "Turnover", value: (c: Cat) => times(c.itr), raw: (c: Cat) => c.itr },
    { label: "Speed", value: (c: Cat) => speedLabel(c.itr), text: true },
    { label: "Stock value", value: (c: Cat) => rupeesExact(c.inv), raw: (c: Cat) => c.inv, unit: "₹" as const },
    { label: "COGS", value: (c: Cat) => rupeesExact(c.cogs), raw: (c: Cat) => c.cogs, unit: "₹" as const },
    { label: "SKUs", value: (c: Cat) => num(c.skus), raw: (c: Cat) => c.skus },
  ];

  return (
    <KpiPage kpiKey="inventory-turnover-ratio" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the turnover" ariaLabel="Turnover, frozen capital and moving value" height={200}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const itr = Number(t.portfolio_itr ?? 0), inv = Number(t.inventory ?? 0);
          const cats = d.categories ?? [];
          const dead = (d.bands ?? []).find((b) => b.key === "dead")?.value ?? 0;
          const moving = Math.max(0, inv - dead);
          const slow = cats.filter((c) => c.itr < 1);
          const frozen = slow.reduce((s, c) => s + c.inv, 0);
          return (
            <>
              <KpiPanel id="turnover" hero icon={TbGauge} title="Turnover" context="a year" place={{ col: 1, span: 4, row: 1 }}
                label={itr > 0 ? `Turnover ${times(itr)} a year, ${speedLabel(itr)}, about ${Number(t.months_on_hand ?? 0).toFixed(1)} months on hand` : "No consumption in this scope: turnover is undefined"}
                drawer={{ figures: [
                  { label: "Turnover", value: times(itr), note: "against a 4× healthy mark" },
                  { label: "Months on hand", value: Number(t.months_on_hand ?? 0).toFixed(1) },
                  { label: "COGS, the months held", value: rupeesExact(Number(t.cogs_6mo ?? 0)) },
                  { label: "COGS, a year", value: rupeesExact(Number(t.cogs_annual ?? 0)) },
                  { label: "Stock value", value: rupeesExact(inv) },
                  { label: "Items that move", value: num(Number(t.movers ?? 0)), note: `of ${num(Number(t.total_skus ?? 0))}; their turnover ${times(Number(t.movers_itr ?? 0))}` },
                ], about }}>
                <FigureBody value={times(itr)} lines={itr > 0
                  ? [`${speedLabel(itr)} · ≈ ${Number(t.months_on_hand ?? 0).toFixed(1)} months on hand`, `${shareOf(Math.min(itr, 4), 4)} of the 4× healthy mark`]
                  : ["No consumption in this scope: cover is undefined"]} />
              </KpiPanel>
              <KpiPanel id="frozen" title="Capital frozen" context="categories under 1×" place={{ col: 5, span: 4, row: 1 }}
                label={`Capital frozen ${inr(frozen)} in ${slow.length} slow-moving categories, ${shareOf(frozen, inv)} of the stock value`}
                drawer={{ figures: [{ label: "Capital frozen", value: rupeesExact(frozen), note: `${slow.length} categories under 1× · ${shareOf(frozen, inv)} of the stock value`, color: LOSS }] }}>
                <FigureBody value={inr(frozen)} lines={[`${slow.length} slow-moving categories`, `${shareOf(frozen, inv)} of the stock value`]} />
              </KpiPanel>
              <KpiPanel id="moving" title="Actively moving" place={{ col: 9, span: 4, row: 1 }}
                label={`Actively moving ${inr(moving)}, ${shareOf(moving, inv)} of the stock value`}
                drawer={{ figures: [{ label: "Value that turns", value: rupeesExact(moving), note: `${shareOf(moving, inv)} of the stock value`, color: GOOD }] }}>
                <FigureBody value={inr(moving)} lines={["the part that actually turns", `${shareOf(moving, inv)} of the stock value`]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the consumption by month" ariaLabel="Consumption by month and value by speed" height={280}
        places={[{ col: 1, span: 8, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const tl = d.timeline ?? [], bands = d.bands ?? [];
          const tv = bands.reduce((s, b) => s + b.value, 0);
          return (
            <>
              <KpiPanel id="cogs" title="Consumption by month" context={d.timeline_billed_available ? "internal issue and patient billing" : "internal issue only: billed cost has no month here"}
                place={{ col: 1, span: 8, row: 1 }} label="Cost of goods consumed each month"
                drawer={{ table: <DrawerTable title="Each month" rows={tl} rowKey={(m) => m.month} caption="Consumption by month"
                  columns={[{ label: "Month", value: (m) => m.label, text: true }, { label: "Cost consumed", value: (m) => rupeesExact(m.value), raw: (m) => m.value, unit: "₹" }]} /> }}>
                <MonthCombo ariaLabel="Cost of goods consumed each month" format={inr}
                  series={[{ key: "value", label: "Cost consumed", color: MEASURE }]}
                  months={tl.map((m) => ({ key: m.month, label: m.label, values: { value: m.value } }))} />
              </KpiPanel>
              <KpiPanel id="speed" title="Speed mix" context="value by how fast it turns" place={{ col: 9, span: 4, row: 1 }}
                label="Stock value by speed of turn"
                drawer={{ table: <DrawerTable title="Every speed" rows={bands} rowKey={(b) => b.key} caption="Stock value by speed of turn"
                  columns={[
                    { label: "Speed", value: (b) => b.label, text: true },
                    { label: "Value", value: (b) => rupeesExact(b.value), raw: (b) => b.value, unit: "₹" },
                    { label: "Items", value: (b) => num(b.count), raw: (b) => b.count },
                  ]} /> }}>
                <RankBars ariaLabel="Stock value by speed of turn" color={MEASURE} format={inr}
                  rows={bands.map((b) => ({ key: b.key, label: b.label, value: b.value, valueLabel: inr(b.value), color: SPEED[b.key] ?? INK, hatched: b.key === "dead", aside: shareOf(b.value, tv) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the categories' turnover" ariaLabel="Turnover by category and cash traps" height={340}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {(d) => {
          const cats = d.categories ?? [];
          const traps = cats.filter((c) => c.itr < 1).sort((a, b) => b.inv - a.inv).slice(0, 8);
          return (
            <>
              <KpiPanel id="velocity" interactive title="Turnover by category" context="the categories worth most" place={{ col: 1, span: 7, row: 1 }}
                label="Each category's turnover"
                drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.name} caption="Turnover by category" columns={catColumns} /> }}>
                <RankBars ariaLabel="Turnover by category" color={MEASURE} format={times}
                  rows={cats.map((c) => ({ key: c.name, label: catName(c.name), value: c.itr, valueLabel: times(c.itr), color: speedColor(c.itr), aside: `${speedLabel(c.itr)} · ${inr(c.inv)}`, onClick: () => catDrill.open(c.name, catName(c.name)) }))} />
              </KpiPanel>
              <KpiPanel id="traps" interactive title="Cash traps" context="capital frozen, under 1×" place={{ col: 8, span: 5, row: 1 }}
                label="The slow categories holding the most value"
                drawer={{ table: <DrawerTable title="Every category under 1×" rows={traps} rowKey={(c) => c.name} caption="Cash traps" columns={catColumns} /> }}>
                <RankBars ariaLabel="Value frozen in slow categories" color={LOSS} format={inr}
                  rows={traps.map((c) => ({ key: c.name, label: catName(c.name), value: c.inv, valueLabel: inr(c.inv), aside: `${times(c.itr)} a year`, onClick: () => catDrill.open(c.name, catName(c.name)) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every item's turnover" note="Sort, search and export below." kpiKey="inventory-turnover-ratio" columns={COLUMNS} type={type.type} />
      {catDrill.drawer}
    </KpiPage>
  );
}
