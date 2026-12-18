"use client";
// Aging: how old the stock on the shelves is at the last count, by value.
//   band 1  the share of value that is fresh (90 days or less) on the hero · the value-weighted
//           average age · the value over 180 days and beyond a year
//   band 2  the value in each age band · each category's value split by age
//   band 3  the fifty items worth most, by age and value (dot area = quantity)
// then every line with its age. Answers: GET /kpi/aging-distribution by age band and by category ×
// age band, /kpi/inventory-aging (the items) and its /summary, for the hospital and type chosen.
import React from "react";
import { TbHourglassHigh } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { StackBars } from "@/components/portfolio/ledger/charts";
import { Scatter } from "@/components/portfolio/ledger/scatter";
import { MEASURE, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { AGE_BANDS, STOCK, ageBandOf, shareOf } from "./shared";

type AgeRow = { aging_bucket: string; material_group?: string; stock_value?: number; stock_qty?: number; sku_count?: number };
type Item = { "Material Name"?: string; Aging?: number; closing_stock_value?: number; closing_stock_quantity?: number };
type Summary = { material?: { distinct?: number } };

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "material_group", label: "Category" }, { field: "aging_days", label: "Aging (days)", kind: "num" as const },
  { field: "aging_category", label: "Bucket" }, { field: "closing_stock_quantity", label: "Qty", kind: "num" as const },
  { field: "closing_stock_value", label: "Value", kind: "inr" as const },
];

