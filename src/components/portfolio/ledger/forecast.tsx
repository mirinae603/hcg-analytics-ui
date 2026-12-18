"use client";
// ForecastLine: forecast against actual, month by month (v10 slice 4d; the forecast pages' and the
// Forecasting landing's chart). Ink for what happened, the coral edge for the model (a line is
// drawn in its family's edge: The Edge Rule), dashed beyond today, and the best–worst range of the
// months ahead as a band in the coral ramp's first step. The axis starts at zero, so
// a flat forecast reads as flat. The month under the pointer is read in the panel's header (or
// under the chart outside a panel); the layout is ./forecastLine.
import React, { useId } from "react";
import { CARD, INK, RULE, SUB, GRIDLINE, tint, useSlots, EDGE, RAMPS } from "./kit";
import { Legend, type LegendItem } from "./legend";
import { useWidth } from "./minis";
import { usePanel, usePanelLegend, usePanelReadout } from "./panel";
import { niceCeil, niceMax, textW } from "./scale";
import { forecastLayout, type ForecastPoint, type LinePoint } from "./forecastLine";

export type { ForecastPoint };

const TICK_FS = 11;
const MONTH_FS = 11;
const DOT_R = 3;
const BAND = RAMPS.coral[0];
const MODEL = EDGE.coral;

export const FORECAST_LEGEND: LegendItem[] = [
  { key: "actual", label: "Actual", color: INK, shape: "line" },
  { key: "forecast", label: "Forecast", color: MODEL, shape: "dashed" },
  { key: "range", label: "Best–worst range", color: BAND },
];

export function ForecastLine({ points, format, ariaLabel, height = 280 }: {
  points: ForecastPoint[];
  /** Prints a value on the axis, in the readout and in the accessible name. */
  format: (v: number) => string;
  ariaLabel: string;
  /** Outside a panel; a panel's chart takes the body's height. */
  height?: number;
}) {
  const panel = usePanel();
  const uid = useId().replace(/:/g, "");
  const [ref, measured] = useWidth<HTMLDivElement>(640);
  const W = Math.max(120, panel ? panel.size.w : measured);
  const H = Math.max(80, panel ? panel.size.h : height);
  const n = Math.max(points.length, 1);
  const L = forecastLayout(points);
  const hasRange = L.band.length > 0;
  const legend = hasRange ? FORECAST_LEGEND : FORECAST_LEGEND.filter((l) => l.key !== "range");
  const inPanel = usePanelLegend(points.length ? legend : null);

  const top = (panel ? niceCeil : niceMax)(Math.max(L.max, 0)) || 1;
  const ticks = [0, top / 2, top];
  const PL = Math.ceil(Math.max(...ticks.map((t) => textW(format(t), TICK_FS)))) + 12;
  const PR = 8, PT = 14, PB = 20;
  const slotW = Math.max(1, (W - PL - PR) / n);
  const PH = Math.max(1, H - PT - PB);
  const X = (i: number) => PL + i * slotW + slotW / 2;
  const Y = (v: number) => PT + ((top - v) / top) * PH;
  const labelW = Math.max(0, ...points.map((p) => textW(p.label, MONTH_FS)));
  const stride = labelW + 6 > slotW ? Math.ceil((labelW + 6) / slotW) : 1;
  const { hi, onMove, onLeave } = useSlots(W, PL, slotW, n);

  const path = (run: LinePoint[]) => run.map((p, k) => `${k ? "L" : "M"}${X(p.i).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  const band = hasRange
    ? `${L.band.map((b, k) => `${k ? "L" : "M"}${X(b.i).toFixed(1)},${Y(b.hi).toFixed(1)}`).join("")}${[...L.band].reverse().map((b) => `L${X(b.i).toFixed(1)},${Y(b.lo).toFixed(1)}`).join("")}Z`
    : "";

  const said = (p: ForecastPoint) => {
    if (p.actual != null) return `${p.label} actual ${format(p.actual)}${p.forecast != null ? `, model ${format(p.forecast)}` : ""}`;
    if (p.forecast == null) return `${p.label} no figure`;
    const range = p.lower != null && p.upper != null ? ` (range ${format(p.lower)} to ${format(p.upper)})` : "";
    return `${p.label} forecast ${format(p.forecast)}${range}`;
  };
  const a = hi != null ? points[hi] : null;
  usePanelReadout(a ? a.key : null, () => (a ? <span className="tnum">{said(a)}</span> : null));
  const name = `${ariaLabel}: ${points.map(said).join("; ")}`;
  const todayX = L.today >= 0 && L.today < points.length - 1 ? PL + (L.today + 1) * slotW : null;

  return (
    <div ref={ref}>
      {!inPanel && points.length > 0 && <div className="mb-2"><Legend items={legend} /></div>}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={name} style={{ display: "block", overflow: "visible" }}
        onMouseMove={onMove} onMouseLeave={onLeave}>
        <g aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line shapeRendering="crispEdges" x1={PL} x2={W - PR} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? RULE : GRIDLINE} strokeWidth={1} />
              <text x={PL - 6} y={Y(t) + 3.5} textAnchor="end" style={{ fontSize: TICK_FS, fill: SUB }} className="tnum">{format(t)}</text>
            </g>
          ))}
          {todayX != null && (
            <g>
              <line shapeRendering="crispEdges" x1={todayX} x2={todayX} y1={PT - 6} y2={PT + PH} stroke={SUB} strokeWidth={1} strokeDasharray="2 3" />
              <text x={todayX + 4} y={PT - 2} style={{ fontSize: TICK_FS, fill: SUB }}>Forecast</text>
            </g>
          )}
          {band && <path d={band} fill={BAND} />}
          {L.fitted.map((r) => <path key={`f-${uid}-${r[0].i}`} d={path(r)} fill="none" stroke={MODEL} strokeWidth={1.6} strokeLinejoin="miter" strokeLinecap="butt" />)}
          {L.ahead.length > 1 && <path d={path(L.ahead)} fill="none" stroke={MODEL} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="miter" strokeLinecap="butt" />}
          {L.actual.map((r) => <path key={`a-${uid}-${r[0].i}`} d={path(r)} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="miter" strokeLinecap="butt" />)}
          {L.actual.flat().map((p) => <circle key={`ad-${p.i}`} cx={X(p.i)} cy={Y(p.v)} r={DOT_R} fill={INK} stroke={CARD} strokeWidth={1.2} />)}
          {L.ahead.filter((p) => p.i !== L.today).map((p) => <circle key={`fd-${p.i}`} cx={X(p.i)} cy={Y(p.v)} r={DOT_R} fill={CARD} stroke={MODEL} strokeWidth={1.6} />)}
          {a && hi != null && <line shapeRendering="crispEdges" x1={X(hi)} x2={X(hi)} y1={PT} y2={PT + PH} stroke={tint(INK, 0.3)} strokeWidth={1} />}
          {points.map((p, i) => ((points.length - 1 - i) % stride === 0 ? (
            <text key={p.key} x={X(i)} y={H - 4} textAnchor="middle" style={{ fontSize: MONTH_FS, fill: hi === i ? INK : SUB, fontWeight: hi === i ? 600 : 400 }}>{p.label}</text>
          ) : null))}
        </g>
      </svg>
      {!panel && (
        <p aria-hidden="true" className="mt-1 h-5 truncate text-meta text-sub tnum">{a ? said(a) : "Point at a month for its figures"}</p>
      )}
    </div>
  );
}
