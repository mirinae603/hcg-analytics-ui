"use client";
// Stock Value (A1): what the stock on the shelves is worth at the last count, at cost and at MRP,
// where it sits (categories, hospitals, items), how old it is and how much of it nears expiry.
// HCG chose the app's look from this page (31-10-2026); v10 puts it on the KPI page frame:
//   band 1  the total at cost on the hero (MRP, markup, SKUs) · the categories that hold it
//   band 2  the value by age (healthy · watch · stale) · the value near expiry
//   band 3  cost against MRP by category · the hospitals · the items worth most
// then every stock line in the table. The material-type chip narrows every figure and the table.
// Answers: GET /kpi/current-stock-value (by category, by hospital, by item) and its /summary,
// /kpi/aging-distribution by age band and /kpi/near-expiry by expiry bucket, for the hospital and
// type chosen.
import React from "react";
import { TbReportMoney } from "react-icons/tb";
import { RankBars, PartBar, type RankRow } from "@/components/portfolio/ledger/bars";
import { MEASURE, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { AGE_BANDS, STOCK, shareOf } from "./shared";

type GroupRow = { stock_value_cost?: number; stock_value_mrp?: number; stock_qty?: number } & Record<string, unknown>;
type Summary = { stock_value_cost?: { sum?: number }; stock_value_mrp?: { sum?: number }; material?: { distinct?: number }; material_group?: { distinct?: number } };
type AgeRow = { aging_bucket: string; stock_value?: number; stock_qty?: number; sku_count?: number };
type ExpiryRow = { expiry_bucket: string; total_cost?: number };

const MEASURES = "stock_value_cost,stock_value_mrp,stock_qty";
const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "material_group", label: "Category" }, { field: "stock_qty", label: "Qty", kind: "num" as const },
  { field: "stock_value_cost", label: "Value (cost)", kind: "inr" as const }, { field: "stock_value_mrp", label: "Value (MRP)", kind: "inr" as const },
];

const cost = (r: GroupRow) => Number(r.stock_value_cost ?? 0);
const mrp = (r: GroupRow) => Number(r.stock_value_mrp ?? 0);
const markup = (c: number, m: number) => (c ? ((m - c) / c) * 100 : 0);

/** How many of the values, largest first, it takes to reach 80% of their sum. */
function reach80(values: number[]): number {
  const sorted = values.filter((v) => v > 0).sort((a, b) => b - a);
  const total = sorted.reduce((s, v) => s + v, 0);
  let cum = 0;
  for (let i = 0; i < sorted.length; i++) { cum += sorted[i]; if (cum >= 0.8 * total) return i + 1; }
  return sorted.length;
}

