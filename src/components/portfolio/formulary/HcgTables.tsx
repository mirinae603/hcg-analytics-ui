"use client";
// Formulary Compliance — what the Overview's compliance and consumption panels share:
//   • the compliance months from trend[] (complianceMonths), and the "HCG view" chart of the
//     compliance drawer's Trend tab: HCG's MIS chart on the kit's month chart (HcgChart),
//   • the consumption rows by segment and by payer, in their fixed order.
//
// Every figure here is ours, recomputed from the HIS sales lines for the months the app has
// data for. On the quantity view the chart carries units sold instead of rupees, and the budget
// bars are left out (a units figure is never set against HCG's drug-cost budget).
import React, { useState } from "react";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { F_COL, OOF_COL, Pills } from "./parts";
import type { Measure } from "./measure";
import {
  effectiveMethod, fyOf, inRatioOf, monthLabel,
  type ConsumptionRow, type Filters, type Meta, type Overview as OverviewData, type PayerRow,
} from "./api";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const whole = (v: number | null | undefined) => (isNum(v) ? `${Math.round(v)}%` : "—");

// ─────────────────────────────────────────────────────────────────────────────
// The compliance months, from trend[]
// ─────────────────────────────────────────────────────────────────────────────
export type CompMonth = {
  period: string; label: string; fy: string;
  budget: number | null;
  actual: number | null;
  method: string;
  formulary: number | null; inRatio: number | null; nonFormulary: number | null;
  selected: boolean;
};

export function complianceMonths(d: OverviewData, meta: Meta, filters: Filters): CompMonth[] {
  // Each month's own budget; an API that sends none falls back to the default target.
  const fallback = meta.target_pct ?? null;
  const sel = new Set(d.scope?.months || []);
  const method = effectiveMethod(filters);
  return (d.trend || [])
    .map((r) => ({
      period: r.period, label: r.label || monthLabel(meta, r.period), fy: fyOf(r.period),
      budget: r.budget_pct === undefined ? fallback : r.budget_pct, actual: r.compliance_pct, method,
      formulary: r.formulary, inRatio: inRatioOf(r), nonFormulary: r.non_formulary,
      selected: sel.has(r.period),
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/** The financial years present, oldest first, and the one to open on: the latest year with a
 *  compliance figure (HCG's chart is always the current FY to date). */
function useFy(months: CompMonth[]) {
  const fys = Array.from(new Set(months.map((m) => m.fy)));
  const withFigure = months.filter((m) => m.actual != null);
  const def = withFigure.length ? withFigure[withFigure.length - 1].fy : fys[fys.length - 1];
  const [fy, setFy] = useState<string | null>(null);
  const cur = fy && fys.includes(fy) ? fy : def;
  return { fys, cur, setFy };
}

function FyPills({ fys, cur, onChange }: { fys: string[]; cur: string | undefined; onChange: (v: string) => void }) {
  if (fys.length < 2 || !cur) return null;
  return <Pills value={cur} onChange={onChange} options={fys.map((f) => ({ key: f, label: f }))} />;
}

const methodWord = (m: string) => (m === "mean" ? "mean of onco & non-onco" : m === "pooled" ? "pooled" : m);

// ─────────────────────────────────────────────────────────────────────────────
// HCG VIEW — HCG's MIS chart on the kit's month chart: each month's spend in the ratio as a bar
// (formulary, then out of formulary on top), the compliance % riding the bar tops, the budget named
// with the line, the selected months shaded
// ─────────────────────────────────────────────────────────────────────────────
export function HcgChart({ months, m }: { months: CompMonth[]; m: Measure }) {
  const { fys, cur, setFy } = useFy(months);
  const rows = months.filter((r) => r.fy === cur);
  // One budget for the year is named beside the line; a year whose months differ names none (each
  // month's is in the drawer's Method). No month carries a budget on quantity.
  const budgets = Array.from(new Set(rows.map((r) => r.budget).filter(isNum)));
  const target = m.budgetJudged && budgets.length === 1 ? { value: budgets[0], label: `budget ${whole(budgets[0])}`, axis: "line" as const } : null;
  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2 flex-wrap">
        <p className="text-meta text-sub">Bars: the spend in the ratio{m.units ? ", units sold" : ""}. Line: compliance ({methodWord(rows[0]?.method ?? "pooled")}){m.units ? "; no budget on quantity" : ""}.</p>
        <FyPills fys={fys} cur={cur} onChange={setFy} />
      </div>
      <MonthCombo ariaLabel={`Formulary compliance by month in ${cur ?? "the year"}, as in HCG's MIS chart: the spend in the ratio as bars, compliance as the line on their tops`}
        series={[{ key: "f", label: "Formulary", color: F_COL }, { key: "b", label: "Out of formulary", color: OOF_COL }]}
        months={rows.map((r) => ({
          key: r.period, label: r.label, selected: r.selected, pct: r.actual,
          values: { f: r.formulary, b: isNum(r.inRatio) && isNum(r.formulary) ? r.inRatio - r.formulary : null },
          detail: <>{m.budgetJudged && isNum(r.budget) ? <>budget <b>{whole(r.budget)}</b> · </> : null}in the ratio <b>{m.short(r.inRatio)}</b> · non formulary {m.short(r.nonFormulary)} (outside it)</>,
        }))}
        format={m.short} line={{ label: "Compliance", decimals: 2 }} target={target} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// The consumption rows, by segment and by payer
// ─────────────────────────────────────────────────────────────────────────────
export const SEG_LABEL: Record<string, string> = { onco: "Onco", "non-onco": "Non-onco", all: "Total" };
const SEG_ORDER: Record<string, number> = { onco: 0, "non-onco": 1, all: 2 };

/** The consumption rows in a fixed order (onco, non-onco, total); none from an older API. */
export function consumptionRows(d: OverviewData): ConsumptionRow[] {
  return [...(d.consumption?.rows ?? [])].sort((a, b) => (SEG_ORDER[a.segment] ?? 9) - (SEG_ORDER[b.segment] ?? 9));
}

/** What the consumption figures cover, as the API words it. */
export const consumptionScope = (d: OverviewData) =>
  d.consumption?.scope_note || "Drugs only. Every payer and both segments; Month, hospital and patient type apply.";

const PAYER_ORDER: Record<string, number> = { CASH: 0, "CASH(TPA)": 1, GOV: 2, "NOT IN PAYER MASTER": 3, ALL: 9 };

/** The payer rows in a fixed order (cash, cash TPA, GOV, not in payer master, then the total). */
export function payerRows(d: OverviewData): PayerRow[] {
  return [...(d.by_payer?.rows ?? [])].sort((a, b) => (PAYER_ORDER[a.payer] ?? 5) - (PAYER_ORDER[b.payer] ?? 5));
}
