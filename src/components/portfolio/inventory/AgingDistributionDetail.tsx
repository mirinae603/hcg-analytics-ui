"use client";
// Aging Distribution: the stock value in three tiers of age, fresh (90 days or less), aging (91–180) and
// at risk (over 180), and the categories that hold the stagnant value.
//   band 1  the balance of the three tiers on the hero · the at-risk value · the category most at
//           risk · how few categories hold 80% of the at-risk value
//   band 2  each category split into the three tiers · the categories holding the most at-risk value
// then every hospital × category × age band. Answers: GET /kpi/aging-distribution by age band and
// by category × age band, for the hospital and type chosen.
import React from "react";
import { TbStack2 } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { StackBars } from "@/components/portfolio/ledger/charts";
import { LOSS, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, inr, num } from "@/lib/kpiFormat";
import { STOCK, shareOf } from "./shared";

type Cell = { aging_bucket: string; material_group?: string; stock_value?: number; sku_count?: number };
type Tier = "fresh" | "aging" | "risk";

const TIERS = [
  { key: "fresh", label: "Fresh · ≤90 days", color: URGENCY.fine },
  { key: "aging", label: "Aging · 91–180 days", color: URGENCY.watch },
  { key: "risk", label: "At risk · 180+ days", color: URGENCY.soon },
] as const;
const TIER_OF: Record<string, Tier> = { "0-30": "fresh", "31-90": "fresh", "91-180": "aging", "181-365": "risk", "365+": "risk" };

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material_group", label: "Category" }, { field: "aging_bucket", label: "Bucket" },
  { field: "stock_value", label: "Value", kind: "inr" as const }, { field: "stock_qty", label: "Qty", kind: "num" as const },
  { field: "sku_count", label: "SKUs", kind: "num" as const },
];

type Cat = { g: string; fresh: number; aging: number; risk: number; total: number; skus: number };

/** Each category's value in the three tiers. */
function rollup(cells: Cell[]): Cat[] {
  const by = new Map<string, Cat>();
  for (const c of cells) {
    const g = String(c.material_group);
    const r = by.get(g) ?? { g, fresh: 0, aging: 0, risk: 0, total: 0, skus: 0 };
    const v = Number(c.stock_value ?? 0), tier = TIER_OF[c.aging_bucket];
    r.total += v; r.skus += Number(c.sku_count ?? 0);
    if (tier) r[tier] += v;
    by.set(g, r);
  }
  return [...by.values()].sort((a, z) => z.total - a.total);
}

