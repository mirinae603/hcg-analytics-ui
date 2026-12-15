"use client";
// Cash-Flow Forecast: the cash needed to restock over the next months (KpiPage, v10 slice 4d;
// titled as the menu). The budget is the forecast usage × what those items cost.
//   band 1  the budget for the months ahead (hero) · spend month by month: what was spent in ink,
//           the budget in coral, dashed beyond today, with its range
//   band 2  the budget by month with its running total · where the money goes · by category
// then one item's own budget. Answer: GET /forecast/cashflow-insights for the hospital and material
// type chosen. The reliability (a back-test) is said in the (i).
import React from "react";
import { TbWallet } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { ForecastLine } from "@/components/portfolio/ledger/forecast";
import { nextChangePct } from "@/components/portfolio/ledger/forecastLine";
import { MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { SUB_PAGE_NAMES } from "@/lib/appName";
import { catName, inr } from "@/lib/kpiFormat";
import { monthsText } from "@/lib/windows";
import { signedPct } from "@/components/portfolio/procurement/consumption";
import ItemForecast from "./ItemForecast";
import { itemChange, pointsOf, USAGE, type InsightMonth } from "./shared";

const TITLE = SUB_PAGE_NAMES.cashflowForecast;

type Month = InsightMonth & { cumulative?: number | null };
type Insights = {
  totals?: { horizon?: number; total_horizon?: number; avg_month?: number; next_budget?: number; next_lower?: number; next_upper?: number; accuracy?: number };
  timeline?: Month[];
  top_items?: { material?: string; desc: string; group: string; forecast: number; next_mo?: number; last_actual?: number }[];
  by_category?: { group: string; forecast: number }[];
};

/** Under this much spend last month an item is "new": a change against it means nothing. */
const NEW_ITEM_RUPEES = 1000;
const TOP_ITEMS = 6;
const CATEGORIES = 7;

export default function CashflowForecastDetail() {
  const type = useMaterialType("consumption");
  const answer = useKpiAnswer<Insights>("/forecast/cashflow-insights", type.params);
  const t = answer.data?.totals ?? {};
  const horizon = Number(t.horizon ?? 3);
  const history = (answer.data?.timeline ?? []).filter((d) => !d.is_forecast).length;

  const about = (
    <>
      <p>The budget is the forecast cost of what the hospitals will consume: the cash needed to restock. It carries the last {monthsText(history) || "months"} of spend forward, with a best–worst range to hold cash for.</p>
      <p className="mt-2">Reliability{t.accuracy != null ? ` ${Number(t.accuracy).toFixed(0)}%` : ""}: a back-test at category level. Monthly totals and category splits are reliable for planning; for a single item, a guide.</p>
    </>
  );

  return (
    <KpiPage title={TITLE} source={USAGE} type={type} about={about}>
      <KpiBand answer={answer} what="the budget forecast" ariaLabel="The budget, and spend month by month" height={320}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const points = pointsOf(d.timeline ?? []);
          const change = nextChangePct(points);
          return (
            <>
              <KpiPanel id="budget" hero icon={TbWallet} title="Budget" context={`next ${horizon} months`} place={{ col: 1, span: 4, row: 1 }}
                label={`Budget ${inr(Number(t.total_horizon ?? 0))} over ${horizon} months, ${inr(Number(t.avg_month ?? 0))} a month; next month ${inr(Number(t.next_budget ?? 0))}`}
                drawer={{ figures: [
                  { label: `Budget, next ${horizon} months`, value: rupeesExact(Number(t.total_horizon ?? 0)) },
                  { label: "Average month", value: rupeesExact(Number(t.avg_month ?? 0)) },
                  { label: "Next month", value: rupeesExact(Number(t.next_budget ?? 0)), note: change == null ? undefined : `${signedPct(change)} on last month's spend` },
                  { label: "Next month's range", value: `${inr(Number(t.next_lower ?? 0))}–${inr(Number(t.next_upper ?? 0))}` },
                  { label: "Forecast reliability", value: `${Number(t.accuracy ?? 0).toFixed(0)}%`, note: "category-level back-test" },
                ], about }}>
                <FigureBody value={inr(Number(t.total_horizon ?? 0))} lines={[
                  `${inr(Number(t.avg_month ?? 0))} a month on average`,
                  `next month ${inr(Number(t.next_budget ?? 0))}${change == null ? "" : ` · ${signedPct(change)}`}`,
                  `range ${inr(Number(t.next_lower ?? 0))}–${inr(Number(t.next_upper ?? 0))}`,
                ]} />
              </KpiPanel>
              <KpiPanel id="spend" title="Spend month by month" context="spent, then the budget" place={{ col: 5, span: 8, row: 1 }}
                label="Spend each month and the budget for the months ahead, with the best–worst range"
                drawer={{ size: "wide", table: <DrawerTable title="Every month" rows={d.timeline ?? []} rowKey={(m) => String(m.label ?? m.month)} caption="Spend and budget by month"
                  columns={[
                    { label: "Month", value: (m) => String(m.label ?? m.month), text: true },
                    { label: "Spent", value: (m) => (m.actual != null ? rupeesExact(m.actual) : "—"), raw: (m) => m.actual, unit: "₹" },
                    { label: "Budget", value: (m) => (m.forecast != null ? rupeesExact(m.forecast) : "—"), raw: (m) => m.forecast, unit: "₹" },
                    { label: "Low", value: (m) => (m.lower != null ? rupeesExact(m.lower) : "—"), raw: (m) => m.lower, unit: "₹" },
                    { label: "High", value: (m) => (m.upper != null ? rupeesExact(m.upper) : "—"), raw: (m) => m.upper, unit: "₹" },
                  ]} />, about }}>
                <ForecastLine ariaLabel="Spend and budget by month" format={inr} points={points} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the budget's parts" ariaLabel="The budget by month, by item and by category" height={320}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const ahead = (d.timeline ?? []).filter((m) => m.is_forecast).slice(0, horizon);
          const cats = d.by_category ?? [];
          const shown = cats.slice(0, CATEGORIES);
          const other = cats.slice(CATEGORIES).reduce((s, c) => s + c.forecast, 0);
          const total = cats.reduce((s, c) => s + c.forecast, 0);
          return (
            <>
              <KpiPanel id="months" title="Budget by month" context={`${inr(Number(t.total_horizon ?? 0))} in all`} place={{ col: 1, span: 4, row: 1 }}
                label={`The budget each month ahead: ${ahead.map((m) => `${m.label ?? m.month} ${inr(m.forecast ?? 0)}`).join(", ")}`}
                drawer={{ table: <DrawerTable title="Each month ahead" rows={ahead} rowKey={(m) => String(m.label ?? m.month)} caption="Budget by month"
                  columns={[
                    { label: "Month", value: (m) => String(m.label ?? m.month), text: true },
                    { label: "Budget", value: (m) => rupeesExact(m.forecast ?? 0), raw: (m) => m.forecast, unit: "₹" },
                    { label: "Low", value: (m) => rupeesExact(m.lower ?? 0), raw: (m) => m.lower, unit: "₹" },
                    { label: "High", value: (m) => rupeesExact(m.upper ?? 0), raw: (m) => m.upper, unit: "₹" },
                    { label: "By the end of it", value: (m) => rupeesExact(m.cumulative ?? 0), raw: (m) => m.cumulative, unit: "₹" },
                  ]} /> }}>
                <RankBars ariaLabel="Budget each month ahead" color={MEASURE} format={inr}
                  rows={ahead.map((m) => ({ key: String(m.month ?? m.label), label: String(m.label ?? m.month), value: m.forecast, valueLabel: inr(m.forecast ?? 0),
                    sub: `range ${inr(m.lower ?? 0)}–${inr(m.upper ?? 0)}`, aside: `${inr(m.cumulative ?? 0)} by then` }))} />
              </KpiPanel>
              <KpiPanel id="items" title="Where the money goes" context={`next ${horizon} months`} place={{ col: 5, span: 4, row: 1 }}
                label="The items with the largest budget over the months ahead"
                drawer={{ table: <DrawerTable title="The largest budgets" rows={d.top_items ?? []} rowKey={(r) => r.material ?? r.desc} caption="Items by budget"
                  columns={[
                    { label: "Item", value: (r) => r.desc, text: true },
                    { label: "Group", value: (r) => catName(r.group), text: true },
                    { label: `Next ${horizon} months`, value: (r) => rupeesExact(r.forecast), raw: (r) => r.forecast, unit: "₹" },
                    { label: "A month, against last month", value: (r) => { const c = itemChange(r, NEW_ITEM_RUPEES); return c == null ? "new item" : signedPct(Math.max(-999, Math.min(999, c))); }, raw: (r) => itemChange(r, NEW_ITEM_RUPEES), unit: "%" },
                  ]} /> }}>
                <RankBars ariaLabel="Budget of the largest items" color={MEASURE} format={inr}
                  rows={(d.top_items ?? []).slice(0, TOP_ITEMS).map((r) => { const c = itemChange(r, NEW_ITEM_RUPEES); return { key: r.material ?? r.desc, label: r.desc, sub: catName(r.group), value: r.forecast, valueLabel: inr(r.forecast),
                    aside: c == null ? "new item" : `${signedPct(Math.max(-999, Math.min(999, c)))} a month` }; })} />
              </KpiPanel>
              <KpiPanel id="categories" title="Budget by category" context={`share of ${inr(total)}`} place={{ col: 9, span: 4, row: 1 }}
                label="The budget by material group"
                drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.group} caption="Budget by category"
                  columns={[
                    { label: "Category", value: (c) => catName(c.group), text: true },
                    { label: "Budget", value: (c) => rupeesExact(c.forecast), raw: (c) => c.forecast, unit: "₹" },
                    { label: "Share", value: (c) => `${(total ? (c.forecast / total) * 100 : 0).toFixed(0)}%`, raw: (c) => (total ? (c.forecast / total) * 100 : null), unit: "%" },
                  ]} /> }}>
                <RankBars ariaLabel="Budget by category" color={MEASURE} format={inr}
                  rows={[...shown.map((c) => ({ key: c.group, label: catName(c.group), value: c.forecast, color: undefined as string | undefined })), ...(other > 0 ? [{ key: "__other", label: "Other", value: other, color: PLAIN }] : [])]
                    .map((c) => ({ ...c, valueLabel: inr(c.value), aside: `${(total ? (c.value / total) * 100 : 0).toFixed(0)}%` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <ItemForecast title="Cost to restock one item" note="Search any medicine or supply for its own budget." endpoint="/forecast/cashflow-forecast" format={inr} unit="next month" runningTotal />
    </KpiPage>
  );
}
