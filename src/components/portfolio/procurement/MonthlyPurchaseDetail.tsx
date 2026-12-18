"use client";
// Monthly Purchase: what is bought each month, by material group and by item.
//   band 1  the total purchased on the hero (average month, the largest group) · each month's
//           purchases in the five largest groups and the rest
//   band 2  each group's share of the purchases · the items bought for the most
// then every material × month. Answer: GET /kpi/monthly-purchase-value/insights for the hospital
// and material type chosen; the drawers carry the group × month figures and, where the receipts
// allow, each group's margin by month.
import React from "react";
import { TbReceipt } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { seriesCol } from "@/components/portfolio/ledger/kit";
import { MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, inr, num } from "@/lib/kpiFormat";
import { PO, pct1 } from "./shared";

type MatrixRow = { name: string; values: (number | null)[]; total: number | null };
type Matrix = { labels: string[]; months: string[]; rows: MatrixRow[]; col_totals?: number[] };
type Insights = {
  totals?: { total?: number; avg?: number; top_group?: string; skus?: number };
  timeline?: { labels: string[]; total: number[] };
  matrix?: Matrix;
  margin_matrix?: Matrix | null;
  groups?: { name: string; value: number }[];
  top_skus?: { material: string; desc: string; group: string; value: number }[];
};

/** Groups drawn on their own in the month chart; the rest are summed. */
const SHOWN_GROUPS = 5;

const COLUMNS = [
  { field: "month", label: "Month" }, { field: "plant", label: "Hospital" }, { field: "material", label: "Material" },
  { field: "material_desc", label: "Description" }, { field: "material_group", label: "Category" },
  { field: "monthly_purchase_value", label: "Spend", kind: "inr" as const }, { field: "purchase_qty", label: "Qty", kind: "num" as const },
];

/** A group × month matrix as an exact table. */
function MatrixTable({ m, title, caption, cell, raw, unit }: { m: Matrix; title: string; caption: string; cell: (v: number | null) => string; raw: (v: number | null) => number | null; unit: "₹" | "%" }) {
  return (
    <DrawerTable title={title} rows={m.rows} rowKey={(r) => r.name} caption={caption}
      columns={[
        { label: "Group", value: (r) => catName(r.name), text: true },
        ...m.labels.map((l, i) => ({ label: l, value: (r: MatrixRow) => cell(r.values[i]), raw: (r: MatrixRow) => raw(r.values[i]), unit })),
        { label: "Total", value: (r) => cell(r.total), raw: (r) => raw(r.total), unit, strong: true },
      ]} />
  );
}