export default function StockValueDetail() {
  const type = useMaterialType("stock");
  const p = type.params;
  const plants = usePlantNames();
  const byCat = useKpiAnswer<GroupRow[]>("/kpi/current-stock-value", { group_by: "material_group", measures: MEASURES, top: "500", ...p });
  const summary = useKpiAnswer<Summary>("/kpi/current-stock-value/summary", p);
  const aging = useKpiAnswer<AgeRow[]>("/kpi/aging-distribution", { group_by: "aging_bucket", measures: "stock_value,stock_qty,sku_count", top: "10", ...p });
  const expiry = useKpiAnswer<ExpiryRow[]>("/kpi/near-expiry", { group_by: "expiry_bucket", measures: "total_cost,qty", top: "10", ...p });
  const byPlant = useKpiAnswer<GroupRow[]>("/kpi/current-stock-value", { group_by: "plant", measures: MEASURES, top: "12", ...p });
  const byItem = useKpiAnswer<GroupRow[]>("/kpi/current-stock-value", { group_by: "material_desc", measures: MEASURES, top: "12", ...p });

  const catDrill = useDrillDrawer({ kpi: "current-stock-value", dim: "material_group", measure: "stock_value_cost", noun: "items", dimLabel: "Category", format: inr, type: type.type });
  const plantDrill = useDrillDrawer({ kpi: "current-stock-value", dim: "plant", measure: "stock_value_cost", noun: "items", dimLabel: "Hospital", format: inr, type: type.type });

  const about = (
    <p>The book value of the stock at the last stock count: quantity on hand × cost, and the same stock at MRP. Cost → MRP markup is (MRP − cost) ÷ cost. The age bands and expiry come from the same count.</p>
  );

  const rankRow = (key: string, label: string, r: GroupRow, total: number, onClick?: () => void): RankRow => ({
    key, label, value: cost(r), valueLabel: inr(cost(r)), aside: total ? `${shareOf(cost(r), total, 1)} of stock` : undefined, onClick,
  });

  return (
    <KpiPage kpiKey="current-stock-value" source={STOCK} type={type} about={about}>
      <KpiBand answer={summary} what="the stock value" ariaLabel="Stock value and where it sits" height={250}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(s) => {
          const totalCost = Number(s.stock_value_cost?.sum ?? 0), totalMrp = Number(s.stock_value_mrp?.sum ?? 0);
          const skus = Number(s.material?.distinct ?? 0);
          const cats = [...(byCat.data ?? [])].sort((a, b) => cost(b) - cost(a));
          const catCount = Number(s.material_group?.distinct ?? 0) || cats.length;
          const n80 = reach80(cats.map(cost));
          const top = cats[0];
          return (
            <>
              <KpiPanel id="total" hero icon={TbReportMoney} title="Total stock value" context="cost basis" place={{ col: 1, span: 4, row: 1 }}
                label={`Total stock value ${inr(totalCost)} at cost, ${inr(totalMrp)} at MRP`}
                drawer={{
                  figures: [
                    { label: "Stock value at cost", value: rupeesExact(totalCost) },
                    { label: "Stock value at MRP", value: rupeesExact(totalMrp) },
                    { label: "Cost as a share of MRP", value: shareOf(totalCost, totalMrp) },
                    { label: "Cost → MRP markup", value: `+${markup(totalCost, totalMrp).toFixed(0)}%` },
                    { label: "Distinct SKUs", value: num(skus), note: `across ${catCount} categories` },
                  ],
                  about,
                }}>
                <FigureBody value={inr(totalCost)} lines={[
                  `${inr(totalMrp)} at MRP · cost is ${shareOf(totalCost, totalMrp)} of MRP`,
                  `Cost → MRP markup +${markup(totalCost, totalMrp).toFixed(0)}%`,
                  `${num(skus)} SKUs across ${catCount} categories`,
                ]} />
              </KpiPanel>
              <KpiPanel id="categories" interactive title="By category" place={{ col: 5, span: 8, row: 1 }}
                context={cats.length ? `${n80} of ${cats.length} categories hold 80% of the value` : undefined}
                label={`Stock value by category${top ? `; the largest is ${catName(String(top.material_group))}, ${inr(cost(top))}` : ""}`}
                drawer={{
                  table: <DrawerTable title="Every category" rows={cats} rowKey={(r) => String(r.material_group)} caption="Stock value by category"
                    columns={[
                      { label: "Category", value: (r) => catName(String(r.material_group)), text: true },
                      { label: "Cost", value: (r) => rupeesExact(cost(r)), raw: cost, unit: "₹" },
                      { label: "MRP", value: (r) => rupeesExact(mrp(r)), raw: mrp, unit: "₹" },
                      { label: "Quantity", value: (r) => num(Number(r.stock_qty ?? 0)), raw: (r) => Number(r.stock_qty ?? 0), unit: "units" },
                      { label: "Share", value: (r) => shareOf(cost(r), totalCost, 1), raw: (r) => (totalCost ? (cost(r) / totalCost) * 100 : null), unit: "%" },
                    ]} />,
                  about: <p>A category&apos;s cost value over the total. The fewest categories that reach 80% of the value say how concentrated the stock is.</p>,
                }}>
                <RankBars ariaLabel="Stock value by category" color={MEASURE} format={inr}
                  rows={cats.map((r) => { const g = String(r.material_group); return rankRow(g, catName(g), r, totalCost, () => catDrill.open(g, catName(g))); })} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={aging} what="the stock value by age" ariaLabel="Stock value by age and near expiry" height={210}
        places={[{ col: 1, span: 8, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(rows) => {
          const at = (k: string) => rows.find((r) => r.aging_bucket === k);
          const bands = AGE_BANDS.map((b) => ({ ...b, value: Number(at(b.key)?.stock_value ?? 0), skus: Number(at(b.key)?.sku_count ?? 0) }));
          const total = bands.reduce((s, b) => s + b.value, 0);
          const sum = (keys: string[]) => bands.filter((b) => keys.includes(b.key)).reduce((s, b) => s + b.value, 0);
          const healthy = sum(["0-30", "31-90"]), watch = sum(["91-180", "181-365"]), stale = sum(["365+"]);
          const ex = expiry.data ?? [];
          const near = ex.reduce((s, e) => s + Number(e.total_cost ?? 0), 0);
          const expired = ex.filter((e) => String(e.expiry_bucket).toLowerCase().includes("expired")).reduce((s, e) => s + Number(e.total_cost ?? 0), 0);
          return (
            <>
              <KpiPanel id="age" title="Value by age" place={{ col: 1, span: 8, row: 1 }}
                label={`Stock value by age: healthy (90 days or less) ${inr(healthy)}, ${shareOf(healthy, total)}; watch (91 to 365 days) ${inr(watch)}, ${shareOf(watch, total)}; stale (over 365 days) ${inr(stale)}, ${shareOf(stale, total)}`}
                drawer={{
                  figures: [
                    { label: "Healthy · ≤90 days", value: rupeesExact(healthy), note: `${shareOf(healthy, total)} of value · fresh stock`, color: URGENCY.fine },
                    { label: "Watch · 91–365 days", value: rupeesExact(watch), note: `${shareOf(watch, total)} of value · ageing` },
                    { label: "Stale · 365+ days", value: rupeesExact(stale), note: `${shareOf(stale, total)} of value · slow or dead`, color: URGENCY.now },
                  ],
                  table: <DrawerTable title="Every age band" rows={bands} rowKey={(b) => b.key} caption="Stock value by age band"
                    columns={[
                      { label: "Age band", value: (b) => b.label, text: true },
                      { label: "Value", value: (b) => rupeesExact(b.value), raw: (b) => b.value, unit: "₹" },
                      { label: "Share", value: (b) => shareOf(b.value, total), raw: (b) => (total ? (b.value / total) * 100 : null), unit: "%" },
                      { label: "SKUs", value: (b) => num(b.skus), raw: (b) => b.skus },
                    ]} />,
                  about: <p>Days since each stock line was received, at the count. Healthy is 90 days or less, watch 91 to 365, stale more than a year.</p>,
                }}>
                <div className="flex h-full flex-col justify-center gap-2">
                  <PartBar ariaLabel="Stock value by age band" whole="the stock value at the count"
                    parts={bands.map((b) => ({ key: b.key, label: b.label, share: total ? (b.value / total) * 100 : null, valueLabel: `${inr(b.value)} · ${countAbbr(b.skus)} SKUs`, color: b.color }))} />
                </div>
              </KpiPanel>
              <KpiPanel id="expiry" title="Near-expiry value" place={{ col: 9, span: 4, row: 1 }}
                label={`Near-expiry value ${inr(near)}${expired ? `, including ${inr(expired)} already expired` : ""}`}
                drawer={{
                  figures: [
                    { label: "Near-expiry value", value: rupeesExact(near), note: "at cost" },
                    { label: "Already expired", value: rupeesExact(expired), color: URGENCY.now },
                  ],
                  link: { href: "/kpi/near-expiry", name: "Near Expiry" },
                }}>
                <FigureBody value={expiry.status === "ready" ? inr(near) : "—"}
                  lines={[expired ? `incl ${inr(expired)} already expired` : "within 180 days of expiry"]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={byCat} what="the stock value by category" ariaLabel="Cost against MRP, hospitals and items" height={330}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(cats) => {
          const top6 = [...cats].sort((a, b) => cost(b) - cost(a)).slice(0, 6);
          const plantRows = byPlant.data ?? [];
          const itemRows = byItem.data ?? [];
          const plantTotal = plantRows.reduce((s, r) => s + cost(r), 0);
          const name = (code: string) => plants[code] ?? code;
          return (
            <>
              <KpiPanel id="mrp" title="Cost against MRP" interactive place={{ col: 1, span: 4, row: 1 }}
                label="Cost value against MRP for the six largest categories"
                drawer={{
                  table: <DrawerTable title="The six largest categories" rows={top6} rowKey={(r) => String(r.material_group)} caption="Cost against MRP by category"
                    columns={[
                      { label: "Category", value: (r) => catName(String(r.material_group)), text: true },
                      { label: "Cost", value: (r) => rupeesExact(cost(r)), raw: cost, unit: "₹" },
                      { label: "MRP", value: (r) => rupeesExact(mrp(r)), raw: mrp, unit: "₹" },
                      { label: "Markup", value: (r) => `+${markup(cost(r), mrp(r)).toFixed(0)}%`, raw: (r) => markup(cost(r), mrp(r)), unit: "%" },
                    ]} />,
                  about: <p>Markup headroom: how far MRP sits above cost for each of the six categories that hold the most value.</p>,
                }}>
                <RankBars ariaLabel="Cost value of the six largest categories, with markup to MRP" color={MEASURE} format={inr}
                  rows={top6.map((r) => { const g = String(r.material_group); return { key: g, label: catName(g), value: cost(r), valueLabel: inr(cost(r)), aside: `+${markup(cost(r), mrp(r)).toFixed(0)}% to ${inr(mrp(r))} MRP`, onClick: () => catDrill.open(g, catName(g)) }; })} />
              </KpiPanel>
              <KpiPanel id="hospitals" title="By hospital" interactive place={{ col: 5, span: 4, row: 1 }}
                label="Stock value by hospital"
                drawer={{
                  table: <DrawerTable title="The hospitals" rows={plantRows} rowKey={(r) => String(r.plant)} caption="Stock value by hospital"
                    columns={[
                      { label: "Hospital", value: (r) => name(String(r.plant)), text: true },
                      { label: "Cost", value: (r) => rupeesExact(cost(r)), raw: cost, unit: "₹" },
                      { label: "MRP", value: (r) => rupeesExact(mrp(r)), raw: mrp, unit: "₹" },
                      { label: "Quantity", value: (r) => num(Number(r.stock_qty ?? 0)), raw: (r) => Number(r.stock_qty ?? 0), unit: "units" },
                    ]} />,
                }}>
                <RankBars ariaLabel="Stock value by hospital" color={MEASURE} format={inr}
                  rows={plantRows.map((r) => { const c = String(r.plant); return rankRow(c, name(c), r, plantTotal, () => plantDrill.open(c, name(c))); })} />
              </KpiPanel>
              <KpiPanel id="items" title="Items worth most" place={{ col: 9, span: 4, row: 1 }}
                label="The twelve items with the most stock value"
                drawer={{
                  table: <DrawerTable title="The twelve items worth most" rows={itemRows} rowKey={(r) => String(r.material_desc)} caption="Items with the most stock value"
                    columns={[
                      { label: "Item", value: (r) => String(r.material_desc), text: true },
                      { label: "Cost", value: (r) => rupeesExact(cost(r)), raw: cost, unit: "₹" },
                      { label: "MRP", value: (r) => rupeesExact(mrp(r)), raw: mrp, unit: "₹" },
                      { label: "Quantity", value: (r) => num(Number(r.stock_qty ?? 0)), raw: (r) => Number(r.stock_qty ?? 0), unit: "units" },
                      { label: "Markup", value: (r) => `+${markup(cost(r), mrp(r)).toFixed(0)}%`, raw: (r) => markup(cost(r), mrp(r)), unit: "%" },
                    ]} />,
                }}>
                <RankBars ariaLabel="Items with the most stock value" color={MEASURE} format={inr}
                  rows={itemRows.map((r) => ({ key: String(r.material_desc), label: String(r.material_desc), value: cost(r), valueLabel: inr(cost(r)), aside: `${countAbbr(Number(r.stock_qty ?? 0))} units` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every stock line" note="Each item at each hospital at the count; sort, search and export below." kpiKey="current-stock-value" columns={COLUMNS} type={type.type} />
      {catDrill.drawer}
      {plantDrill.drawer}
    </KpiPage>
  );
}
