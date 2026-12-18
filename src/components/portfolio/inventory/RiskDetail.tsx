"use client";
// Risk: each item's risk tier (High, Medium, Low) from its expiry, its age and whether it moved
// (internal issue or patient billing), the value in each, and where the high risk sits.
//   band 1  the high-risk value on the hero (its items, its share) · the three tiers · what drives
//           the high tier (expiring, aged, not consumed)
//   band 2  the value by age and time to expiry · the categories holding the most high risk
// then the risk register. Answer: GET /kpi/inventory-risk/insights for the hospital and type.
import React from "react";
import { TbAlertTriangle } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { StackBars } from "@/components/portfolio/ledger/charts";
import { LOSS, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { STOCK, shareOf } from "./shared";

type Insights = {
  totals?: { total_value?: number; total_skus?: number };
  tiers?: { level: string; count: number; value: number }[];
  factors?: { label: string; count: number }[];
  categories?: { name: string; value: number; skus: number }[];
  arows?: string[];
  ecols?: string[];
  matrix?: number[][];
};

const LEVELS = [
  { key: "High", color: URGENCY.soon },
  { key: "Medium", color: URGENCY.watch },
  { key: "Low", color: URGENCY.fine },
] as const;

/** The time-to-expiry columns, soonest first. */
const EXPIRY_COLOR: Record<string, string> = { "Expired": URGENCY.now, "≤90d": URGENCY.soon, "91–365d": URGENCY.watch, "365d+": URGENCY.fine, "No date": URGENCY.unknown };

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "risk_level", label: "Risk" }, { field: "aging_days", label: "Aging", kind: "num" as const },
  { field: "days_to_expiry", label: "Days to expiry", kind: "num" as const }, { field: "closing_stock_value", label: "Value", kind: "inr" as const },
];

