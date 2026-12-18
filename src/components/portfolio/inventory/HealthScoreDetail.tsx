"use client";
// Health Score: each item's 0–100 vitals (aging, turnover and movement), its tier (Healthy, Watch,
// At Risk) and the categories behind them. "Movement" counts internal issue and patient billing.
//   band 1  the average score and its grade on the hero · the healthy tier · the at-risk tier ·
//           the two drivers (moving, fresh)
//   band 2  the items in each score band · each tier's scorecard
//   band 3  each category's score and tier mix
// then every item's score. Answer: GET /kpi/inventory-health-score/insights for the hospital and type.
import React from "react";
import { TbHeartbeat } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { StackBars } from "@/components/portfolio/ledger/charts";
import { URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { STOCK, shareOf } from "./shared";

type TierRow = { tier: string; count: number; value: number; avg_score: number; avg_aging: number; avg_turnover: number; moving_pct: number };
type Insights = {
  totals?: { avg_score?: number; median_score?: number; total_skus?: number; total_value?: number; moving_pct?: number; fresh_pct?: number };
  tiers?: TierRow[];
  bands?: { label: string; count: number; value: number }[];
  categories?: { name: string; avg_score: number; value: number; mix: { healthy: number; watch: number; atrisk: number } }[];
};

const TIERS = [
  { key: "Healthy", mix: "healthy", color: URGENCY.fine },
  { key: "Watch", mix: "watch", color: URGENCY.watch },
  { key: "At Risk", mix: "atrisk", color: URGENCY.soon },
] as const;

/** The score's grade and its word, as the page always graded it. */
const gradeOf = (s: number) => (s >= 80 ? "A" : s >= 60 ? "B" : s >= 45 ? "C" : s >= 30 ? "D" : "F");
const gradeWord = (s: number) => (s >= 80 ? "Excellent" : s >= 60 ? "Good" : s >= 45 ? "Fair" : s >= 30 ? "Poor" : "Critical");
const pct0 = (v: number) => `${Math.round(v * 100)}%`;

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "material_group", label: "Category" }, { field: "health_score", label: "Score", kind: "num" as const },
  { field: "health_tier", label: "Tier" }, { field: "aging_days", label: "Aging", kind: "num" as const },
  { field: "turnover_annualized", label: "Turnover", kind: "num" as const },
];