export default function InventoryAgingDetail() {
  const type = useMaterialType("stock");
  const p = type.params;
  const bands = useKpiAnswer<AgeRow[]>("/kpi/aging-distribution", { group_by: "aging_bucket", measures: "stock_value,stock_qty,sku_count", ...p });
  const matrix = useKpiAnswer<AgeRow[]>("/kpi/aging-distribution", { group_by: "material_group,aging_bucket", measures: "stock_value", ...p });
  const items = useKpiAnswer<Item[]>("/kpi/inventory-aging", p);
  const summary = useKpiAnswer<Summary>("/kpi/inventory-aging/summary", p);
  const catDrill = useDrillDrawer({ kpi: "aging-distribution", dim: "material_group", measure: "stock_value", noun: "items", dimLabel: "Category", format: inr, type: type.type });
  const bandDrill = useDrillDrawer({ kpi: "aging-distribution", dim: "aging_bucket", measure: "stock_value", noun: "items", dimLabel: "Age band", format: inr, type: type.type });

  const about = (
    <p>Days since each stock line was received, at the stock count, weighted by its value. The average age takes each band at its middle (15, 60, 135, 270 and 540 days). Fresh is 90 days or less.</p>
  );

  return (
    <KpiPage kpiKey="inventory-aging" source={STOCK} type={type} about={about}>
      <KpiBand answer={bands} what="the stock value by age" ariaLabel="Freshness, average age and aged value" height={200}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(rows) => {
          const at = (k: string) => rows.find((r) => r.aging_bucket === k);
          const b = AGE_BANDS.map((x) => ({ ...x, value: Number(at(x.key)?.stock_value ?? 0), skus: Number(at(x.key)?.sku_count ?? 0) }));
          const total = b.reduce((s, x) => s + x.value, 0);
          const val = (k: string) => b.find((x) => x.key === k)?.value ?? 0;
          const fresh = val("0-30") + val("31-90");
          const aged = val("181-365") + val("365+");
          const frozen = val("365+");
          const frozenSkus = b.find((x) => x.key === "365+")?.skus ?? 0;
          const wAge = total ? b.reduce((s, x) => s + x.value * x.mid, 0) / total : 0;
          const skus = Number(summary.data?.material?.distinct ?? b.reduce((s, x) => s + x.skus, 0));
          const oldest = (items.data ?? []).reduce((mx, s) => Math.max(mx, Number(s.Aging ?? 0)), 0);
          return (
            <>
              <KpiPanel id="fresh" hero icon={TbHourglassHigh} title="Fresh stock" context="90 days or less" place={{ col: 1, span: 4, row: 1 }}
                label={`${shareOf(fresh, total)} of the stock value is fresh: ${inr(fresh)} of ${inr(total)}`}
                drawer={{ figures: [{ label: "Fresh value", value: rupeesExact(fresh), note: "90 days or less" }, { label: "Stock value", value: rupeesExact(total) }], about }}>
                <FigureBody value={shareOf(fresh, total)} lines={[`${inr(fresh)} of ${inr(total)} fresh value on hand`]} />
              </KpiPanel>
              <KpiPanel id="average" title="Average age" context="weighted by value" place={{ col: 5, span: 4, row: 1 }}
                label={`Value-weighted average age ${Math.round(wAge)} days, ${num(skus)} SKUs`}
                drawer={{ figures: [{ label: "Average age", value: `${Math.round(wAge)} days`, note: "value-weighted" }, { label: "SKUs", value: num(skus) }], about }}>
                <FigureBody value={`${Math.round(wAge)} days`} lines={[`${num(skus)} SKUs · ${inr(total)}`, wAge > 90 ? `${Math.round(wAge - 90)} days past the 90-day healthy line` : "within the 90-day healthy line"]} />
              </KpiPanel>
              <KpiPanel id="aged" title="Over 180 days" place={{ col: 9, span: 4, row: 1 }}
                label={`Over 180 days ${inr(aged)}, ${shareOf(aged, total)} of value; beyond a year ${inr(frozen)}`}
                drawer={{
                  figures: [
                    { label: "Over 180 days", value: rupeesExact(aged), note: `${shareOf(aged, total)} of value`, color: URGENCY.soon },
                    { label: "Beyond a year", value: rupeesExact(frozen), note: `${shareOf(frozen, total)} of value · ${num(frozenSkus)} SKUs` },
                    ...(oldest ? [{ label: "Oldest line", value: `${num(oldest)} days` }] : []),
                  ],
                }}>
                <FigureBody value={inr(aged)} lines={[`${shareOf(aged, total)} of value over 180 days`, `${inr(frozen)} (${shareOf(frozen, total)}) beyond a year · ${num(frozenSkus)} SKUs`, ...(oldest ? [`oldest ${num(oldest)} days`] : [])]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={matrix} what="the stock value by category and age" ariaLabel="Value by age band and by category" height={330}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(cells) => {
          const at = (k: string) => (bands.data ?? []).find((r) => r.aging_bucket === k);
          const b = AGE_BANDS.map((x) => ({ ...x, value: Number(at(x.key)?.stock_value ?? 0), skus: Number(at(x.key)?.sku_count ?? 0) }));
          const total = b.reduce((s, x) => s + x.value, 0);
          const by = new Map<string, Record<string, number>>();
          for (const c of cells) {
            const g = String(c.material_group);
            const row = by.get(g) ?? {};
            row[c.aging_bucket] = (row[c.aging_bucket] ?? 0) + Number(c.stock_value ?? 0);
            by.set(g, row);
          }
          const cats = [...by.entries()].map(([g, values]) => ({ g, values, total: Object.values(values).reduce((s, v) => s + v, 0) }))
            .sort((a, z) => z.total - a.total).slice(0, 10);
          return (
            <>
              <KpiPanel id="bands" interactive title="By age band" place={{ col: 1, span: 4, row: 1 }} label="Stock value in each age band"
                drawer={{
                  table: <DrawerTable title="Every age band" rows={b} rowKey={(x) => x.key} caption="Stock value by age band"
                    columns={[
                      { label: "Age band", value: (x) => x.label, text: true },
                      { label: "Value", value: (x) => rupeesExact(x.value), raw: (x) => x.value, unit: "₹" },
                      { label: "Share", value: (x) => shareOf(x.value, total), raw: (x) => (total ? (x.value / total) * 100 : null), unit: "%" },
                      { label: "SKUs", value: (x) => num(x.skus), raw: (x) => x.skus },
                    ]} />,
                }}>
                <RankBars ariaLabel="Stock value by age band" color={MEASURE} format={inr}
                  rows={b.map((x) => ({ key: x.key, label: x.label, value: x.value, valueLabel: inr(x.value), color: x.color, aside: `${shareOf(x.value, total)} · ${countAbbr(x.skus)} SKUs`, onClick: () => bandDrill.open(x.key, x.label) }))} />
              </KpiPanel>
              <KpiPanel id="categories" interactive title="Each category by age" context="ten worth most" place={{ col: 5, span: 8, row: 1 }}
                label="Each category's stock value split by age band"
                drawer={{
                  table: <DrawerTable title="Categories by age band" rows={cats} rowKey={(c) => c.g} caption="Stock value by category and age band"
                    columns={[
                      { label: "Category", value: (c) => catName(c.g), text: true },
                      ...AGE_BANDS.map((x) => ({ label: x.label, value: (c: (typeof cats)[number]) => inr(c.values[x.key] ?? 0), raw: (c: (typeof cats)[number]) => c.values[x.key] ?? 0, unit: "₹" as const })),
                      { label: "Total", value: (c) => rupeesExact(c.total), raw: (c) => c.total, unit: "₹", strong: true },
                    ]} />,
                }}>
                <StackBars ariaLabel="Each category's stock value by age band" format={inr} onRow={(g) => catDrill.open(g, catName(g))}
                  segments={AGE_BANDS.map((x) => ({ key: x.key, label: x.label, color: x.color }))}
                  rows={cats.map((c) => ({ key: c.g, label: catName(c.g), values: c.values, aside: inr(c.total) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={items} what="the items by age" ariaLabel="The items worth most, by age and value" height={380}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(rows) => {
          const top = rows.slice(0, 50);
          return (
            <KpiPanel id="items" title="Items by age and value" context="dot area = quantity" interactive place={{ col: 1, span: 12, row: 1 }}
              label="The fifty items worth most, placed by age in days and stock value"
              drawer={{
                table: <DrawerTable title="The fifty items worth most" rows={top} rowKey={(r) => String(r["Material Name"])} caption="Items by age and value"
                  columns={[
                    { label: "Item", value: (r) => String(r["Material Name"] ?? "—"), text: true },
                    { label: "Age", value: (r) => `${num(Number(r.Aging ?? 0))} days`, raw: (r) => Number(r.Aging ?? 0) },
                    { label: "Value", value: (r) => rupeesExact(Number(r.closing_stock_value ?? 0)), raw: (r) => Number(r.closing_stock_value ?? 0), unit: "₹" },
                    { label: "Quantity", value: (r) => num(Number(r.closing_stock_quantity ?? 0)), raw: (r) => Number(r.closing_stock_quantity ?? 0), unit: "units" },
                  ]} />,
              }}>
              <Scatter ariaLabel="Items by age and stock value" noun="items" sizeLabel="dot area = quantity"
                series={AGE_BANDS.map((x) => ({ key: x.key, label: x.label, color: x.color }))}
                x={{ kind: "linear", label: "Age (days)", tick: (v) => `${Math.round(v)}`, floor: 0, refs: [{ value: 180, label: "180 days" }] }}
                y={{ kind: "log", label: "Stock value", tick: inr }}
                points={top.map((r, i) => {
                  const age = Math.max(0, Number(r.Aging ?? 0)), v = Math.max(1, Number(r.closing_stock_value ?? 0)), q = Math.max(0, Number(r.closing_stock_quantity ?? 0));
                  return { key: `${r["Material Name"]}-${i}`, x: age, y: v, size: q, series: ageBandOf(age).key, label: String(r["Material Name"] ?? "—"), detail: `${num(age)} days · ${inr(v)} · ${countAbbr(q)} units`, tag: i < 3 };
                })} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <TableCard title="Every stock line by age" note="Each item at each hospital with its age at the count; sort, search and export below." kpiKey="inventory-aging" columns={COLUMNS} type={type.type} />
      {catDrill.drawer}
      {bandDrill.drawer}
    </KpiPage>
  );
}
