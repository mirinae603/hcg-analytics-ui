"use client";
// Demand Forecast: how much of each medicine and supply the hospitals will use over the next
// months, with a best–worst range (KpiPage, v10 slice 4d; titled as the menu).
//   band 1  next month against last (hero) · usage month by month: what happened in ink, the
//           forecast in coral, dashed beyond today, with its range
//   band 2  the months ahead · the items to plan for · demand by category
// then one item's own forecast. Answer: GET /forecast/demand-insights for the hospital and material
// type chosen. The reliability (a back-test) is said in the (i): reliable for planning totals, a
// guide for one item.
import React from "react";
import { TbChartLine } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { ForecastLine } from "@/components/portfolio/ledger/forecast";
import { nextChangePct } from "@/components/portfolio/ledger/forecastLine";
import { MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { useMaterialType } from "@/hooks/useMaterialType";
import { SUB_PAGE_NAMES } from "@/lib/appName";
import { catName, countAbbr, num } from "@/lib/kpiFormat";
import { monthsText } from "@/lib/windows";
import { signedPct } from "@/components/portfolio/procurement/consumption";
import ItemForecast from "./ItemForecast";
import { itemChange, pointsOf, USAGE, type InsightMonth as Month } from "./shared";

const TITLE = SUB_PAGE_NAMES.demandForecast;

type TopItem = { material?: string; desc: string; group: string; forecast: number; next_mo?: number; last_actual?: number };
type Insights = {
  totals?: { horizon?: number; next_lower?: number; next_upper?: number; accuracy?: number };
  timeline?: Month[];
  top_items?: TopItem[];
  by_category?: { group: string; forecast: number }[];
};

/** Under this many units last month an item is "new": a change against it means nothing. */
const NEW_ITEM_UNITS = 50;
const TOP_ITEMS = 6;
const CATEGORIES = 6;

export default function DemandForecastDetail() {
  const type = useMaterialType("consumption");
  const answer = useKpiAnswer<Insights>("/forecast/demand-insights", type.params);
  const t = answer.data?.totals ?? {};
  const history = (answer.data?.timeline ?? []).filter((d) => !d.is_forecast).length;
  const horizon = Number(t.horizon ?? 3);

  const about = (
    <>
      <p>Forecasts carry the last {monthsText(history) || "months"} of actual usage forward, with a best–worst range for each month ahead.</p>
      <p className="mt-2">Reliability{t.accuracy != null ? ` ${Number(t.accuracy).toFixed(0)}%` : ""}: the latest past months were each forecast from only the months before them and compared with what was used, at category level. Reliable for planning totals and categories; for a single item, a guide to check with your team.</p>
    </>
  );

  return (
    <KpiPage title={TITLE} source={USAGE} type={type} about={about}>
      <KpiBand answer={answer} what="the demand forecast" ariaLabel="Next month's usage, and usage month by month" height={320}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const points = pointsOf(d.timeline ?? []);
          const change = nextChangePct(points);
          const next = (d.timeline ?? []).find((m) => m.is_forecast);
          return (
            <>
              <KpiPanel id="next" hero icon={TbChartLine} title="Next month" context="expected usage" place={{ col: 1, span: 4, row: 1 }}
                label={`Next month's expected usage is ${change == null ? "not comparable" : `${signedPct(change)} on last month`}; likely ${countAbbr(Number(t.next_lower ?? 0))} to ${countAbbr(Number(t.next_upper ?? 0))} units`}
                drawer={{ figures: [
                  { label: "Next month, expected", value: next?.forecast != null ? num(next.forecast) : "—", note: "units" },
                  { label: "Against last month", value: change == null ? "—" : signedPct(change) },
                  { label: "Likely range", value: `${num(Number(t.next_lower ?? 0))}–${num(Number(t.next_upper ?? 0))}`, note: "units" },
                  { label: "Forecast reliability", value: `${Number(t.accuracy ?? 0).toFixed(0)}%`, note: "category-level back-test" },
                ], about }}>
                <FigureBody value={change == null ? "—" : signedPct(change)} lines={[
                  "next month against last",
                  `likely ${countAbbr(Number(t.next_lower ?? 0))}–${countAbbr(Number(t.next_upper ?? 0))} units`,
                  `${Number(t.accuracy ?? 0).toFixed(0)}% reliable for planning totals`,
                ]} />
              </KpiPanel>
              <KpiPanel id="usage" title="Usage month by month" context={`next ${horizon} months forecast`} place={{ col: 5, span: 8, row: 1 }}
                label="Units used each month and the forecast for the months ahead, with the best–worst range"
                drawer={{ size: "wide", table: <DrawerTable title="Every month" rows={d.timeline ?? []} rowKey={(m) => String(m.label ?? m.month)} caption="Usage and forecast by month"
                  columns={[
                    { label: "Month", value: (m) => String(m.label ?? m.month), text: true },
                    { label: "Actual", value: (m) => (m.actual != null ? num(m.actual) : "—"), raw: (m) => m.actual, unit: "units" },
                    { label: "Forecast", value: (m) => (m.forecast != null ? num(m.forecast) : "—"), raw: (m) => m.forecast, unit: "units" },
                    { label: "Low", value: (m) => (m.lower != null ? num(m.lower) : "—"), raw: (m) => m.lower, unit: "units" },
                    { label: "High", value: (m) => (m.upper != null ? num(m.upper) : "—"), raw: (m) => m.upper, unit: "units" },
                  ]} />, about }}>
                <ForecastLine ariaLabel="Units used and forecast by month" format={countAbbr} points={points} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the months, items and categories" ariaLabel="The months ahead, the items to plan for and demand by category" height={320}
        places={[{ col: 1, span: 3, row: 1 }, { col: 4, span: 5, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const ahead = (d.timeline ?? []).filter((m) => m.is_forecast).slice(0, horizon);
          const items = (d.top_items ?? []).slice(0, TOP_ITEMS);
          const cats = d.by_category ?? [];
          const catTotal = cats.reduce((s, c) => s + c.forecast, 0);
          const shown = cats.slice(0, CATEGORIES);
          const other = cats.slice(CATEGORIES).reduce((s, c) => s + c.forecast, 0);
          const catRows = [...shown.map((c) => ({ key: c.group, label: catName(c.group), value: c.forecast, color: undefined as string | undefined })), ...(other > 0 ? [{ key: "__other", label: "Other", value: other, color: PLAIN }] : [])];
          return (
            <>
              <KpiPanel id="ahead" title="The months ahead" context="units expected" place={{ col: 1, span: 3, row: 1 }}
                label={`Units expected: ${ahead.map((m) => `${m.label ?? m.month} ${num(m.forecast ?? 0)}`).join(", ")}`}
                drawer={{ table: <DrawerTable title="Each month ahead" rows={ahead} rowKey={(m) => String(m.label ?? m.month)} caption="Units expected by month"
                  columns={[
                    { label: "Month", value: (m) => String(m.label ?? m.month), text: true },
                    { label: "Expected", value: (m) => num(m.forecast ?? 0), raw: (m) => m.forecast, unit: "units" },
                    { label: "Range", value: (m) => `${num(m.lower ?? 0)}–${num(m.upper ?? 0)}`, text: true },
                  ]} /> }}>
                <RankBars ariaLabel="Units expected each month ahead" color={MEASURE} format={countAbbr}
                  rows={ahead.map((m) => ({ key: String(m.month ?? m.label), label: String(m.label ?? m.month), value: m.forecast, valueLabel: countAbbr(m.forecast ?? 0),
                    aside: `range ${countAbbr(m.lower ?? 0)}–${countAbbr(m.upper ?? 0)}` }))} />
              </KpiPanel>
              <KpiPanel id="items" title="Items to plan for" context={`next ${horizon} months`} place={{ col: 4, span: 5, row: 1 }}
                label="The items with the most units expected over the months ahead"
                drawer={{ table: <DrawerTable title="The items to plan for" rows={d.top_items ?? []} rowKey={(r) => r.material ?? r.desc} caption="Items by units expected"
                  columns={[
                    { label: "Item", value: (r) => r.desc, text: true },
                    { label: "Group", value: (r) => catName(r.group), text: true },
                    { label: `Next ${horizon} months`, value: (r) => num(r.forecast), raw: (r) => r.forecast, unit: "units" },
                    { label: "A month, against last month", value: (r) => { const c = itemChange(r, NEW_ITEM_UNITS); return c == null ? "new item" : signedPct(Math.max(-999, Math.min(999, c))); }, raw: (r) => itemChange(r, NEW_ITEM_UNITS), unit: "%" },
                  ]} /> }}>
                <RankBars ariaLabel="Units expected of the items to plan for" color={MEASURE} format={countAbbr}
                  rows={items.map((r) => { const c = itemChange(r, NEW_ITEM_UNITS); return { key: r.material ?? r.desc, label: r.desc, sub: catName(r.group), value: r.forecast, valueLabel: countAbbr(r.forecast),
                    aside: c == null ? "new item" : `${signedPct(Math.max(-999, Math.min(999, c)))} a month` }; })} />
              </KpiPanel>
              <KpiPanel id="categories" title="Demand by category" context="share of the forecast" place={{ col: 9, span: 4, row: 1 }}
                label="Units expected by material group"
                drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.group} caption="Units expected by category"
                  columns={[
                    { label: "Category", value: (c) => catName(c.group), text: true },
                    { label: "Expected", value: (c) => num(c.forecast), raw: (c) => c.forecast, unit: "units" },
                    { label: "Share", value: (c) => `${(catTotal ? (c.forecast / catTotal) * 100 : 0).toFixed(0)}%`, raw: (c) => (catTotal ? (c.forecast / catTotal) * 100 : null), unit: "%" },
                  ]} /> }}>
                <RankBars ariaLabel="Units expected by category" color={MEASURE} format={countAbbr}
                  rows={catRows.map((c) => ({ key: c.key, label: c.label, value: c.value, valueLabel: countAbbr(c.value), color: c.color,
                    aside: `${(catTotal ? (c.value / catTotal) * 100 : 0).toFixed(0)}%` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <ItemForecast title="One item's forecast" note="Search any medicine or supply for its own usage forecast." endpoint="/forecast/sales-forecast" format={countAbbr} unit="units next month" />
    </KpiPage>
  );
}
