"use client";
// Consumption by Department: where in the hospitals consumption lands, by cost centre (KpiPage,
// v10 slice 4d).
//   band 1  the consumption cost (hero) · the cost centres and the top five's share · the largest
//           cost centre · how many cost centres make 80%
//   band 2  where consumption concentrates: the 24 largest cost centres by cost
//   band 3  the six largest cost centres each month · the largest cost centres
// then the consumables issued to each department (its own answer, moved here from the landing)
// and every department × month. Answer: GET /kpi/consumption-by-department/insights for the
// hospital chosen. The department table has no material column, so there is no material-type
// chip: a type could not move these figures.
import React from "react";
import { TbCoin } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { seriesCol } from "@/components/portfolio/ledger/kit";
import { MEASURE } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer, usePlant } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { Treemap } from "@/components/portfolio/ledger/treemap";
import { countAbbr, inr, num } from "@/lib/kpiFormat";
import { useWindows } from "@/lib/useWindows";
import ConsumablesDepartments from "./ConsumablesDepartments";
import { ISSUES, lastChangePct, pct1, signedPct } from "./consumption";

type Dept = { code: string; hospital?: string; qty: number; value: number; share: number; cum: number };
type Insights = {
  totals?: { cost?: number; top1?: number; top5?: number; n80?: number; departments?: number; top_dept?: string };
  departments?: Dept[];
  timeline?: { month?: string; label: string; cost: number }[];
  matrix?: { labels: string[]; rows: { name: string; values: number[] }[] };
};

/** The cost centres drawn as blocks, and in the month chart. */
const BLOCKS = 24;
const FLOW = 6;

const COLUMNS = [
  { field: "department_name", label: "Department (cost centre)" }, { field: "plant", label: "Hospital" }, { field: "month", label: "Month" },
  { field: "consumption_qty", label: "Qty", kind: "num" as const }, { field: "consumption_cost", label: "Cost", kind: "inr" as const },
];