export default function HealthScoreDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/inventory-health-score/insights", type.params);
  const tierDrill = useDrillDrawer({ kpi: "inventory-health-score", dim: "health_tier", measure: "closing_stock_value", noun: "items", dimLabel: "Health tier", format: inr, type: type.type });
  const catDrill = useDrillDrawer({ kpi: "inventory-health-score", dim: "material_group", measure: "closing_stock_value", noun: "items", dimLabel: "Category", format: inr, type: type.type });

  const about = (
    <p>Each item&apos;s score blends its aging, its turnover and whether it moved (internal goods issue or patient billing, IP and OP), from 0 to 100, and puts it in a tier. Grades: A from 80, B from 60, C from 45, D from 30, F below.</p>
  );

  const tierOf = (d: Insights, key: string): TierRow => (d.tiers ?? []).find((x) => x.tier === key) ?? { tier: key, count: 0, value: 0, avg_score: 0, avg_aging: 0, avg_turnover: 0, moving_pct: 0 };

  return (
    <KpiPage kpiKey="inventory-health-score" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the health scores" ariaLabel="Average score, tiers and drivers" height={210}
        places={[1, 4, 7, 10].map((col) => ({ col, span: 3, row: 1 }))}>
        {(d) => {
          const t = d.totals ?? {};
          const score = Number(t.avg_score ?? 0), skus = Number(t.total_skus ?? 0);
          const healthy = tierOf(d, "Healthy"), risk = tierOf(d, "At Risk");
          return (
            <>
              <KpiPanel id="score" hero icon={TbHeartbeat} title="Average score" context={`grade ${gradeOf(score)}`} place={{ col: 1, span: 3, row: 1 }}
                label={`Average health score ${Math.round(score)} of 100, grade ${gradeOf(score)}, ${gradeWord(score)}`}
                drawer={{ figures: [
                  { label: "Average score", value: `${score.toFixed(1)} / 100`, note: `${gradeOf(score)} · ${gradeWord(score)}` },
                  { label: "Median score", value: `${Number(t.median_score ?? 0).toFixed(1)} / 100` },
                  { label: "Items scored", value: num(skus) },
                  { label: "Their value", value: rupeesExact(Number(t.total_value ?? 0)) },
                ], about }}>
                <FigureBody value={`${Math.round(score)} / 100`} lines={[`Grade ${gradeOf(score)} · ${gradeWord(score)}`, `${num(skus)} items scored`]} />
              </KpiPanel>
              {[healthy, risk].map((x, i) => (
                <KpiPanel key={x.tier} id={x.tier} title={x.tier} context={`${shareOf(x.count, skus)} of items`} place={{ col: 4 + i * 3, span: 3, row: 1 }}
                  label={`${x.tier}: ${num(x.count)} items, ${inr(x.value)}, average score ${Math.round(x.avg_score)}`}
                  drawer={{ figures: [
                    { label: "Items", value: num(x.count), note: `${shareOf(x.count, skus)} of items` },
                    { label: "Value", value: rupeesExact(x.value) },
                    { label: "Average score", value: x.avg_score.toFixed(1) },
                    { label: "Average aging", value: `${Math.round(x.avg_aging)} days` },
                    { label: "Median turnover", value: `${x.avg_turnover.toFixed(2)}×` },
                    { label: "Items that move", value: pct0(x.moving_pct) },
                  ] }}>
                  <FigureBody value={num(x.count)} lines={[`${inr(x.value)} · score ${Math.round(x.avg_score)}`, `aging ${Math.round(x.avg_aging)} days · ${pct0(x.moving_pct)} move`]} />
                </KpiPanel>
              ))}
              <KpiPanel id="drivers" title="What drives it" place={{ col: 10, span: 3, row: 1 }}
                label={`Items that move ${pct0(Number(t.moving_pct ?? 0))}; fresh, 90 days or less, ${pct0(Number(t.fresh_pct ?? 0))}`}
                drawer={{ figures: [
                  { label: "Items that move", value: pct0(Number(t.moving_pct ?? 0)), note: `${pct0(risk.moving_pct)} of at-risk items move` },
                  { label: "Fresh items", value: pct0(Number(t.fresh_pct ?? 0)), note: "aging 90 days or less" },
                ] }}>
                <FigureBody value={pct0(Number(t.moving_pct ?? 0))} lines={["of items move", `${pct0(Number(t.fresh_pct ?? 0))} are fresh (≤90 days)`, `${pct0(risk.moving_pct)} of at-risk items move`]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the score bands" ariaLabel="Score bands and the tier scorecard" height={280}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
        {(d) => {
          const bands = d.bands ?? [];
          const skus = Number(d.totals?.total_skus ?? 0), value = Number(d.totals?.total_value ?? 0);
          const tiers = TIERS.map((x) => ({ ...x, row: tierOf(d, x.key) }));
          return (
            <>
              <KpiPanel id="bands" title="Score distribution" context="share of items" place={{ col: 1, span: 5, row: 1 }}
                label="Items in each score band"
                drawer={{ table: <DrawerTable title="Every score band" rows={bands} rowKey={(b) => b.label} caption="Items by health score band"
                  columns={[
                    { label: "Score", value: (b) => b.label, text: true },
                    { label: "Items", value: (b) => num(b.count), raw: (b) => b.count },
                    { label: "Value", value: (b) => rupeesExact(b.value), raw: (b) => b.value, unit: "₹" },
                  ]} /> }}>
                <RankBars ariaLabel="Items in each score band" color={URGENCY.fine} format={countAbbr}
                  rows={bands.map((b, i) => ({ key: b.label, label: b.label, value: b.count, valueLabel: num(b.count), color: i < 2 ? URGENCY.soon : i === 2 ? URGENCY.watch : URGENCY.fine, aside: shareOf(b.count, skus) }))} />
              </KpiPanel>
              <KpiPanel id="tiers" interactive title="Classification scorecard" place={{ col: 6, span: 7, row: 1 }}
                label="Value and items in each health tier"
                drawer={{ table: <DrawerTable title="Every tier" rows={tiers} rowKey={(x) => x.key} caption="Health tiers"
                  columns={[
                    { label: "Tier", value: (x) => x.key, text: true },
                    { label: "Grade", value: (x) => gradeOf(x.row.avg_score), text: true },
                    { label: "Items", value: (x) => num(x.row.count), raw: (x) => x.row.count },
                    { label: "Value", value: (x) => rupeesExact(x.row.value), raw: (x) => x.row.value, unit: "₹" },
                    { label: "Average score", value: (x) => x.row.avg_score.toFixed(1), raw: (x) => x.row.avg_score },
                    { label: "Average aging", value: (x) => `${Math.round(x.row.avg_aging)} days`, raw: (x) => x.row.avg_aging },
                    { label: "Median turnover", value: (x) => `${x.row.avg_turnover.toFixed(2)}×`, raw: (x) => x.row.avg_turnover },
                    { label: "Items that move", value: (x) => pct0(x.row.moving_pct), raw: (x) => x.row.moving_pct * 100, unit: "%" },
                  ]} /> }}>
                <RankBars ariaLabel="Value in each health tier" color={URGENCY.fine} format={inr}
                  rows={tiers.map((x) => ({ key: x.key, label: `${x.key} · grade ${gradeOf(x.row.avg_score)}`, value: x.row.value, valueLabel: inr(x.row.value), color: x.color, aside: `${num(x.row.count)} items · ${shareOf(x.row.value, value)} of value`, onClick: () => tierDrill.open(x.key, x.key) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the categories' scores" ariaLabel="Category report card" height={360}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(d) => {
          const cats = d.categories ?? [];
          return (
            <KpiPanel id="categories" interactive title="Category report card" context="tier mix · average score" place={{ col: 1, span: 12, row: 1 }}
              label="Each category's items by health tier"
              drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.name} caption="Health score by category"
                columns={[
                  { label: "Category", value: (c) => catName(c.name), text: true },
                  { label: "Score", value: (c) => c.avg_score.toFixed(1), raw: (c) => c.avg_score },
                  { label: "Grade", value: (c) => gradeOf(c.avg_score), text: true },
                  { label: "Value", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                  { label: "Healthy", value: (c) => num(c.mix.healthy), raw: (c) => c.mix.healthy },
                  { label: "Watch", value: (c) => num(c.mix.watch), raw: (c) => c.mix.watch },
                  { label: "At risk", value: (c) => num(c.mix.atrisk), raw: (c) => c.mix.atrisk },
                ]} /> }}>
              <StackBars ariaLabel="Each category's items by health tier" format={countAbbr} onRow={(g) => catDrill.open(g, catName(g))}
                segments={TIERS.map((x) => ({ key: x.mix, label: x.key, color: x.color }))}
                rows={cats.slice(0, 10).map((c) => ({ key: c.name, label: catName(c.name), values: c.mix, aside: `${Math.round(c.avg_score)} · ${gradeOf(c.avg_score)}` }))} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <TableCard title="Every item's score" note="Sort, search and export below." kpiKey="inventory-health-score" columns={COLUMNS} type={type.type} />
      {tierDrill.drawer}
      {catDrill.drawer}
    </KpiPage>
  );
}
