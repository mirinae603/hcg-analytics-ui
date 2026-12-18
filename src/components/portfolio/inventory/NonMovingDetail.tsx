"use client";
// Non-Moving: the stock that never moved (no goods issue and no patient billing, IP or OP) up to
// the stock count: the capital it blocks, why, how old it is and where it sits.
//   band 1  the blocked value on the hero (SKUs, its share of the stock lines, the two reasons) ·
//           the blocked value by age
//   band 2  the blocked value by category
// then every non-moving line. Answer: GET /kpi/non-moving-inventory/insights for the hospital
// and material type chosen ("moving" counts internal issue and patient billing together).
import React from "react";
import { TbLock } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { LOSS } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, inr, num } from "@/lib/kpiFormat";
import { STOCK, shareOf } from "./shared";

type Insights = {
  totals?: { blocked_value?: number; blocked_skus?: number; total_stock_lines?: number; qty?: number };
  reasons?: { reason: string; value: number }[];
  categories?: { name: string; value: number; skus: number; qty: number }[];
  aging?: { label: string; value: number; count: number }[];
};

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "material_group", label: "Category" }, { field: "closing_stock_quantity", label: "Qty", kind: "num" as const },
  { field: "closing_stock_value", label: "Value", kind: "inr" as const }, { field: "aging_days", label: "Aging", kind: "num" as const },
  { field: "reason", label: "Reason" },
];

export default function NonMovingDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/non-moving-inventory/insights", type.params);
  const catDrill = useDrillDrawer({ kpi: "non-moving-inventory", dim: "material_group", measure: "closing_stock_value", noun: "items", dimLabel: "Category", format: inr, type: type.type });
  const reasonDrill = useDrillDrawer({ kpi: "non-moving-inventory", dim: "reason", measure: "closing_stock_value", noun: "items", dimLabel: "Why it is blocked", format: inr, type: type.type });

  const about = (
    <p>Stock held at the count that had no movement up to it: &quot;moving&quot; includes both internal goods issue and patient billing (IP and OP). The share is the non-moving SKUs over every stock line.</p>
  );

  return (
    <KpiPage kpiKey="non-moving-inventory" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the non-moving stock" ariaLabel="Blocked capital and its age" height={250}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const value = Number(t.blocked_value ?? 0), skus = Number(t.blocked_skus ?? 0), lines = Number(t.total_stock_lines ?? 0);
          const reasons = d.reasons ?? [];
          const aging = d.aging ?? [];
          const fresh = aging.find((a) => a.label === "≤90d");
          return (
            <>
              <KpiPanel id="blocked" hero icon={TbLock} title="Blocked capital" interactive place={{ col: 1, span: 5, row: 1 }}
                label={`Blocked capital ${inr(value)}, ${num(skus)} SKUs`}
                drawer={{
                  figures: [
                    { label: "Blocked value", value: rupeesExact(value), note: "dormant stock at cost" },
                    { label: "Non-moving SKUs", value: num(skus), note: lines ? `${shareOf(skus, lines)} of ${num(lines)} stock lines` : undefined },
                    ...reasons.map((r) => ({ label: r.reason, value: rupeesExact(r.value) })),
                  ],
                  about,
                }}>
                <FigureBody value={inr(value)} lines={[`dormant value · ${num(skus)} SKUs${lines ? ` · ${shareOf(skus, lines)} of ${num(lines)} stock lines` : ""}`]}>
                  <ul className="space-y-1">
                    {reasons.map((r) => (
                      <li key={r.reason}>
                        <button type="button" onClick={() => reasonDrill.open(r.reason, r.reason)}
                          className="flex w-full items-center justify-between gap-2 rounded-control px-2 py-1 text-left text-body-sm text-sub transition-colors duration-[120ms] ease-hcg hover:bg-surface-tint hover:text-ink">
                          <span>{r.reason}</span><span className="font-semibold text-ink tnum">{inr(r.value)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </FigureBody>
              </KpiPanel>
              <KpiPanel id="age" title="Blocked value by age" context={fresh ? `${inr(fresh.value)} is 90 days or less: received but never consumed` : undefined}
                place={{ col: 6, span: 7, row: 1 }} label="Blocked value by age band"
                drawer={{
                  table: <DrawerTable title="Every age band" rows={aging} rowKey={(a) => a.label} caption="Blocked value by age"
                    columns={[
                      { label: "Age", value: (a) => a.label, text: true },
                      { label: "Value", value: (a) => rupeesExact(a.value), raw: (a) => a.value, unit: "₹" },
                      { label: "Lines", value: (a) => num(a.count), raw: (a) => a.count },
                    ]} />,
                }}>
                <RankBars ariaLabel="Blocked value by age" color={LOSS} format={inr}
                  rows={aging.map((a) => ({ key: a.label, label: a.label, value: a.value, valueLabel: inr(a.value), aside: `${num(a.count)} lines` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the blocked value by category" ariaLabel="Blocked capital by category" height={320}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(d) => {
          const cats = d.categories ?? [];
          return (
            <KpiPanel id="categories" interactive title="By category" context="where the dormant value sits" place={{ col: 1, span: 12, row: 1 }}
              label="Blocked capital by category"
              drawer={{
                table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.name} caption="Blocked capital by category"
                  columns={[
                    { label: "Category", value: (c) => catName(c.name), text: true },
                    { label: "Value", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                    { label: "SKUs", value: (c) => num(c.skus), raw: (c) => c.skus },
                    { label: "Quantity", value: (c) => num(c.qty), raw: (c) => c.qty, unit: "units" },
                  ]} />,
              }}>
              <RankBars ariaLabel="Blocked capital by category" color={LOSS} format={inr}
                rows={cats.slice(0, 10).map((c) => ({ key: c.name, label: catName(c.name), value: c.value, valueLabel: inr(c.value), aside: `${num(c.skus)} SKUs`, onClick: () => catDrill.open(c.name, catName(c.name)) }))} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <TableCard title="Every non-moving line" note="Each non-moving item at each hospital; sort, search and export below." kpiKey="non-moving-inventory" columns={COLUMNS} type={type.type} />
      {catDrill.drawer}
      {reasonDrill.drawer}
    </KpiPage>
  );
}
