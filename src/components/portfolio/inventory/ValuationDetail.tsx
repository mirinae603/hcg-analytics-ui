"use client";
// Valuation: what the stock at the count is worth at book cost and at retail (MRP), the markup
// between them, how it ages and where it sits. A proxy: one count, and MRP stands in for the selling
// price, which the source data does not carry.
//   band 1  the book value on the hero (SKUs, its share of retail) · the retail value · the
//           unrealised markup
//   band 2  cost and retail by age band · cost and markup by category · the categories with the
//           highest markup
// then every item's book value. Answer: GET /kpi/inventory-valuation/insights for the hospital and
// type chosen; the table is GET /kpi/inventory-valuation-table.
import React from "react";
import { TbCoins } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { GOOD, MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, inr, num } from "@/lib/kpiFormat";
import { STOCK, shareOf } from "./shared";

type Cat = { name: string; cost: number; mrp: number; markup: number; markup_pct: number; skus: number };
type Insights = {
  totals?: { cost?: number; mrp?: number; markup?: number; markup_pct?: number; skus?: number; qty?: number };
  age?: { label: string; cost: number; mrp: number; qty: number; skus: number }[];
  categories?: Cat[];
};

const COLUMNS = [
  { field: "year", label: "Year" }, { field: "period", label: "Period" }, { field: "materialId", label: "Material" },
  { field: "materialName", label: "Description" }, { field: "materialGroup", label: "Category" },
  { field: "inventoryValuation", label: "Book value", kind: "inr" as const },
];

