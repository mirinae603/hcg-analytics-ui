"use client";
// A registry chart (lib/kpiRegistry ChartCfg) drawn in the ledger set (v10 slice 4d; it replaced
// the ApexCharts drawing on the generic KPI page and the simulated pages):
//   line with "actual" and "forecast" series → ForecastLine (ink actual, coral forecast, dashed ahead);
//   line → the month bars (MonthCombo), one series in coral, several in the series set;
//   bar, donut → ranked bars, each slice with its share of the whole (a donut's sliver hides what a
//                ranked bar shows).
// `onSlice` makes a ranked bar a button that opens what is inside it.
import React from "react";
import type { ChartCfg, Kind } from "@/lib/kpiRegistry";
import { fmt } from "@/lib/kpiFormat";
import { RankBars } from "./bars";
import { MonthCombo } from "./charts";
import { ForecastLine } from "./forecast";
import { seriesCol, FILL } from "./kit";

type Row = Record<string, unknown>;

const valueOf = (r: Row, field: string): number | null => {
  const v = Number(r[field]);
  return r[field] == null || r[field] === "" || !Number.isFinite(v) ? null : v;
};

/** Which drawing a chart config gets. */
export function cfgShape(cfg: ChartCfg): "forecast" | "months" | "ranked" {
  if (cfg.type === "line") {
    const f = cfg.series.map((s) => s.field);
    return f.includes("actual") && f.includes("forecast") ? "forecast" : "months";
  }
  return "ranked";
}

export function CfgChart({ cfg, rows, ariaLabel, onSlice }: {
  cfg: ChartCfg;
  rows: Row[];
  ariaLabel: string;
  /** Opens a slice (by its raw x value and its label). */
  onSlice?: (slice: string, label: string) => void;
}) {
  const kind: Kind = cfg.valueKind ?? "num";
  const format = (v: number) => fmt(v, kind);
  const label = (r: Row) => String(r[cfg.x] ?? "—");
  const shape = cfgShape(cfg);

  if (shape === "forecast") {
    return (
      <ForecastLine ariaLabel={ariaLabel} format={format}
        points={rows.map((r, i) => ({ key: `${i}-${label(r)}`, label: label(r), actual: valueOf(r, "actual"), forecast: valueOf(r, "forecast") }))} />
    );
  }
  if (shape === "months") {
    return (
      <MonthCombo layout="group" ariaLabel={ariaLabel} format={format}
        series={cfg.series.map((s, i) => ({ key: s.field, label: s.label, color: cfg.series.length === 1 ? FILL.coral : seriesCol(i) }))}
        months={rows.map((r, i) => ({ key: `${i}-${label(r)}`, label: label(r), values: Object.fromEntries(cfg.series.map((s) => [s.field, valueOf(r, s.field)])) }))} />
    );
  }
  const field = cfg.series[0]?.field ?? "";
  const total = rows.reduce((s, r) => s + Math.max(0, valueOf(r, field) ?? 0), 0);
  return (
    <RankBars ariaLabel={ariaLabel} color={FILL.coral} format={format}
      rows={rows.map((r) => {
        const v = valueOf(r, field);
        return {
          key: label(r), label: label(r), value: v, valueLabel: v == null ? "—" : format(v),
          aside: cfg.type === "donut" && total && v != null ? `${((v / total) * 100).toFixed(1)}%` : undefined,
          onClick: onSlice ? () => onSlice(String(r[cfg.x] ?? ""), label(r)) : undefined,
        };
      })} />
  );
}
