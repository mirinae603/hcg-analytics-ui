// What the Forecasting pages share (v10 slice 4d): where the forecasts come from, and one item's
// forecast rows (GET /forecast/sales-forecast and /forecast/cashflow-forecast, per material) as the
// months a ForecastLine draws.
//
// Pure (no React, relative imports only): tests/dashboard/consumptionForecasting loads it.
import type { KpiSource } from "../ledger/kpiSource";
import type { ForecastPoint } from "../ledger/forecastLine";

/** The forecasts are built from the months of internal usage. */
export const USAGE: KpiSource = { kind: "window", key: "consumption", label: "Usage history" };

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** One row of an item's forecast as the server sends it: the month first in "Posting Date"
 *  ("08-2026"), the real quantity, and the model's figure and range (0 for a month that happened). */
export type ItemRow = {
  "Posting Date": string;
  sales_qty?: number;
  Sales_Quantity_Forecast?: number;
  Lower_Bound_Sales_Quantity_Forecast?: number;
  Upper_Bound_Sales_Quantity_Forecast?: number;
};

/** An item's months: what happened (a quantity above 0), and the months ahead with their range. */
export function itemPoints(rows: ItemRow[]): ForecastPoint[] {
  return rows.map((x, i) => {
    const ahead = Number(x.Sales_Quantity_Forecast) > 0;
    const mo = parseInt(String(x["Posting Date"]).slice(0, 2), 10);
    const qty = Number(x.sales_qty);
    return {
      key: `${i}-${x["Posting Date"]}`,
      label: MONTH_NAMES[(((mo - 1) % 12) + 12) % 12] ?? String(x["Posting Date"]),
      actual: qty > 0 ? qty : null,
      forecast: ahead ? Number(x.Sales_Quantity_Forecast) : null,
      lower: ahead ? Number(x.Lower_Bound_Sales_Quantity_Forecast) : null,
      upper: ahead ? Number(x.Upper_Bound_Sales_Quantity_Forecast) : null,
    };
  });
}

/** The months ahead, each with the running total from the first. */
export function aheadWithTotal(points: ForecastPoint[]): (ForecastPoint & { cumulative: number })[] {
  let run = 0;
  return points.filter((p) => p.forecast != null).map((p) => { run += p.forecast as number; return { ...p, cumulative: run }; });
}

/** A month of an insights timeline (demand, cash flow, the Forecasting overview). */
export type InsightMonth = { month?: string; label?: string; actual: number | null; forecast: number | null; lower: number | null; upper: number | null; is_forecast: boolean };

/** An insights timeline as the chart's months. */
export const pointsOf = (tl: InsightMonth[]): ForecastPoint[] =>
  tl.map((m, i) => ({ key: `${i}-${m.month ?? m.label}`, label: String(m.label ?? m.month), actual: m.actual, forecast: m.forecast, lower: m.lower, upper: m.upper }));

/** An item's expected month (its next month, else a third of its horizon) against its last month,
 *  %; null for a new item (under `newBelow` last month), where a change means nothing. */
export function itemChange(r: { forecast: number; next_mo?: number; last_actual?: number }, newBelow: number): number | null {
  const last = Number(r.last_actual || 0);
  if (last < newBelow) return null;
  return ((Number(r.next_mo || r.forecast / 3) - last) / last) * 100;
}