export default function ValuationDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/inventory-valuation/insights", type.params);
  const catDrill = useDrillDrawer({ kpi: "current-stock-value", dim: "material_group", measure: "stock_value_cost", noun: "items", dimLabel: "Category", format: inr, type: type.type });

  const about = (
    <p>A proxy: a single stock count, valued at book cost and at MRP; the true selling price is not in the source data. Unrealised markup is retail value − book value.</p>
  );
  const catColumns = [
    { label: "Category", value: (c: Cat) => catName(c.name), text: true },
    { label: "Book value", value: (c: Cat) => rupeesExact(c.cost), raw: (c: Cat) => c.cost, unit: "₹" as const },
    { label: "Retail value", value: (c: Cat) => rupeesExact(c.mrp), raw: (c: Cat) => c.mrp, unit: "₹" as const },
    { label: "Markup", value: (c: Cat) => rupeesExact(c.markup), raw: (c: Cat) => c.markup, unit: "₹" as const },
    { label: "Markup %", value: (c: Cat) => `+${c.markup_pct.toFixed(0)}%`, raw: (c: Cat) => c.markup_pct, unit: "%" as const },
    { label: "SKUs", value: (c: Cat) => num(c.skus), raw: (c: Cat) => c.skus },
  ];

  return (
    <KpiPage kpiKey="inventory-valuation" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the valuation" ariaLabel="Book value, retail value and markup" height={190}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const cost = Number(t.cost ?? 0), mrp = Number(t.mrp ?? 0), markup = Number(t.markup ?? 0);
          return (
            <>
              <KpiPanel id="book" hero icon={TbCoins} title="Book value" context="at cost" place={{ col: 1, span: 4, row: 1 }}
                label={`Book value ${inr(cost)}, ${num(Number(t.skus ?? 0))} SKUs, ${shareOf(cost, mrp)} of retail value`}
                drawer={{ figures: [
                  { label: "Book value", value: rupeesExact(cost), note: `${shareOf(cost, mrp)} of retail value` },
                  { label: "Retail value", value: rupeesExact(mrp), note: "at MRP" },
                  { label: "Unrealised markup", value: rupeesExact(markup), note: `+${Number(t.markup_pct ?? 0).toFixed(0)}% over book cost` },
                  { label: "SKUs on the shelf", value: num(Number(t.skus ?? 0)), note: `${num(Number(t.qty ?? 0))} units` },
                ], about }}>
                <FigureBody value={inr(cost)} lines={[`${num(Number(t.skus ?? 0))} SKUs on the shelf · at cost`, `${shareOf(cost, mrp)} of retail value`]} />
              </KpiPanel>
              <KpiPanel id="retail" title="Retail value" context="at MRP" place={{ col: 5, span: 4, row: 1 }}
                label={`Retail value ${inr(mrp)} at MRP`} drawer={{ figures: [{ label: "Retail value", value: rupeesExact(mrp) }], about }}>
                <FigureBody value={inr(mrp)} lines={["at MRP, the selling basis (a proxy)"]} />
              </KpiPanel>
              <KpiPanel id="markup" title="Unrealised markup" place={{ col: 9, span: 4, row: 1 }}
                label={`Unrealised markup ${inr(markup)}, ${Number(t.markup_pct ?? 0).toFixed(0)}% over book cost`}
                drawer={{ figures: [{ label: "Unrealised markup", value: rupeesExact(markup), note: `${shareOf(markup, mrp)} of retail value` }] }}>
                <FigureBody value={inr(markup)} lines={[`+${Number(t.markup_pct ?? 0).toFixed(0)}% over book cost`, `${shareOf(markup, mrp)} of retail value`]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the value by age and category" ariaLabel="Value by age, by category and markup leaders" height={330}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 4, row: 1 }, { col: 10, span: 3, row: 1 }]}>
        {(d) => {
          const age = d.age ?? [];
          const cats = [...(d.categories ?? [])].sort((a, b) => b.cost - a.cost);
          const leaders = [...cats].sort((a, b) => b.markup_pct - a.markup_pct).slice(0, 8);
          return (
            <>
              <KpiPanel id="age" title="Book and retail by age" context="days since received" place={{ col: 1, span: 5, row: 1 }}
                label="Book value against retail value in each age band"
                drawer={{ table: <DrawerTable title="Every age band" rows={age} rowKey={(a) => a.label} caption="Valuation by age band"
                  columns={[
                    { label: "Age (days)", value: (a) => a.label, text: true },
                    { label: "Book value", value: (a) => rupeesExact(a.cost), raw: (a) => a.cost, unit: "₹" },
                    { label: "Retail value", value: (a) => rupeesExact(a.mrp), raw: (a) => a.mrp, unit: "₹" },
                    { label: "Units", value: (a) => num(a.qty), raw: (a) => a.qty, unit: "units" },
                    { label: "SKUs", value: (a) => num(a.skus), raw: (a) => a.skus },
                  ]} /> }}>
                <MonthCombo ariaLabel="Book value against retail value by age band" layout="alternatives" format={inr}
                  series={[{ key: "cost", label: "Book value", color: MEASURE }, { key: "mrp", label: "Retail value", color: PLAIN }]}
                  months={age.map((a) => ({ key: a.label, label: a.label, values: { cost: a.cost, mrp: a.mrp }, detail: `${num(a.skus)} SKUs` }))} />
              </KpiPanel>
              <KpiPanel id="categories" interactive title="Where the capital sits" context="book value by category" place={{ col: 6, span: 4, row: 1 }}
                label="Book value by category"
                drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.name} caption="Valuation by category" columns={catColumns} /> }}>
                <RankBars ariaLabel="Book value by category" color={MEASURE} format={inr}
                  rows={cats.slice(0, 10).map((c) => ({ key: c.name, label: catName(c.name), value: c.cost, valueLabel: inr(c.cost), aside: `${inr(c.mrp)} retail`, onClick: () => catDrill.open(c.name, catName(c.name)) }))} />
              </KpiPanel>
              <KpiPanel id="markup-leaders" interactive title="Highest markup" place={{ col: 10, span: 3, row: 1 }}
                label="The categories with the highest markup over cost"
                drawer={{ table: <DrawerTable title="The highest markups" rows={leaders} rowKey={(c) => c.name} caption="Markup leaders" columns={catColumns} /> }}>
                <RankBars ariaLabel="Markup over cost by category" color={GOOD} format={(v) => `+${v.toFixed(0)}%`}
                  rows={leaders.map((c) => ({ key: c.name, label: catName(c.name), value: c.markup_pct, valueLabel: `+${c.markup_pct.toFixed(0)}%`, aside: inr(c.markup), onClick: () => catDrill.open(c.name, catName(c.name)) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every item's book value" note="A proxy: one stock count, retail at MRP. Sort, search and export below." kpiKey="inventory-valuation" endpoint="/kpi/inventory-valuation-table" columns={COLUMNS} type={type.type} />
      {catDrill.drawer}
    </KpiPage>
  );
}
