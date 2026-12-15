"use client";
// Units Consumed per SKU: what the hospitals use, by material (KpiPage, v10 slice 4d).
//   band 1  units consumed (hero) · the consumption cost · the cost per unit · how few SKUs hold
//           the units
//   band 2  units each month · where usage lands (material group × month)
//   band 3  volume against unit price, every SKU · the SKUs used most
// then every material × month. Answer: GET /kpi/unit-sold-per-sku/insights for the hospital, the
// material type and what "consumed" counts (the strip's Counts chip: internal issue only, billed
// only, or both). Away from "Internal only" a second answer at internal only gives the cards'
// "more than internal only" lines. The month grid and the table are internal issues whatever the
// Counts: billed data has no month grain.
import React from "react";
import { TbPill } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { Heatmap, type HeatColumn, type HeatRow } from "@/components/portfolio/ledger/heatmap";
import { MEASURE } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { Scatter } from "@/components/portfolio/ledger/scatter";
import { useConsumptionScope } from "@/hooks/useConsumptionScope";
import { INTERNAL_SCOPE, needsInternalBaseline } from "@/lib/consumptionScope";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { useWindows } from "@/lib/useWindows";
import { ISSUES, lastChangePct, pct1, signedPct } from "./consumption";

type MatrixRow = { name: string; uncat?: boolean; values: number[]; total: number; cost?: number[]; cost_total?: number };
type Sku = { material?: string; desc: string; group?: string; units: number; cost: number; cpu: number };
type Insights = {
  totals?: { units?: number; cost?: number; cpu?: number; materials?: number };
  timeline?: { month?: string; label: string; units: number; cost: number }[];
  matrix?: { labels: string[]; rows: MatrixRow[] };
  scatter?: Sku[];
  skus?: Sku[];
};

/** The top SKUs whose share of the units the spread card states. */
const TOP_SKUS = 10;
/** The least units a SKU needs to rank as "priciest per unit". */
const PRICIEST_MIN_UNITS = 20;

const COLUMNS = [
  { field: "month", label: "Month" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "material_group", label: "Group" }, { field: "total_units", label: "Units", kind: "num" as const }, { field: "consumption_cost", label: "Cost", kind: "inr" as const },
];

const skuKey = (s: Sku) => s.material ?? s.desc;
const INSIGHTS = "/kpi/unit-sold-per-sku/insights";