export default function MonthlyPurchaseDetail() {
  const type = useMaterialType("procurement");
  const answer = useKpiAnswer<Insights>("/kpi/monthly-purchase-value/insights", type.params);

  const about = <p>Purchase-order value each month by material group and by item, for the months of purchase orders held. A group&apos;s margin is (MRP − cost) ÷ MRP on its goods receipts.</p>;

  return (
    <KpiPage kpiKey="monthly-purchase-value" source={PO} type={type} about={about}>
      <KpiBand answer={answer} what="the monthly purchases" ariaLabel="Total purchased and each month by group" height={300}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const total = Number(t.total ?? 0);
          const topGroup = (d.groups ?? [])[0];
          const m = d.matrix;
          const shown = (m?.rows ?? []).slice(0, SHOWN_GROUPS);
          const rest = (m?.rows ?? []).slice(SHOWN_GROUPS);
          const series = [
            ...shown.map((r, i) => ({ key: r.name, label: catName(r.name), color: seriesCol(i) })),
            ...(rest.length ? [{ key: "__rest", label: `Other groups (${rest.length})`, color: PLAIN }] : []),
          ];
          const months = (m?.labels ?? []).map((label, i) => ({
            key: m?.months[i] ?? label, label,
            values: {
              ...Object.fromEntries(shown.map((r) => [r.name, r.values[i] ?? 0])),
              ...(rest.length ? { __rest: rest.reduce((s, r) => s + Number(r.values[i] ?? 0), 0) } : {}),
            },
          }));
          return (
            <>
              <KpiPanel id="total" hero icon={TbReceipt} title="Total purchased" place={{ col: 1, span: 4, row: 1 }}
                label={`Total purchased ${inr(total)}, ${inr(Number(t.avg ?? 0))} a month on average`}
                drawer={{ figures: [
                  { label: "Total purchased", value: rupeesExact(total) },
                  { label: "Average month", value: rupeesExact(Number(t.avg ?? 0)) },
                  { label: `Largest group · ${catName(String(t.top_group ?? "—"))}`, value: rupeesExact(Number(topGroup?.value ?? 0)), note: `${pct1(total ? (Number(topGroup?.value ?? 0) / total) * 100 : 0)} of the purchases` },
                  { label: "Materials bought", value: num(Number(t.skus ?? 0)) },
                ], about }}>
                <FigureBody value={inr(total)} lines={[
                  `${inr(Number(t.avg ?? 0))} a month on average`,
                  `Largest group ${catName(String(t.top_group ?? "—"))} · ${inr(Number(topGroup?.value ?? 0))}`,
                  `${num(Number(t.skus ?? 0))} materials`,
                ]} />
              </KpiPanel>
              <KpiPanel id="trend" title="Each month by group" context="five largest + the rest" place={{ col: 5, span: 8, row: 1 }}
                label="Purchases each month, by material group"
                drawer={{ size: "wide", table: m ? <MatrixTable m={m} title="Every group, every month" caption="Purchases by group and month" cell={(v) => inr(v ?? 0)} raw={(v) => v ?? 0} unit="₹" /> : null }}>
                <MonthCombo ariaLabel="Purchases each month by material group" format={inr} series={series} months={months} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the groups and items" ariaLabel="Groups' share and the items bought for most" height={330}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
        {(d) => {
          const groups = d.groups ?? [], skus = d.top_skus ?? [];
          const total = Number(d.totals?.total ?? 0);
          const mm = d.margin_matrix;
          return (
            <>
              <KpiPanel id="groups" title="By group" context="share of purchases" place={{ col: 1, span: 5, row: 1 }}
                label="Purchases by material group"
                drawer={{
                  size: "wide",
                  table: (
                    <>
                      <DrawerTable title="The largest groups" rows={groups} rowKey={(g) => g.name} caption="Purchases by group"
                        columns={[
                          { label: "Group", value: (g) => catName(g.name), text: true },
                          { label: "Purchases", value: (g) => rupeesExact(g.value), raw: (g) => g.value, unit: "₹" },
                          { label: "Share", value: (g) => pct1(total ? (g.value / total) * 100 : 0), raw: (g) => (total ? (g.value / total) * 100 : null), unit: "%" },
                        ]} />
                      {mm && <MatrixTable m={mm} title="Margin by group and month" caption="Margin by group and month" cell={(v) => (v == null ? "—" : `${v.toFixed(1)}%`)} raw={(v) => v} unit="%" />}
                    </>
                  ),
                }}>
                <RankBars ariaLabel="Purchases by material group" color={MEASURE} format={inr}
                  rows={groups.map((g) => ({ key: g.name, label: catName(g.name), value: g.value, valueLabel: inr(g.value), aside: pct1(total ? (g.value / total) * 100 : 0) }))} />
              </KpiPanel>
              <KpiPanel id="skus" title="Items bought for most" context="single materials" place={{ col: 6, span: 7, row: 1 }}
                label="The materials bought for the most"
                drawer={{ table: <DrawerTable title="The items bought for most" rows={skus} rowKey={(s) => s.material} caption="Top items by purchase value"
                  columns={[
                    { label: "Item", value: (s) => s.desc, text: true },
                    { label: "Material", value: (s) => s.material, text: true },
                    { label: "Group", value: (s) => catName(s.group), text: true },
                    { label: "Purchases", value: (s) => rupeesExact(s.value), raw: (s) => s.value, unit: "₹" },
                  ]} /> }}>
                <RankBars ariaLabel="Purchase value of the top items" color={MEASURE} format={inr}
                  rows={skus.map((s) => ({ key: s.material, label: s.desc, sub: catName(s.group), value: s.value, valueLabel: inr(s.value) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every material and month" note="Sort, search and export below." kpiKey="monthly-purchase-value" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