export default function ConsumptionByDeptDetail() {
  const plant = usePlant();
  const answer = useKpiAnswer<Insights>("/kpi/consumption-by-department/insights");
  const months = useWindows()?.windows.consumption?.months;
  // The department aggregate has no material column; the drill reads the issues it was built from.
  const drill = useDrillDrawer({ kpi: "consumption-by-department", dim: "department", measure: "consumption_cost", noun: "items", dimLabel: "Cost centre", format: inr });

  const about = (
    <>
      <p>Internal consumption cost (goods issue){months ? ` over ${months} months` : ""} by department. A department is an SAP cost-centre code: the data carries no department names.</p>
      <p className="mt-2">Concentration counts how many cost centres, largest first, make 80% of the cost.</p>
    </>
  );

  return (
    <KpiPage kpiKey="consumption-by-department" source={ISSUES} about={about}>
      <KpiBand answer={answer} what="the department consumption" ariaLabel="Consumption, cost centres, the largest and concentration" height={190}
        places={[{ col: 1, span: 3, row: 1 }, { col: 4, span: 3, row: 1 }, { col: 7, span: 3, row: 1 }, { col: 10, span: 3, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const cost = Number(t.cost ?? 0), top1 = Number(t.top1 ?? 0), top5 = Number(t.top5 ?? 0), n80 = Number(t.n80 ?? 0), nDept = Number(t.departments ?? 0);
          const mom = lastChangePct((d.timeline ?? []).map((m) => m.cost));
          const lead = (d.departments ?? [])[0];
          return (
            <>
              <KpiPanel id="cost" hero icon={TbCoin} title="Consumption" context={months ? `${months} months` : undefined} place={{ col: 1, span: 3, row: 1 }}
                label={`Internal consumption cost ${inr(cost)}; latest month ${signedPct(mom)}`}
                drawer={{ figures: [
                  { label: "Internal consumption cost", value: rupeesExact(cost) },
                  { label: "Latest month on the one before", value: signedPct(mom) },
                ], about }}>
                <FigureBody value={inr(cost)} lines={["internal usage cost", `latest month ${signedPct(mom)}`]} />
              </KpiPanel>
              <KpiPanel id="centres" title="Cost centres" context="consuming" place={{ col: 4, span: 3, row: 1 }}
                label={`${num(nDept)} consuming cost centres; the top five hold ${pct1(top5)}`}
                drawer={{ figures: [{ label: "Consuming cost centres", value: num(nDept) }, { label: "Top five's share of the cost", value: pct1(top5) }] }}>
                <FigureBody value={countAbbr(nDept)} lines={[`top five hold ${Math.round(top5)}%`]} />
              </KpiPanel>
              <KpiPanel id="leader" title="Largest cost centre" place={{ col: 7, span: 3, row: 1 }}
                label={`The largest cost centre, ${t.top_dept ?? "—"}, holds ${pct1(top1)} of the cost`}
                drawer={{ figures: [
                  { label: `Largest · ${t.top_dept ?? "—"}`, value: pct1(top1), note: "of the consumption cost" },
                  ...(lead ? [{ label: "Its cost", value: rupeesExact(lead.value) }] : []),
                ] }}>
                <FigureBody value={pct1(top1)} lines={[`${t.top_dept ?? "—"}${lead ? ` · ${inr(lead.value)}` : ""}`]} />
              </KpiPanel>
              <KpiPanel id="pareto" title="Concentration" context="Pareto" place={{ col: 10, span: 3, row: 1 }}
                label={`${Math.round(n80)} cost centres make 80% of the cost, of ${num(nDept)}`}
                drawer={{
                  figures: [{ label: "Cost centres that make 80% of the cost", value: num(n80), note: `of ${num(nDept)}` }],
                  table: <DrawerTable title="Running share, largest first" rows={d.departments ?? []} rowKey={(r) => r.code} caption="Cumulative share of the cost by cost centre"
                    columns={[
                      { label: "Cost centre", value: (r) => r.code, text: true },
                      { label: "Share", value: (r) => pct1(r.share), raw: (r) => r.share, unit: "%" },
                      { label: "Running share", value: (r) => pct1(r.cum), raw: (r) => r.cum, unit: "%" },
                    ]} />,
                }}>
                <FigureBody value={`${Math.round(n80)} centres`} lines={[`make 80% · of ${countAbbr(nDept)}`]} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the cost centres" ariaLabel="Where consumption concentrates" height={380}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(d) => {
          const blocks = (d.departments ?? []).filter((r) => r.value > 0).slice(0, BLOCKS);
          return (
            <KpiPanel id="treemap" interactive title="Where consumption concentrates" context={`${BLOCKS} largest cost centres`} place={{ col: 1, span: 12, row: 1 }}
              label={`The ${BLOCKS} largest cost centres by consumption cost; open one for its items`}
              drawer={{ table: <DrawerTable title={`The ${BLOCKS} largest cost centres`} rows={blocks} rowKey={(r) => r.code} caption="Consumption cost by cost centre"
                columns={[
                  { label: "Cost centre", value: (r) => r.code, text: true },
                  { label: "Hospital", value: (r) => r.hospital ?? "—", text: true },
                  { label: "Cost", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                  { label: "Share", value: (r) => pct1(r.share), raw: (r) => r.share, unit: "%" },
                  { label: "Units", value: (r) => num(r.qty), raw: (r) => r.qty },
                ]} /> }}>
              <Treemap ariaLabel="Consumption cost by cost centre" format={inr}
                groups={blocks.map((r) => ({ key: r.code, label: r.code, value: r.value, color: MEASURE }))}
                blockAction={(g) => ({ label: "show its items", run: () => drill.open(g.key, `Cost centre ${g.key}`) })} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the months and the leaders" ariaLabel="The largest cost centres each month, and the largest overall" height={330}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {(d) => {
          const m = d.matrix;
          const flow = (m?.rows ?? []).slice(0, FLOW);
          const leaders = (d.departments ?? []).slice(0, 9);
          return (
            <>
              <KpiPanel id="flow" title={`The ${FLOW} largest each month`} context="cost, stacked by cost centre" place={{ col: 1, span: 7, row: 1 }}
                label={`Monthly consumption cost of the ${FLOW} largest cost centres`}
                drawer={{ size: "wide", table: m ? <DrawerTable title="Each cost centre, each month" rows={flow} rowKey={(r) => r.name} caption="Cost by cost centre and month"
                  columns={[
                    { label: "Cost centre", value: (r) => r.name, text: true },
                    ...m.labels.map((l, i) => ({ label: l, value: (r: { values: number[] }) => rupeesExact(r.values[i] ?? 0), raw: (r: { values: number[] }) => r.values[i] ?? 0, unit: "₹" as const })),
                  ]} /> : null }}>
                <MonthCombo ariaLabel="Monthly cost of the largest cost centres" format={inr}
                  series={flow.map((r, i) => ({ key: r.name, label: r.name, color: seriesCol(i) }))}
                  months={(m?.labels ?? []).map((l, i) => ({ key: l, label: l, values: Object.fromEntries(flow.map((r) => [r.name, r.values[i] ?? 0])) }))} />
              </KpiPanel>
              <KpiPanel id="leaders" interactive title="Largest cost centres" context="by consumption cost" place={{ col: 8, span: 5, row: 1 }}
                label="The cost centres with the largest consumption cost; open one for its items"
                drawer={{ table: <DrawerTable title="The largest cost centres" rows={d.departments ?? []} rowKey={(r) => r.code} caption="Consumption cost by cost centre"
                  columns={[
                    { label: "Cost centre", value: (r) => r.code, text: true },
                    { label: "Hospital", value: (r) => r.hospital ?? "—", text: true },
                    { label: "Cost", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                    { label: "Share", value: (r) => pct1(r.share), raw: (r) => r.share, unit: "%" },
                  ]} /> }}>
                <RankBars ariaLabel="Consumption cost of the largest cost centres" color={MEASURE} format={inr}
                  rows={leaders.map((r) => ({ key: r.code, label: r.code, sub: r.hospital, value: r.value, valueLabel: inr(r.value), aside: pct1(r.share),
                    onClick: () => drill.open(r.code, `Cost centre ${r.code}`) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>
      {drill.drawer}

      <ConsumablesDepartments region={plant} />

      <TableCard title="Every department and month" note="Sort, search and export below." kpiKey="consumption-by-department" columns={COLUMNS} />
    </KpiPage>
  );
}