export default function UnitsConsumedDetail() {
  const type = useMaterialType("consumption");
  const counts = useConsumptionScope();
  const answer = useKpiAnswer<Insights>(INSIGHTS, { ...type.params, ...counts.params });
  // The internal-only figures the cards compare against: the page's own answer when Counts is
  // internal (one request, not the same one twice), else a request of their own.
  const internal = useKpiAnswer<Insights>(needsInternalBaseline(counts.scope) ? INSIGHTS : null, { ...type.params, Scope: INTERNAL_SCOPE });
  const baseline = needsInternalBaseline(counts.scope) ? internal : answer;
  const scope = counts.scope;
  const win = useWindows()?.windows;
  const issued = win?.consumption?.months, billed = win?.legacy_sales?.months;
  // The months each total covers: issues over every consumption month, billing over the billed
  // months; "both" adds the two, each over its own months.
  const span = scope === "nonbillable" ? issued : scope === "billable" ? billed : issued === billed ? issued : undefined;
  const both = scope === "both" && issued && billed && issued !== billed ? ` (billed ${billed} months, issued ${issued} months)` : "";
  const unitsWord = scope === "nonbillable" ? "units issued" : scope === "billable" ? "units billed" : `units billed and issued${both}`;
  const costWord = scope === "nonbillable" ? "internal usage cost" : scope === "billable" ? "billed cost" : `billed and internal cost${both}`;
  const internalOnly = scope === "nonbillable";
  const drill = useDrillDrawer({ kpi: "unit-sold-per-sku", dim: "material_group", measure: "total_units", noun: "items", dimLabel: "Material group · units", format: countAbbr, type: type.type });

  const about = (
    <>
      <p>Units and cost consumed per material{span ? ` over ${span} months` : ""}. Counts decides what &ldquo;consumed&rdquo; means: internal goods issue only (today&apos;s default), patient billing (IP and OP) only, or both.</p>
      <p className="mt-2">Cost per unit is the cost ÷ the units, weighted across every material. The month grid and the table are always internal issues: billed data has no month grain.</p>
    </>
  );

  return (
    <KpiPage kpiKey="unit-sold-per-sku" source={ISSUES} type={type} filters={{ controls: [counts.control], words: counts.words, onReset: counts.reset }} about={about}>
      <KpiBand answer={answer} what="the units consumed" ariaLabel="Units, cost, cost per unit and SKU spread" height={190}
        places={[{ col: 1, span: 3, row: 1 }, { col: 4, span: 3, row: 1 }, { col: 7, span: 3, row: 1 }, { col: 10, span: 3, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const units = Number(t.units ?? 0), cost = Number(t.cost ?? 0), cpu = Number(t.cpu ?? 0), mats = Number(t.materials ?? 0);
          const tl = d.timeline ?? [];
          const mom = lastChangePct(tl.map((m) => m.units));
          const avgMonth = tl.length ? cost / tl.length : 0;
          const base = baseline.data?.totals;
          const moreUnits = !internalOnly && base ? units - Number(base.units ?? 0) : null;
          const moreCost = !internalOnly && base ? cost - Number(base.cost ?? 0) : null;
          const top = (d.skus ?? []).slice(0, TOP_SKUS).reduce((s, r) => s + r.units, 0);
          const topShare = units ? (top / units) * 100 : 0;
          return (
            <>
              <KpiPanel id="units" hero icon={TbPill} title="Units consumed" context={span ? `${span} months` : undefined} place={{ col: 1, span: 3, row: 1 }}
                label={`${num(units)} ${unitsWord}; latest month ${signedPct(mom)}`}
                drawer={{ figures: [
                  { label: "Units consumed", value: num(units), note: unitsWord },
                  { label: "Latest month on the one before", value: signedPct(mom) },
                  ...(moreUnits != null && moreUnits >= 1 ? [{ label: "More than internal issue only", value: `+${num(moreUnits)}` }] : []),
                ], about }}>
                <FigureBody value={countAbbr(units)} lines={[
                  unitsWord, `latest month ${signedPct(mom)}`,
                  ...(moreUnits != null && moreUnits >= 1 ? [`+${countAbbr(moreUnits)} more than internal only`] : []),
                ]} />
              </KpiPanel>
              <KpiPanel id="cost" title="Consumption cost" context={span ? `${span} months` : undefined} place={{ col: 4, span: 3, row: 1 }}
                label={`Consumption cost ${inr(cost)}, ${inr(avgMonth)} a month on average`}
                drawer={{ figures: [
                  { label: "Consumption cost", value: rupeesExact(cost), note: costWord },
                  { label: "Average month", value: rupeesExact(avgMonth) },
                  ...(moreCost != null && moreCost >= 1 ? [{ label: "More than internal issue only", value: rupeesExact(moreCost) }] : []),
                ] }}>
                <FigureBody value={inr(cost)} lines={[
                  costWord, `${inr(avgMonth)} a month on average`,
                  ...(moreCost != null && moreCost >= 1 ? [`+${inr(moreCost)} more than internal only`] : []),
                ]} />
              </KpiPanel>
              <KpiPanel id="cpu" title="Cost per unit" context="weighted" place={{ col: 7, span: 3, row: 1 }}
                label={`Cost per unit ${inr(cpu)}, the network average weighted by units`}
                drawer={{ figures: [{ label: "Cost per unit", value: rupeesExact(cpu), note: "cost ÷ units, weighted across every material" }] }}>
                <FigureBody value={inr(cpu)} lines={["network average, weighted by units"]} />
              </KpiPanel>
              <KpiPanel id="spread" title="SKU spread" context={`${countAbbr(mats)} SKUs`} place={{ col: 10, span: 3, row: 1 }}
                label={`The top ${TOP_SKUS} SKUs hold ${pct1(topShare)} of all units across ${num(mats)} materials`}
                drawer={{ figures: [
                  { label: `Top ${TOP_SKUS} SKUs' share of the units`, value: pct1(topShare) },
                  { label: "Materials consumed", value: num(mats) },
                ] }}>
                <FigureBody value={`${Math.round(topShare)}%`} lines={[`of all units in the top ${TOP_SKUS} SKUs`, `across ${countAbbr(mats)} materials`]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the units by month and group" ariaLabel="Units each month and where usage lands" height={330}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
        {(d) => {
          const tl = d.timeline ?? [];
          const m = d.matrix;
          const cols: HeatColumn[] = [
            ...(m?.labels ?? []).map((l) => ({ key: l, label: l, format: countAbbr, color: MEASURE, good: null, width: 64 })),
            { key: "__total", label: "Total", format: countAbbr, good: null, color: MEASURE, width: 72 },
          ];
          const rows: HeatRow[] = (m?.rows ?? []).map((r) => ({
            key: r.name, label: catName(r.name),
            values: { ...Object.fromEntries((m?.labels ?? []).map((l, i) => [l, r.values[i]])), __total: r.total },
            onClick: r.uncat ? undefined : () => drill.open(r.name, catName(r.name)),
            why: r.uncat ? "Uncategorised lines have no group to open" : undefined,
          }));
          const matrixTable = (cost: boolean) => m && (
            <DrawerTable title={cost ? "Cost, every group and month" : "Units, every group and month"} rows={m.rows} rowKey={(r) => r.name}
              caption={cost ? "Consumption cost by group and month" : "Units by group and month"}
              columns={[
                { label: "Group", value: (r) => catName(r.name), text: true },
                ...m.labels.map((l, i) => cost
                  ? { label: l, value: (r: MatrixRow) => rupeesExact(r.cost?.[i] ?? 0), raw: (r: MatrixRow) => r.cost?.[i] ?? 0, unit: "₹" as const }
                  : { label: l, value: (r: MatrixRow) => num(r.values[i]), raw: (r: MatrixRow) => r.values[i] }),
                cost
                  ? { label: "Total", value: (r) => rupeesExact(r.cost_total ?? 0), raw: (r) => r.cost_total ?? 0, unit: "₹", strong: true }
                  : { label: "Total", value: (r) => num(r.total), raw: (r) => r.total, strong: true },
              ]} />
          );
          return (
            <>
              <KpiPanel id="months" title="Units each month" context={internalOnly ? undefined : "internal issues"} place={{ col: 1, span: 5, row: 1 }}
                label="Units consumed each month, with the month's cost"
                drawer={{ table: <DrawerTable title="Each month" rows={tl} rowKey={(r) => r.label} caption="Units and cost by month"
                  columns={[
                    { label: "Month", value: (r) => r.label, text: true },
                    { label: "Units", value: (r) => num(r.units), raw: (r) => r.units },
                    { label: "Cost", value: (r) => rupeesExact(r.cost), raw: (r) => r.cost, unit: "₹" },
                  ]} /> }}>
                <MonthCombo ariaLabel="Units consumed each month" format={countAbbr}
                  series={[{ key: "units", label: "Units", color: MEASURE }]}
                  months={tl.map((r) => ({ key: r.month ?? r.label, label: r.label, values: { units: r.units }, detail: `${inr(r.cost)} cost` }))} />
              </KpiPanel>
              <KpiPanel id="grid" interactive title="Where usage lands" context={internalOnly ? "units · group × month" : "always internal issues: no month grain on billed data"}
                place={{ col: 6, span: 7, row: 1 }} label="Units by material group and month; open a group for the items inside it"
                drawer={{ size: "wide", table: <>{matrixTable(false)}{matrixTable(true)}</> }}>
                <Heatmap dense columns={cols} rows={rows} labelHeader="Group" labelWidth={132} ariaLabel="Units by material group and month" />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the SKUs" ariaLabel="Volume against unit price, and the SKUs used most" height={360}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {(d) => {
          const dots = (d.scatter ?? []).filter((s) => s.units > 0 && s.cpu > 0);
          const most = (d.skus ?? []).slice(0, 9);
          const priciest = [...(d.scatter ?? [])].filter((s) => s.units >= PRICIEST_MIN_UNITS).sort((a, b) => b.cpu - a.cpu).slice(0, 9);
          return (
            <>
              <KpiPanel id="scatter" title="Volume against unit price" context="each SKU · dot area = cost" place={{ col: 1, span: 7, row: 1 }}
                label="Each SKU by units consumed against its cost per unit; dot area is its total cost"
                drawer={{ table: <DrawerTable title="Every SKU drawn" rows={dots} rowKey={skuKey} caption="SKUs by volume and unit price"
                  columns={[
                    { label: "Item", value: (s) => s.desc, text: true },
                    { label: "Units", value: (s) => num(s.units), raw: (s) => s.units },
                    { label: "Cost per unit", value: (s) => rupeesExact(s.cpu), raw: (s) => s.cpu, unit: "₹" },
                    { label: "Cost", value: (s) => rupeesExact(s.cost), raw: (s) => s.cost, unit: "₹" },
                  ]} /> }}>
                <Scatter ariaLabel="Units consumed against cost per unit" noun="SKUs" sizeLabel="dot area = cost"
                  series={[{ key: "sku", label: "SKU", color: MEASURE }]}
                  x={{ kind: "log", label: "Units consumed", tick: countAbbr }}
                  y={{ kind: "log", label: "Cost per unit", tick: inr }}
                  points={dots.map((s, i) => ({ key: skuKey(s), x: s.units, y: s.cpu, size: s.cost, series: "sku", label: s.desc, tag: i < 3,
                    detail: `${countAbbr(s.units)} units · ${inr(s.cpu)} a unit · ${inr(s.cost)}` }))} />
              </KpiPanel>
              <KpiPanel id="most" title="Used most" context="by units" place={{ col: 8, span: 5, row: 1 }}
                label="The SKUs with the most units consumed"
                drawer={{ table: <>
                  <DrawerTable title="Used most, by units" rows={most} rowKey={skuKey} caption="SKUs used most"
                    columns={[
                      { label: "Item", value: (s) => s.desc, text: true },
                      { label: "Units", value: (s) => num(s.units), raw: (s) => s.units },
                      { label: "Cost", value: (s) => rupeesExact(s.cost), raw: (s) => s.cost, unit: "₹" },
                    ]} />
                  <DrawerTable title={`Priciest per unit (${PRICIEST_MIN_UNITS} units or more)`} rows={priciest} rowKey={skuKey} caption="SKUs with the highest cost per unit"
                    columns={[
                      { label: "Item", value: (s) => s.desc, text: true },
                      { label: "Cost per unit", value: (s) => rupeesExact(s.cpu), raw: (s) => s.cpu, unit: "₹" },
                      { label: "Units", value: (s) => num(s.units), raw: (s) => s.units },
                    ]} />
                </> }}>
                <RankBars ariaLabel="Units consumed of the SKUs used most" color={MEASURE} format={countAbbr}
                  rows={most.map((s) => ({ key: skuKey(s), label: s.desc, sub: s.group ? catName(s.group) : undefined, value: s.units, valueLabel: countAbbr(s.units) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>
      {drill.drawer}

      <TableCard title="Every material and month" note={internalOnly ? "Sort, search and export below." : "Always internal issues. Sort, search and export below."}
        kpiKey="unit-sold-per-sku" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
