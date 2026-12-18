"use client";
// Forecasting: what to order, what is running low and the budget ahead, on one screen of charts
// (LandingShell, titled as the menu). Each panel opens its drawer, which ends on the forecast page
// that shows it in full; the menu lists all three.
//   r1      the whole requisition (hero) · items at risk of running out · next month's expected
//           use · the simulated seasonal forecast
//   r2      expected usage: what happened in ink, the forecast in coral, dashed beyond today · the
//           money to restock each month ahead
//   r3      the queue by priority band · the most urgent lines · the stock radar · slow-moving stock
// Answer: GET /portfolio/forecasting/overview for the hospital and material type chosen (every
// figure moves with the type except the reliability, a category-level back-test).
import React from "react";
import { TbShoppingCartPlus } from "react-icons/tb";
import LandingShell from "@/components/hcg/LandingShell";
import { hospitalWords } from "@/components/hcg/HospitalChip";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { ForecastLine } from "@/components/portfolio/ledger/forecast";
import { nextChangePct } from "@/components/portfolio/ledger/forecastLine";
import { LOSS, MEASURE, PLAIN, URGENCY } from "@/components/portfolio/analyticsColors";
import { AnswerPlaces, DrawerTable, FigureBody, KpiPanel, SimulatedPanel, usePlant } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import type { Place } from "@/components/portfolio/ledger/onescreen";
import { BAND_COL, cover } from "@/components/portfolio/forecast/replenish";
import { pointsOf, type InsightMonth } from "@/components/portfolio/forecast/shared";
import { useRegion } from "@/context/RegionContext";
import { useFetchState } from "@/hooks/useFetchState";
import { useMaterialType } from "@/hooks/useMaterialType";
import { PAGE_NAMES, SUB_PAGE_NAMES } from "@/lib/appName";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { monthLabel, monthsText } from "@/lib/windows";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { pct1, signedPct } from "./consumption";

const TITLE = PAGE_NAMES.forecasting;

type Overview = {
  totals: { accuracy?: number; next_demand?: number; replen_qty?: number; cashflow_next?: number; cashflow_last_actual?: number; value_disclosure?: string };
  timeline: InsightMonth[];
  cashflow: { month: string; forecast: number }[];
  radar: { status: string; count: number }[];
  aging: { status: string; count: number }[];
  reorder: { reorder_lines?: number; reorder_skus_all?: number; out_of_stock_lines?: number; priced_share_pct?: number; reorder_value_priced?: number };
  priority: { band: number; label: string; desc?: string; lines: number; skus: number }[];
  priority_queue: { priority_band: number; priority_label: string; material: string; desc: string; group: string; plant: string; reorder_qty: number; reorder_value: number; cover?: number }[];
  cards?: Record<string, { value?: number; kind?: string }>;
};

const ROWS = "clamp(150px, 24%, 200px) minmax(0, 1fr) minmax(0, 1fr)";
const P = {
  order: { col: 1, span: 3, row: 1, minH: 170 } as Place,
  risk: { col: 4, span: 3, row: 1, minH: 170 } as Place,
  demand: { col: 7, span: 3, row: 1, minH: 170 } as Place,
  simulated: { col: 10, span: 3, row: 1, minH: 170 } as Place,
  forecast: { col: 1, span: 8, row: 2, minH: 240 } as Place,
  cash: { col: 9, span: 4, row: 2, minH: 240 } as Place,
  bands: { col: 1, span: 3, row: 3, minH: 240 } as Place,
  queue: { col: 4, span: 3, row: 3, minH: 240 } as Place,
  radar: { col: 7, span: 3, row: 3, minH: 240 } as Place,
  slow: { col: 10, span: 3, row: 3, minH: 240 } as Place,
};
const DEMAND = { href: "/salesQuantityForecast", name: SUB_PAGE_NAMES.demandForecast };
const CASHFLOW = { href: "/cashFlowForecast", name: SUB_PAGE_NAMES.cashflowForecast };
const REPLENISH = { href: "/stockReplenishmentForecast", name: SUB_PAGE_NAMES.replenishment };
/** The stock radar as on Replenishment & Aging Risk: out of stock is the most pressing. */
const RADAR_COL = (s: string) => (s === "Healthy" ? URGENCY.fine : s.includes("Out") ? URGENCY.now : URGENCY.watch);

