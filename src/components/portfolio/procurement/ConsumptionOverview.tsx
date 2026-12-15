"use client";
// Consumption & Revenue: what the hospitals use, on one screen of charts (LandingShell). Each
// panel opens its drawer, which ends on the KPI page that shows it in full; the menu lists all
// five and Revenue history.
//   r1      the internal consumption cost (hero) · the units consumed · the consuming departments
//           · the simulated return rate
//   r2      the consumption each month · true material usage: billable against non-billable
//   r3      consumption by category · the largest departments · consumables issued to departments
// Answers, each failing alone in its panels' places: GET /portfolio/consumption/overview (the
// hospital and material type chosen), /consumption/billable-split (network-wide, like the billing
// tables it reconciles with; the type only) and /portfolio/consumption/consumables/overview (the
// hospital; consumables are a material series of their own). The department table has no material
// column, so the departments' figures stay whole under a type, and say so.
import React from "react";
import Link from "next/link";
import { TbActivityHeartbeat } from "react-icons/tb";
import LandingShell from "@/components/hcg/LandingShell";
import { hospitalWords } from "@/components/hcg/HospitalChip";
import { EmptyState } from "@/components/hcg/Notice";
import { PartBar, RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { CONSUMABLES, GOOD, LOSS, MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { AnswerPlaces, DrawerTable, FigureBody, KpiPanel, SimulatedPanel, usePlant } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { PanelNotice, type Place } from "@/components/portfolio/ledger/onescreen";
import { useRegion } from "@/context/RegionContext";
import { useFetchState } from "@/hooks/useFetchState";
import { useMaterialType } from "@/hooks/useMaterialType";
import { PAGE_NAMES } from "@/lib/appName";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { useWindows, windowLabel } from "@/lib/useWindows";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { CONSUMABLES_API, type ConsumablesOverview } from "./ConsumablesDepartments";
import { pct1, signedPct } from "./consumption";

const TITLE = PAGE_NAMES.consumption;

type Overview = {
  totals: { cost: number; units: number; departments: number; materials: number; plants: number; last_mom: number; dept_top5: number; avg_month: number };
  timeline: { month: string; label: string; cost: number; units: number }[];
  categories: { name: string; value: number; uncat: boolean }[];
  departments: { code: string; hospital?: string; qty: number; value: number }[];
};
type Split = {
  billable?: { revenue?: number; margin?: number; marginPct?: number; materials?: number; manufacturersNetwork?: number };
  nonBillable?: { cost?: number; materials?: number };
  totalUsage?: number; billableSharePct?: number; nonBillableSharePct?: number; visibilityMultiple?: number | null;
};

/** A short row of headline figures, then two rows of charts (one screen from 1280×760). */
const ROWS = "clamp(150px, 24%, 200px) minmax(0, 1fr) minmax(0, 1fr)";
const P = {
  cost: { col: 1, span: 3, row: 1, minH: 170 } as Place,
  units: { col: 4, span: 3, row: 1, minH: 170 } as Place,
  depts: { col: 7, span: 3, row: 1, minH: 170 } as Place,
  simulated: { col: 10, span: 3, row: 1, minH: 170 } as Place,
  months: { col: 1, span: 8, row: 2, minH: 240 } as Place,
  usage: { col: 9, span: 4, row: 2, minH: 240 } as Place,
  categories: { col: 1, span: 4, row: 3, minH: 240 } as Place,
  leaders: { col: 5, span: 4, row: 3, minH: 240 } as Place,
  consumables: { col: 9, span: 4, row: 3, minH: 240 } as Place,
};
const UNITS_PAGE = { href: "/kpi/unit-sold-per-sku", name: "Units Consumed" };
const DEPT_PAGE = { href: "/kpi/consumption-by-department", name: "By Department" };

export default function ConsumptionOverview() {
  const { selectedRegion } = useRegion();
  const plant = usePlant();
  const type = useMaterialType("consumption");
  const win = useWindows()?.windows;
  const overview = useFetchState<Overview>(`${DASHBOARD_API_BASE_URL}/portfolio/consumption/overview?${new URLSearchParams({ Plant: plant, ...type.params })}`);
  const split = useFetchState<Split>(`${DASHBOARD_API_BASE_URL}/consumption/billable-split${type.type ? `?${new URLSearchParams(type.params)}` : ""}`);
  const consumables = useFetchState<ConsumablesOverview>(`${DASHBOARD_API_BASE_URL}${CONSUMABLES_API}/overview?Plant=${encodeURIComponent(plant)}`);
  const issued = win?.consumption ? windowLabel(win.consumption) : "";
  const billed = win?.legacy_sales ? windowLabel(win.legacy_sales) : "";
  // Departments have no material column (the (i) says so), so under a type their figures stay whole.
  const wholeNote = type.type ? "every material type" : undefined;

  const about = (
    <>
      <p>Consumption is internal goods issue (movement 201){issued ? ` over ${issued}` : ""}: what the hospitals use, for the hospital and material type chosen. Each chart opens its details and the page that shows it in full.</p>
      <ul className="mt-2 list-disc pl-4">
        <li>True material usage adds patient billing (IP and OP) over the billing months{billed ? ` (${billed})` : ""}, network-wide.</li>
        <li>Departments are SAP cost-centre codes; the data carries no department names, and no material cut.</li>
        <li>For billed revenue and margin, see <Link href="/revenueMargin" className="font-semibold underline underline-offset-2">Revenue history</Link>.</li>
      </ul>
    </>
  );

  return (
    <LandingShell title={TITLE} about={about} sources={[issued ? `Internal issues ${issued}` : null]}
      filters={{ controls: [type.control], words: type.words, onReset: type.reset }}
      grid={{ ariaLabel: `${TITLE}, ${hospitalWords(selectedRegion)}`, rows: ROWS }}>
      <AnswerPlaces answer={overview} what="the consumption overview"
        places={[
          { place: P.cost, title: "Consumption cost" }, { place: P.units, title: "Units consumed" }, { place: P.depts, title: "Departments" },
          { place: P.months, title: "Consumption each month" }, { place: P.categories, title: "By category" }, { place: P.leaders, title: "Largest departments" },
        ]}>
        {(d) => {
          const t = d.totals;
          const peak = Math.max(0, ...d.timeline.map((m) => m.cost));
          const cats = d.categories.slice(0, 7);
          const leaders = d.departments.slice(0, 6);
          return (
            <>
              <KpiPanel id="cost" hero icon={TbActivityHeartbeat} page={TITLE} title="Consumption cost" context="internal issue" place={P.cost}
                label={`Internal consumption cost ${inr(t.cost)}, ${inr(t.avg_month)} a month; latest month ${signedPct(t.last_mom)}`}
                drawer={{
                  figures: [
                    { label: "Internal consumption cost", value: rupeesExact(t.cost) },
                    { label: "Average month", value: rupeesExact(t.avg_month), note: peak ? `${pct1((t.avg_month / peak) * 100)} of the peak month` : undefined },
                    { label: "Peak month", value: rupeesExact(peak) },
                    { label: "Latest month on the one before", value: signedPct(t.last_mom) },
                  ],
                  link: UNITS_PAGE,
                }}>
                <FigureBody value={inr(t.cost)} lines={[`latest month ${signedPct(t.last_mom)}`, `peak month ${inr(peak)}`]} />
              </KpiPanel>
              <KpiPanel id="units" page={TITLE} title="Units consumed" place={P.units}
                label={`${num(t.units)} units consumed across ${num(t.materials)} SKUs at ${num(t.plants)} hospitals`}
                drawer={{
                  figures: [{ label: "Units consumed", value: num(t.units) }, { label: "SKUs", value: num(t.materials) }, { label: "Hospitals", value: num(t.plants) }],
                  link: UNITS_PAGE,
                }}>
                <FigureBody value={countAbbr(t.units)} lines={[`${countAbbr(t.materials)} SKUs · ${num(t.plants)} hospitals`]} />
              </KpiPanel>
              <KpiPanel id="depts" page={TITLE} title="Departments" context={wholeNote ? "every type" : "consuming"} place={P.depts}
                label={`${num(t.departments)} consuming departments; the top five hold ${pct1(t.dept_top5)} of the cost`}
                drawer={{
                  figures: [
                    { label: "Consuming departments", value: num(t.departments), note: wholeNote },
                    { label: "Top five's share of the cost", value: pct1(t.dept_top5), note: t.dept_top5 >= 50 ? "concentrated" : "spread out" },
                    { label: "Average a department", value: rupeesExact(t.cost / Math.max(t.departments, 1)) },
                  ],
                  link: DEPT_PAGE,
                }}>
                <FigureBody value={countAbbr(t.departments)} lines={[`top five hold ${Math.round(t.dept_top5)}% · ${t.dept_top5 >= 50 ? "concentrated" : "spread out"}`]} />
              </KpiPanel>
              <KpiPanel id="months" page={TITLE} title="Consumption each month" context={`average ${inr(t.avg_month)}`} place={P.months}
                label="Internal consumption cost each month, with its units"
                drawer={{
                  table: <DrawerTable title="Each month" rows={d.timeline} rowKey={(m) => m.month} caption="Consumption by month"
                    columns={[
                      { label: "Month", value: (m) => m.label, text: true },
                      { label: "Cost", value: (m) => rupeesExact(m.cost), raw: (m) => m.cost, unit: "₹" },
                      { label: "Units", value: (m) => num(m.units), raw: (m) => m.units },
                    ]} />,
                  link: UNITS_PAGE,
                }}>
                {d.timeline.length ? (
                  <MonthCombo ariaLabel="Internal consumption cost each month" format={inr}
                    series={[{ key: "cost", label: "Consumption cost", color: MEASURE }]}
                    months={d.timeline.map((m) => ({ key: m.month, label: m.label, values: { cost: m.cost }, detail: `${countAbbr(m.units)} units` }))} />
                ) : <EmptyState title="No consumption in this selection">Onco drugs are dispensed through patient billing, not internal issue: try Counts on Units Consumed.</EmptyState>}
              </KpiPanel>
              <KpiPanel id="categories" page={TITLE} title="By category" place={P.categories} label="Internal consumption cost by material group"
                drawer={{
                  table: <DrawerTable title="Every group" rows={d.categories} rowKey={(c) => c.name} caption="Consumption by material group"
                    columns={[
                      { label: "Group", value: (c) => catName(c.name), text: true },
                      { label: "Cost", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                      { label: "Share", value: (c) => pct1(t.cost ? (c.value / t.cost) * 100 : 0), raw: (c) => (t.cost ? (c.value / t.cost) * 100 : null), unit: "%" },
                    ]} />,
                  link: UNITS_PAGE,
                }}>
                <RankBars ariaLabel="Consumption cost by material group" color={MEASURE} format={inr}
                  rows={cats.map((c) => ({ key: c.name, label: catName(c.name), value: c.value, valueLabel: inr(c.value), color: c.uncat ? PLAIN : undefined }))} />
              </KpiPanel>
              <KpiPanel id="leaders" page={TITLE} title="Largest departments" context={wholeNote ?? "cost-centre codes"} place={P.leaders}
                label="The departments with the largest consumption cost"
                drawer={{
                  table: <DrawerTable title="The largest departments" rows={d.departments} rowKey={(r) => r.code} caption="Consumption by department"
                    columns={[
                      { label: "Cost centre", value: (r) => r.code, text: true },
                      { label: "Hospital", value: (r) => r.hospital ?? "—", text: true },
                      { label: "Cost", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                      { label: "Units", value: (r) => num(r.qty), raw: (r) => r.qty },
                    ]} />,
                  link: DEPT_PAGE,
                }}>
                <RankBars ariaLabel="Consumption cost of the largest departments" color={MEASURE} format={inr}
                  rows={leaders.map((r) => ({ key: r.code, label: r.code, sub: `${r.hospital ?? "—"} · ${countAbbr(r.qty)} units`, value: r.value, valueLabel: inr(r.value) }))} />
              </KpiPanel>
            </>
          );
        }}
      </AnswerPlaces>

      <SimulatedPanel portfolio="consumption" place={P.simulated} page={TITLE} />

      <AnswerPlaces answer={split} what="the billable split" places={[{ place: P.usage, title: "True material usage" }]}>
        {(s) => {
          const b = s.billable ?? {}, nb = s.nonBillable ?? {};
          const total = Number(s.totalUsage ?? 0), bShare = Number(s.billableSharePct ?? 0), nbShare = Number(s.nonBillableSharePct ?? 0);
          const multiple = s.visibilityMultiple;
          return total ? (
            <KpiPanel id="usage" page={TITLE} title="True material usage" context="billed + internal" place={P.usage}
              label={`True material usage ${inr(total)}: ${pct1(bShare)} billed to patients, ${pct1(nbShare)} internal only`}
              drawer={{
                figures: [
                  { label: "Total material usage", value: rupeesExact(total), note: `network-wide${type.type ? ` · ${type.type}` : ""}` },
                  { label: "Billable: patient-billed (IP and OP)", value: rupeesExact(Number(b.revenue ?? 0)), note: `real margin ${inr(Number(b.margin ?? 0))} · ${pct1(Number(b.marginPct ?? 0))}`, color: GOOD },
                  { label: "Billable materials", value: num(Number(b.materials ?? 0)), note: `${num(Number(b.manufacturersNetwork ?? 0))} manufacturers` },
                  { label: "Non-billable: internal only", value: rupeesExact(Number(nb.cost ?? 0)), note: `cost to the hospital, no bill · ${num(Number(nb.materials ?? 0))} materials`, color: LOSS },
                ],
                about: (
                  <p>Internal-consumption KPIs (days on hand, turnover, non-moving) are built only from the {pct1(nbShare)} internal part.
                    {typeof multiple === "number" && multiple > 1 && multiple < 100 ? ` For every ₹1 those formulas see, ₹${multiple.toFixed(1)} of material moves through the hospital.` : ""}{" "}
                    The {pct1(bShare)} billed ({inr(Number(b.revenue ?? 0))} of revenue, {inr(Number(b.margin ?? 0))} of margin) is invisible to them.</p>
                ),
                link: { href: "/kpi/billable-consumption", name: "Billable Split" },
              }}>
              <div className="flex h-full flex-col justify-center gap-3">
                <p className="text-figure text-ink tnum">{inr(total)}</p>
                <PartBar ariaLabel="Material usage, billed against internal only" whole="all material usage, billed and internal"
                  parts={[
                    { key: "billed", label: "Billed", share: bShare, valueLabel: inr(Number(b.revenue ?? 0)), color: GOOD },
                    { key: "internal", label: "Internal only", share: nbShare, valueLabel: inr(Number(nb.cost ?? 0)), color: LOSS },
                  ]} />
              </div>
            </KpiPanel>
          ) : (
            <PanelNotice place={P.usage} title="True material usage">
              <EmptyState title="No material usage in this selection" />
            </PanelNotice>
          );
        }}
      </AnswerPlaces>

      <AnswerPlaces answer={consumables} what="the consumables figures" places={[{ place: P.consumables, title: "Consumables" }]}>
        {(c) => (
          <KpiPanel id="consumables" page={TITLE} title="Consumables" context={`${inr(c.totals.cost)} · ${num(c.totals.departments)} departments`} place={P.consumables}
            label={`Consumables issued to departments: ${inr(c.totals.cost)}, ${countAbbr(c.totals.qty)} units, ${num(c.totals.items)} items`}
            drawer={{
              figures: [
                { label: "Consumables cost", value: rupeesExact(c.totals.cost), note: `${countAbbr(c.totals.qty)} units issued`, color: CONSUMABLES },
                { label: "Departments", value: num(c.totals.departments), note: "cost centres issued to" },
                { label: "Consumable items", value: num(c.totals.items), note: "distinct materials" },
                { label: "Hospitals", value: num(c.totals.hospitals), note: c.scope?.hospital ?? "all hospitals" },
              ],
              about: <p>{c.note}</p>,
              link: DEPT_PAGE,
            }}>
            {c.totals.cost ? (
              <MonthCombo ariaLabel="Consumables cost by month" format={inr}
                series={[{ key: "cost", label: "Consumables cost", color: CONSUMABLES }]}
                months={c.months.map((m) => ({ key: m.key, label: m.label, values: { cost: m.cost }, detail: `${countAbbr(m.qty)} units` }))} />
            ) : <EmptyState title="No consumables were issued to a department here" />}
          </KpiPanel>
        )}
      </AnswerPlaces>
    </LandingShell>
  );
}