export default function RiskDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/inventory-risk/insights", type.params);
  const tierDrill = useDrillDrawer({ kpi: "inventory-risk", dim: "risk_level", measure: "closing_stock_value", noun: "items", dimLabel: "Risk tier", format: inr, type: type.type });
  const catDrill = useDrillDrawer({ kpi: "inventory-risk", dim: "material_group", measure: "closing_stock_value", noun: "items", dimLabel: "Category", format: inr, type: type.type });
  const ageDrill = useDrillDrawer({ kpi: "inventory-risk", dim: "aging_bucket", measure: "closing_stock_value", noun: "items", dimLabel: "Age band", format: inr, type: type.type });

  const about = (
    <p>Each item at the count is High, Medium or Low risk from how soon it expires, how old it is and whether it moved: consumption includes both internal goods issue and patient billing (IP and OP).</p>
  );

  return (
    <KpiPage kpiKey="inventory-risk" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the risk tiers" ariaLabel="High-risk value, the tiers and their drivers" height={230}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const tiers = LEVELS.map((l) => ({ ...l, row: (d.tiers ?? []).find((t) => t.level === l.key) ?? { level: l.key, count: 0, value: 0 } }));
          const high = tiers[0].row;
          const total = tiers.reduce((s, t) => s + t.row.value, 0);
          const factors = d.factors ?? [];
          return (
            <>
              <KpiPanel id="high" hero icon={TbAlertTriangle} title="High-risk value" place={{ col: 1, span: 4, row: 1 }}
                label={`High-risk value ${inr(high.value)}, ${num(high.count)} items, ${shareOf(high.value, total)} of value`}
                drawer={{ figures: [
                  { label: "High-risk value", value: rupeesExact(high.value), note: `${num(high.count)} items`, color: URGENCY.soon },
                  { label: "Value classified", value: rupeesExact(Number(d.totals?.total_value ?? 0)), note: `${num(Number(d.totals?.total_skus ?? 0))} items` },
                ], about }}>
                <FigureBody value={inr(high.value)} lines={[`${num(high.count)} items · ${shareOf(high.value, total)} of the value classified`, `of ${inr(Number(d.totals?.total_value ?? 0))} across ${num(Number(d.totals?.total_skus ?? 0))} items`]} />
              </KpiPanel>
              <KpiPanel id="tiers" interactive title="The three tiers" place={{ col: 5, span: 4, row: 1 }}
                label="Stock value in each risk tier"
                drawer={{ table: <DrawerTable title="Every tier" rows={tiers} rowKey={(t) => t.key} caption="Stock value by risk tier"
                  columns={[
                    { label: "Tier", value: (t) => t.key, text: true },
                    { label: "Value", value: (t) => rupeesExact(t.row.value), raw: (t) => t.row.value, unit: "₹" },
                    { label: "Items", value: (t) => num(t.row.count), raw: (t) => t.row.count },
                    { label: "Share", value: (t) => shareOf(t.row.value, total, 1), raw: (t) => (total ? (t.row.value / total) * 100 : null), unit: "%" },
                  ]} /> }}>
                <RankBars ariaLabel="Stock value by risk tier" color={LOSS} format={inr}
                  rows={tiers.map((t) => ({ key: t.key, label: t.key, value: t.row.value, valueLabel: inr(t.row.value), color: t.color, aside: `${countAbbr(t.row.count)} items`, onClick: () => tierDrill.open(t.key, `${t.key} risk`) }))} />
              </KpiPanel>
              <KpiPanel id="drivers" title="Why items are high risk" context="items in the high tier" place={{ col: 9, span: 4, row: 1 }}
                label="What puts items in the high-risk tier"
                drawer={{ table: <DrawerTable title="Every driver" rows={factors} rowKey={(f) => f.label} caption="High-risk drivers"
                  columns={[{ label: "Driver", value: (f) => f.label, text: true }, { label: "Items", value: (f) => num(f.count), raw: (f) => f.count }]} />,
                  about: <p>An item can carry more than one driver, so the counts overlap.</p> }}>
                <RankBars ariaLabel="High-risk items by driver" color={LOSS} format={countAbbr}
                  rows={factors.map((f) => ({ key: f.label, label: f.label, value: f.count, valueLabel: `${num(f.count)} items` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the risk matrix" ariaLabel="Value by age and expiry, and by category" height={340}
        places={[{ col: 1, span: 8, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const arows = d.arows ?? [], ecols = d.ecols ?? [], matrix = d.matrix ?? [];
          const rows = arows.map((a, r) => ({ key: a, values: Object.fromEntries(ecols.map((e, c) => [e, matrix[r]?.[c] ?? 0])) as Record<string, number> }));
          const cats = d.categories ?? [];
          return (
            <>
              <KpiPanel id="matrix" interactive title="By age and time to expiry" context="stock value" place={{ col: 1, span: 8, row: 1 }}
                label="Stock value by age band, split by time to expiry"
                drawer={{ table: <DrawerTable title="Age × time to expiry" rows={rows} rowKey={(r) => r.key} caption="Stock value by age and time to expiry"
                  columns={[
                    { label: "Age (days)", value: (r) => r.key, text: true },
                    ...ecols.map((e) => ({ label: e, value: (r: (typeof rows)[number]) => inr(r.values[e]), raw: (r: (typeof rows)[number]) => r.values[e], unit: "₹" as const })),
                  ]} /> }}>
                <StackBars ariaLabel="Stock value by age band and time to expiry" format={inr}
                  onRow={(a) => ageDrill.open(a.replace("–", "-"), `${a} days`)}
                  segments={ecols.map((e) => ({ key: e, label: e, color: EXPIRY_COLOR[e] ?? URGENCY.unknown }))}
                  rows={rows.map((r) => ({ key: r.key, label: `${r.key} days`, values: r.values, aside: inr(Object.values(r.values).reduce((s, v) => s + v, 0)) }))} />
              </KpiPanel>
              <KpiPanel id="categories" interactive title="High risk by category" place={{ col: 9, span: 4, row: 1 }}
                label="The categories holding the most high-risk value"
                drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.name} caption="High-risk value by category"
                  columns={[
                    { label: "Category", value: (c) => catName(c.name), text: true },
                    { label: "Value", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                    { label: "SKUs", value: (c) => num(c.skus), raw: (c) => c.skus },
                  ]} /> }}>
                <RankBars ariaLabel="High-risk value by category" color={LOSS} format={inr}
                  rows={cats.slice(0, 8).map((c) => ({ key: c.name, label: catName(c.name), value: c.value, valueLabel: inr(c.value), aside: `${num(c.skus)} SKUs`, onClick: () => catDrill.open(c.name, catName(c.name)) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Risk register" note="Each item at each hospital with its tier; sort, search and export below." kpiKey="inventory-risk" columns={COLUMNS} type={type.type} />
      {tierDrill.drawer}
      {catDrill.drawer}
      {ageDrill.drawer}
    </KpiPage>
  );
}