export default function ForecastingOverview() {
  const { selectedRegion } = useRegion();
  const plant = usePlant();
  const type = useMaterialType("reorder");
  const overview = useFetchState<Overview>(`${DASHBOARD_API_BASE_URL}/portfolio/forecasting/overview?${new URLSearchParams({ Plant: plant, ...type.params })}`);
  const history = (overview.data?.timeline ?? []).filter((d) => !d.is_forecast).length;
  const accuracy = overview.data?.totals.accuracy;

  const about = (
    <>
      <p>What to order, what is running low and the budget you will need, for the hospital and material type chosen. Each chart opens its details and the forecast page that shows it in full.</p>
      <ul className="mt-2 list-disc pl-4">
        <li>Forecasts carry the last {monthsText(history) || "months"} of actual usage forward; the range is the best and worst case to plan for.</li>
        <li>Reliability{accuracy != null ? ` ${Number(accuracy).toFixed(0)}%` : ""}: the latest past months were each forecast from only the months before them, at category level (it does not move with the type). Reliable for planning totals; for one product, a guide.</li>
        <li>The stock radar measures differently from the order list, so its count will not match the requisition.</li>
      </ul>
    </>
  );
  const cnt = (name: string, list: { status: string; count: number }[]) => Number(list.find((x) => x.status.includes(name))?.count ?? 0);

  return (
    <LandingShell title={TITLE} about={about} sources={[history ? `Usage history, ${monthsText(history)}` : null]}
      filters={{ controls: [type.control], words: type.words, onReset: type.reset }}
      grid={{ ariaLabel: `${TITLE}, ${hospitalWords(selectedRegion)}`, rows: ROWS }}>
      <AnswerPlaces answer={overview} what="the forecasting overview"
        places={[
          { place: P.order, title: "To order" }, { place: P.risk, title: "At risk of running out" }, { place: P.demand, title: "Use next month" },
          { place: P.forecast, title: "Expected usage" }, { place: P.cash, title: "Money to restock" },
          { place: P.bands, title: "By priority band" }, { place: P.queue, title: "Order these first" }, { place: P.radar, title: "Stock radar" }, { place: P.slow, title: "Slow-moving stock" },
        ]}>
        {(d) => {
          const t = d.totals, r = d.reorder;
          const lines = Number(r.reorder_lines ?? 0), out = Number(r.out_of_stock_lines ?? 0);
          const points = pointsOf(d.timeline);
          const demandChange = nextChangePct(points);
          const atRisk = cnt("Out", d.radar);
          const radarAll = d.radar.reduce((s, x) => s + x.count, 0);
          const queue = d.priority_queue.slice(0, 7);
          const queueBands = new Set(queue.map((q) => q.priority_band)).size;
          const cfNext = Number(t.cashflow_next ?? 0), cfLast = Number(t.cashflow_last_actual ?? 0);
          const cfChange = cfLast > 0 && cfNext ? ((cfNext - cfLast) / cfLast) * 100 : null;
          const card = (k: string) => d.cards?.[k]?.value;
          const rising = cnt("Rising", d.aging), agingAll = d.aging.reduce((s, x) => s + x.count, 0);
          return (
            <>
              <KpiPanel id="order" hero icon={TbShoppingCartPlus} page={TITLE} title="To order" context="the full requisition" place={P.order}
                label={`${num(lines)} lines to order; ${num(out)} have already run out`}
                drawer={{
                  figures: [
                    { label: "Lines to order", value: num(lines), note: "a product at a hospital that needs an order" },
                    { label: "Distinct products", value: num(Number(r.reorder_skus_all ?? 0)) },
                    { label: "Already run out", value: num(out), note: `${pct1(lines ? (out / lines) * 100 : 0)} of the lines` },
                    { label: "Priced", value: `${Number(r.priced_share_pct ?? 0).toFixed(0)}% of the lines`, note: `${inr(Number(r.reorder_value_priced ?? 0))} on the priced lines` },
                    ...(card("stock-replenishment") != null ? [{ label: "Replenishment KPI", value: num(Number(card("stock-replenishment"))) }] : []),
                  ],
                  link: REPLENISH,
                }}>
                <FigureBody value={num(lines)} lines={[`${countAbbr(out)} already run out`, `priced for ${Number(r.priced_share_pct ?? 0).toFixed(0)}% · ${inr(Number(r.reorder_value_priced ?? 0))}`]} />
              </KpiPanel>
              <KpiPanel id="risk" page={TITLE} title="At risk of running out" context="stock radar" place={P.risk}
                label={`${num(atRisk)} items at risk of running out, counted by the stock radar`}
                drawer={{
                  figures: [{ label: "At risk of running out", value: num(atRisk), note: "the stock radar measures differently from the order list, so the two differ" }],
                  link: REPLENISH,
                }}>
                <FigureBody value={num(atRisk)} lines={[`items · ${pct1(radarAll ? (atRisk / radarAll) * 100 : 0)} of ${countAbbr(radarAll)} on the radar`]} />
              </KpiPanel>
              <KpiPanel id="demand" page={TITLE} title="Use next month" place={P.demand}
                label={`${num(Number(t.next_demand ?? 0))} units expected next month${demandChange == null ? "" : `, ${signedPct(demandChange)} on last month`}`}
                drawer={{
                  figures: [
                    { label: "Units expected next month", value: num(Number(t.next_demand ?? 0)) },
                    { label: "Against last month", value: demandChange == null ? "—" : signedPct(demandChange) },
                    ...(card("expected-demand") != null ? [{ label: "Expected demand KPI", value: num(Number(card("expected-demand"))) }] : []),
                  ],
                  link: DEMAND,
                }}>
                <FigureBody value={countAbbr(Number(t.next_demand ?? 0))} lines={[`units${demandChange == null ? "" : ` · ${signedPct(demandChange)} on last month`}`]} />
              </KpiPanel>
              <KpiPanel id="forecast" page={TITLE} title="Expected usage" context={accuracy != null ? `${Number(accuracy).toFixed(0)}% reliable for planning` : undefined} place={P.forecast}
                label="Units used each month and the forecast for the next three, with the best–worst range"
                drawer={{
                  table: <DrawerTable title="Every month" rows={d.timeline} rowKey={(m) => String(m.label ?? m.month)} caption="Usage and forecast by month"
                    columns={[
                      { label: "Month", value: (m) => String(m.label ?? m.month), text: true },
                      { label: "Actual", value: (m) => (m.actual != null ? num(m.actual) : "—"), raw: (m) => m.actual, unit: "units" },
                      { label: "Forecast", value: (m) => (m.forecast != null ? num(m.forecast) : "—"), raw: (m) => m.forecast, unit: "units" },
                      { label: "Low", value: (m) => (m.lower != null ? num(m.lower) : "—"), raw: (m) => m.lower, unit: "units" },
                      { label: "High", value: (m) => (m.upper != null ? num(m.upper) : "—"), raw: (m) => m.upper, unit: "units" },
                    ]} />,
                  link: DEMAND,
                }}>
                <ForecastLine ariaLabel="Units used and forecast by month" format={countAbbr} points={points} />
              </KpiPanel>
              <KpiPanel id="cash" page={TITLE} title="Money to restock" context={cfChange == null ? undefined : `${signedPct(cfChange)} on last month`} place={P.cash}
                label={`Money to restock next month ${inr(cfNext)}; last month cost ${inr(cfLast)}`}
                drawer={{
                  figures: [
                    { label: "Next month", value: rupeesExact(cfNext), note: cfChange == null ? undefined : `${signedPct(cfChange)} on last month's actual spend` },
                    { label: "Last month, actual", value: rupeesExact(cfLast) },
                    ...(card("cash-flow-forecast") != null ? [{ label: "Cash-flow KPI", value: rupeesExact(Number(card("cash-flow-forecast"))) }] : []),
                  ],
                  table: <DrawerTable title="Each month ahead" rows={d.cashflow} rowKey={(m) => m.month} caption="Money to restock by month"
                    columns={[{ label: "Month", value: (m) => m.month, text: true }, { label: "Budget", value: (m) => rupeesExact(m.forecast), raw: (m) => m.forecast, unit: "₹" }]} />,
                  link: CASHFLOW,
                }}>
                <RankBars ariaLabel="Money to restock each month ahead" color={MEASURE} format={inr}
                  rows={d.cashflow.map((m) => ({ key: m.month, label: monthLabel(m.month), value: m.forecast, valueLabel: inr(m.forecast) }))} />
              </KpiPanel>
              <KpiPanel id="bands" page={TITLE} title="By priority band" place={P.bands} label="Lines to order in each priority band"
                drawer={{
                  table: <DrawerTable title="Every band" rows={d.priority} rowKey={(b) => String(b.band)} caption="Reorder lines by priority band"
                    columns={[
                      { label: "Band", value: (b) => `${b.band} · ${b.band === 1 ? "Already run out" : b.label}`, text: true },
                      { label: "Lines", value: (b) => num(b.lines), raw: (b) => b.lines },
                      { label: "Share", value: (b) => pct1(lines ? (b.lines / lines) * 100 : 0), raw: (b) => (lines ? (b.lines / lines) * 100 : null), unit: "%" },
                      { label: "Items", value: (b) => num(b.skus), raw: (b) => b.skus },
                    ]} />,
                  about: <p>Each product is counted once per hospital, because each hospital orders its own.{t.value_disclosure ? ` ${t.value_disclosure}.` : ""}</p>,
                  link: REPLENISH,
                }}>
                <RankBars ariaLabel="Lines to order by priority band" color={LOSS} format={countAbbr}
                  rows={d.priority.map((b) => ({ key: String(b.band), label: b.band === 1 ? "Out of stock" : b.label, value: b.lines, valueLabel: num(b.lines), color: BAND_COL[b.band],
                    aside: pct1(lines ? (b.lines / lines) * 100 : 0) }))} />
              </KpiPanel>
              <KpiPanel id="queue" page={TITLE} title="Order these first" context="closest to running out" place={P.queue} label="The reorder lines closest to running out"
                drawer={{
                  table: <DrawerTable title="The most urgent lines" rows={d.priority_queue} rowKey={(q) => `${q.material}-${q.plant}`} caption="Priority reorder lines"
                    columns={[
                      { label: "Item", value: (q) => q.desc, text: true },
                      { label: "Hospital", value: (q) => q.plant, text: true },
                      { label: "Band", value: (q) => q.priority_label, text: true },
                      { label: "To order", value: (q) => num(q.reorder_qty), raw: (q) => q.reorder_qty, unit: "units" },
                      { label: "Value", value: (q) => (q.reorder_value > 0 ? rupeesExact(q.reorder_value) : "no price"), raw: (q) => (q.reorder_value > 0 ? q.reorder_value : null), unit: "₹" },
                    ]} />,
                  link: REPLENISH,
                }}>
                {/* Each row wears its band's colour only when the rows span more than one band: one
                    band for all says nothing a row's colour needs to (the drawer names it). */}
                <RankBars ariaLabel="Units to order of the most urgent lines" color={LOSS} format={countAbbr}
                  rows={queue.map((q) => ({ key: `${q.material}-${q.plant}`, label: q.desc, sub: `${q.plant} · ${catName(q.group)}${q.cover != null ? ` · ${cover(q.cover)}` : ""}`,
                    value: q.reorder_qty, valueLabel: num(q.reorder_qty), color: queueBands > 1 ? BAND_COL[q.priority_band] : undefined }))} />
              </KpiPanel>
              <KpiPanel id="radar" page={TITLE} title="Stock radar" context={`${num(radarAll)} items`} place={P.radar} label="Items by stock-radar status"
                drawer={{
                  figures: [
                    { label: "Need restocking", value: num(atRisk), note: `${pct1(radarAll ? (atRisk / radarAll) * 100 : 0)} of ${num(radarAll)}` },
                    { label: "Units to order, every item added up", value: num(Number(t.replen_qty ?? 0)) },
                    { label: "Items whose stock is not moving", value: num(rising) },
                    { label: "Units expected next month", value: num(Number(t.next_demand ?? 0)) },
                  ],
                  link: REPLENISH,
                }}>
                <RankBars ariaLabel="Items by stock-radar status" color={PLAIN} format={countAbbr}
                  rows={d.radar.map((x) => ({ key: x.status, label: x.status, value: x.count, valueLabel: num(x.count), color: RADAR_COL(x.status),
                    aside: pct1(radarAll ? (x.count / radarAll) * 100 : 0) }))} />
              </KpiPanel>
              <KpiPanel id="slow" page={TITLE} title="Slow-moving stock" context="next 90 days" place={P.slow}
                label={`${num(rising)} of ${num(agingAll)} items rising in aging risk over the next 90 days`}
                drawer={{
                  table: <DrawerTable title="The 90-day outlook" rows={d.aging} rowKey={(x) => x.status} caption="Items by aging outlook"
                    columns={[{ label: "Outlook", value: (x) => x.status, text: true }, { label: "Items", value: (x) => num(x.count), raw: (x) => x.count },
                      { label: "Share", value: (x) => pct1(agingAll ? (x.count / agingAll) * 100 : 0), raw: (x) => (agingAll ? (x.count / agingAll) * 100 : null), unit: "%" }]} />,
                  link: REPLENISH,
                }}>
                <RankBars ariaLabel="Items by 90-day aging outlook" color={URGENCY.fine} format={countAbbr}
                  rows={d.aging.map((x) => ({ key: x.status, label: x.status, value: x.count, valueLabel: num(x.count), color: x.status === "Rising" ? URGENCY.watch : URGENCY.fine,
                    aside: pct1(agingAll ? (x.count / agingAll) * 100 : 0) }))} />
              </KpiPanel>
            </>
          );
        }}
      </AnswerPlaces>

      <SimulatedPanel portfolio="forecasting" place={P.simulated} page={TITLE} />
    </LandingShell>
  );
}