export default function AgingDistributionDetail() {
  const type = useMaterialType("stock");
  const p = type.params;
  const buckets = useKpiAnswer<Cell[]>("/kpi/aging-distribution", { group_by: "aging_bucket", measures: "stock_value,stock_qty,sku_count", ...p });
  const matrix = useKpiAnswer<Cell[]>("/kpi/aging-distribution", { group_by: "material_group,aging_bucket", measures: "stock_value,sku_count", ...p });
  const catDrill = useDrillDrawer({ kpi: "aging-distribution", dim: "material_group", measure: "stock_value", noun: "items", dimLabel: "Category · total held", format: inr, type: type.type });

  const about = (
    <p>Each stock line&apos;s age at the count, in three tiers: fresh (90 days or less), aging (91 to 180) and at risk (more than 180). A category&apos;s risk is its at-risk value over its own value; the category most at risk ignores those under 0.5% of the stock.</p>
  );

  return (
    <KpiPage kpiKey="aging-distribution" source={STOCK} type={type} about={about}>
      <KpiBand answer={buckets} what="the stock value by age" ariaLabel="Balance, at-risk value, worst category and concentration" height={210}
        places={[1, 4, 7, 10].map((col) => ({ col, span: 3, row: 1 }))}>
        {(rows) => {
          const t = { fresh: 0, aging: 0, risk: 0, total: 0, riskSkus: 0 };
          for (const b of rows) {
            const tier = TIER_OF[b.aging_bucket], v = Number(b.stock_value ?? 0);
            t.total += v;
            if (tier) t[tier] += v;
            if (tier === "risk") t.riskSkus += Number(b.sku_count ?? 0);
          }
          const cats = rollup(matrix.data ?? []);
          const worst = cats.filter((c) => c.total > t.total * 0.005).sort((a, z) => z.risk / z.total - a.risk / a.total)[0];
          const leaders = cats.filter((c) => c.risk > 0).sort((a, z) => z.risk - a.risk);
          const totalRisk = leaders.reduce((s, c) => s + c.risk, 0);
          let cum = 0, n80 = leaders.length;
          for (let i = 0; i < leaders.length; i++) { cum += leaders[i].risk; if (cum >= 0.8 * totalRisk) { n80 = i + 1; break; } }
          return (
            <>
              <KpiPanel id="balance" hero icon={TbStack2} title="Age balance" place={{ col: 1, span: 3, row: 1 }}
                label={`Fresh ${shareOf(t.fresh, t.total)}, aging ${shareOf(t.aging, t.total)}, at risk ${shareOf(t.risk, t.total)} of ${inr(t.total)}`}
                drawer={{ figures: TIERS.map((x) => ({ label: x.label, value: rupeesExact(t[x.key]), note: `${shareOf(t[x.key], t.total)} of value`, color: x.color })), about }}>
                <FigureBody value={shareOf(t.fresh, t.total)} lines={[`fresh of ${inr(t.total)}`, `aging ${shareOf(t.aging, t.total)} · at risk ${shareOf(t.risk, t.total)}`]} />
              </KpiPanel>
              <KpiPanel id="risk" title="At-risk value" context="over 180 days" place={{ col: 4, span: 3, row: 1 }}
                label={`At-risk value ${inr(t.risk)}, ${num(t.riskSkus)} SKUs, ${shareOf(t.risk, t.total)} of value`}
                drawer={{ figures: [{ label: "At-risk value", value: rupeesExact(t.risk), note: `${shareOf(t.risk, t.total)} of value · ${num(t.riskSkus)} SKUs`, color: URGENCY.soon }] }}>
                <FigureBody value={inr(t.risk)} lines={[`${num(t.riskSkus)} SKUs · ${shareOf(t.risk, t.total)} of value`]} />
              </KpiPanel>
              <KpiPanel id="worst" title="Most at-risk category" place={{ col: 7, span: 3, row: 1 }}
                label={worst ? `${catName(worst.g)}: ${shareOf(worst.risk, worst.total)} of its value is at risk` : "No category at risk"}
                drawer={{ figures: worst ? [{ label: catName(worst.g), value: shareOf(worst.risk, worst.total), note: `${inr(worst.risk)} at risk of ${inr(worst.total)}` }] : [] }}>
                <FigureBody value={worst ? shareOf(worst.risk, worst.total) : "—"} lines={worst ? [catName(worst.g), `${inr(worst.risk)} of ${inr(worst.total)} at risk`] : []} />
              </KpiPanel>
              <KpiPanel id="concentration" title="Risk concentration" place={{ col: 10, span: 3, row: 1 }}
                label={`${n80} categories hold 80% of the at-risk value`}
                drawer={{ figures: [{ label: "Categories holding 80% of the risk", value: num(n80), note: `of ${num(leaders.length)} with any` }, ...(leaders[0] ? [{ label: `Largest: ${catName(leaders[0].g)}`, value: shareOf(leaders[0].risk, totalRisk), note: "of the at-risk value" }] : [])] }}>
                <FigureBody value={`${n80} of ${leaders.length}`} lines={[`categories hold 80% of ${inr(totalRisk)} at risk`, ...(leaders[0] ? [`${catName(leaders[0].g)} alone ${shareOf(leaders[0].risk, totalRisk)}`] : [])]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={matrix} what="the categories by age" ariaLabel="Categories by age tier and by at-risk value" height={360}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {(cells) => {
          const cats = rollup(cells);
          const top = cats.slice(0, 8);
          const rest = cats.slice(8);
          const other = rest.reduce((o, c) => ({ ...o, fresh: o.fresh + c.fresh, aging: o.aging + c.aging, risk: o.risk + c.risk, total: o.total + c.total, skus: o.skus + c.skus }),
            { g: `Other (${rest.length})`, fresh: 0, aging: 0, risk: 0, total: 0, skus: 0 });
          const shown = rest.length ? [...top, other] : top;
          const leaders = cats.filter((c) => c.risk > 0).sort((a, z) => z.risk - a.risk);
          const columns = [
            { label: "Category", value: (c: Cat) => catName(c.g), text: true },
            ...TIERS.map((x) => ({ label: x.label, value: (c: Cat) => inr(c[x.key]), raw: (c: Cat) => c[x.key], unit: "₹" as const })),
            { label: "Total", value: (c: Cat) => rupeesExact(c.total), raw: (c: Cat) => c.total, unit: "₹" as const, strong: true },
            { label: "At risk", value: (c: Cat) => shareOf(c.risk, c.total), raw: (c: Cat) => (c.total ? (c.risk / c.total) * 100 : null), unit: "%" as const },
          ];
          return (
            <>
              <KpiPanel id="mix" interactive title="Each category by age" context="eight largest + the rest" place={{ col: 1, span: 7, row: 1 }}
                label="Each category's value in the three age tiers"
                drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.g} caption="Stock value by category and age tier" columns={columns} /> }}>
                <StackBars ariaLabel="Each category's value by age tier" format={inr} onRow={(g) => { if (!g.startsWith("Other (")) catDrill.open(g, catName(g)); }}
                  segments={TIERS.map((x) => ({ key: x.key, label: x.label, color: x.color }))}
                  rows={shown.map((c) => ({ key: c.g, label: c.g.startsWith("Other (") ? c.g : catName(c.g), values: { fresh: c.fresh, aging: c.aging, risk: c.risk }, aside: inr(c.total) }))} />
              </KpiPanel>
              <KpiPanel id="stagnant" interactive title="Most at-risk value" context="by category" place={{ col: 8, span: 5, row: 1 }}
                label="The categories holding the most at-risk value"
                drawer={{ table: <DrawerTable title="Every category with value at risk" rows={leaders} rowKey={(c) => c.g} caption="At-risk value by category" columns={columns} /> }}>
                <RankBars ariaLabel="At-risk value by category" color={LOSS} format={inr}
                  rows={leaders.slice(0, 10).map((c) => ({ key: c.g, label: catName(c.g), value: c.risk, valueLabel: inr(c.risk), aside: `${shareOf(c.risk, c.total)} of its value`, onClick: () => catDrill.open(c.g, catName(c.g)) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every hospital, category and age band" note="Sort, search and export below." kpiKey="aging-distribution" columns={COLUMNS} type={type.type} />
      {catDrill.drawer}
    </KpiPage>
  );
}
