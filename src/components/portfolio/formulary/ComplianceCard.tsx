"use client";
// Formulary Compliance — the compliance panel on the Overview, and the drawer it opens. The
// panel is Stephen Few's bullet graph, one row per figure: the overall compliance as a dot
// coloured by its status against the unit's budget (from HCG's PAN MIS), the budget as a black
// marker, the month before as a grey tick and the met / within / below bands behind it; then
// onco and non-onco on the same axis, in ink (HCG budgets the pooled figure, not the segments).
// For all hospitals the same panel is the network's compliance, with no budget: HCG budgets each
// unit. A row opens its drawer: the overall figure the written summary, the month-by-month
// charts, the onco / non-onco and IP / OP splits and the method;
// a segment the onco vs non-onco drawer. The (i) opens the drawer on Method.
// On the quantity view the same ratio is taken over units sold, with no budget anywhere: the
// budget is a drug-cost target, so the row says "no budget on quantity" instead.
//
// The axis is fitted to the figures (they sit between ~94% and 100%), so they are dots, never
// bars: a bar's length would claim a zero the axis does not have. In the drawer the Trend tab
// plots the GAP (points short of 100%, i.e. the out-of-formulary share for pooled) as bars
// from zero; a 0–100 axis would flatten 98.4 vs 99.2 into one line.
import React, { useState } from "react";
import { TbShieldCheck } from "react-icons/tb";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { INK } from "@/components/portfolio/ledger/kit";
import type { DeltaProps } from "@/components/portfolio/ledger/KpiCard";
import DetailDrawer, { DrawerSection, useDrawer, KeyFigures } from "@/components/portfolio/ledger/DetailDrawer";
import { ChartPanel } from "@/components/portfolio/ledger/panel";
import { BulletRows, type BulletRow } from "@/components/portfolio/ledger/bullets";
import type { Place } from "@/components/portfolio/ledger/onescreen";
import { STATUS_LABEL, WITHIN_PTS, classify } from "@/components/portfolio/ledger/status";
import { isNum, pct } from "@/components/portfolio/ledger/format";
import { num } from "@/lib/kpiFormat";
import { oneSegment } from "@/lib/dashboardFilters";
import { F_COL, OOF_COL, NF_COL, LinkButton, Pills, fmtPts, RATE_COL } from "./parts";
import { HcgChart } from "./HcgTables";
import { complianceSummary, type SegmentMove } from "./summaries";
import { SegmentsDrawer } from "./overview-cards/SegmentsCard";
import {
  HowBuilt, MethodText, SplitRows, budgetOf, filterChips, shareOfRatio,
  type BudgetView, type OverviewScope,
} from "./overview-cards/shared";
import { effectiveMethod, gapOf, inRatioOf, monthLabel, type View } from "./api";

/** Why the overall figure carries no budget marker, beside its label. */
const NO_BUDGET: Record<NonNullable<BudgetView["why"]>, string> = {
  units: "no budget on quantity",
  network: "HCG budgets each unit",
  unit: "no budget set for this unit",
  differs: "budgets differ across these months",
  filters: "budget is for all patients, pooled",
};

export default function ComplianceTile({ s, place }: { s: OverviewScope; place: Place }) {
  const dr = useDrawer();
  const seg = useDrawer();
  const { d, filters, prev } = s;
  const value = d.headline.compliance_pct;
  const budget = budgetOf(s);
  const target = budget.applies ? budget.value : null;
  const status = budget.applies ? classify(value, budget.value) : "none";
  const prior = prev ? { value: prev.row.compliance_pct, label: prev.label } : null;

  // With one material type chosen the overall figure IS that segment's: no segment rows.
  const segments: BulletRow[] = !oneSegment(filters)
    ? (d.segments || []).map((g) => ({
        key: g.key, label: g.label, value: g.compliance_pct, valueLabel: pct(g.compliance_pct),
        prior: prev ? { value: prev.data?.segments?.find((p) => p.key === g.key)?.compliance_pct ?? null, label: prev.label } : null,
        onClick: () => seg.show("segments"),
      }))
    : [];
  const rows: BulletRow[] = [
    {
      key: "all", label: s.network ? "All units" : "Overall", value, valueLabel: pct(value),
      target, targetLabel: isNum(target) ? `budget ${target}%` : undefined, prior, status,
      note: budget.why ? NO_BUDGET[budget.why] : budget.applies ? STATUS_LABEL[status] : undefined,
      onClick: () => dr.show("summary"),
    },
    ...segments,
  ];
  // Each % as a bar on one axis from 0 to 100%, so 98% reads as a bar 98% full: a dot on an axis
  // fitted to 96–100% sat mid-track and read as misplaced. The budget and the month before are
  // ticks on the same axis; the bar takes the row's status colour, or the rate colour unjudged.
  // Short enough to stand whole in a third of a 1280px screen; the strip already says where and when.
  const title = s.m.units ? "Compliance on quantity" : s.network ? "Network compliance" : "Compliance vs budget";
  const label = [
    `${title}, ${s.context}: ${pct(value)}`,
    budget.applies ? `budget ${budget.value}%, ${STATUS_LABEL[status]}` : budget.why ? NO_BUDGET[budget.why] : null,
    prior ? `${prior.label} ${pct(prior.value)}` : null,
    ...segments.map((r) => `${r.label} ${r.valueLabel}`),
  ].filter(Boolean).join(". ");

  return (
    <>
      <ChartPanel id="compliance" title={title} icon={TbShieldCheck} place={place} label={label} interactive
        onOpen={() => dr.show("summary")} onInfo={() => dr.show("method")}>
        <BulletRows ariaLabel={`Formulary compliance${s.m.units ? " on quantity" : ""}, ${s.context}`} rows={rows}
          scale={{ kind: "pct", min: 0, max: 100, bars: true, color: RATE_COL }} empty={`No formulary or out-of-formulary drug ${s.m.noun} in this selection.`} />
      </ChartPanel>
      <ComplianceDrawer s={s} open={dr.open} first={dr.tab} onClose={dr.close} />
      <SegmentsDrawer s={s} open={seg.open} first={seg.tab} onClose={seg.close} />
    </>
  );
}

export function ComplianceDrawer({ s, open, first, onClose }: { s: OverviewScope; open: boolean; first?: string; onClose: () => void }) {
  const { d, filters, where, prev } = s;
  const h = d.headline;
  const value = h.compliance_pct;
  const budget = budgetOf(s);
  const status = budget.applies ? classify(value, budget.value) : "none";
  const before = prev?.row.compliance_pct;
  const delta: DeltaProps | undefined = prev && isNum(value) && isNum(before)
    ? { value: value - before, unit: "pts", goodWhen: "up", vsLabel: `vs ${prev.label}` }
    : undefined;

  // The month before per segment, for the summary's "the fall is in non-onco" line.
  const segments: SegmentMove[] = !oneSegment(filters)
    ? (d.segments || []).map((g) => ({
        label: g.label,
        pct: g.compliance_pct,
        prevPct: prev?.data?.segments?.find((p) => p.key === g.key)?.compliance_pct ?? null,
      }))
    : [];

  const goTo = (v: View) => { onClose(); s.onOpen(v); };

  return (
    <DetailDrawer open={open} onClose={onClose} initialTab={first}
      eyebrow="Formulary compliance · Overview" title={`Formulary compliance${s.m.units ? " on quantity" : ""} · ${where}`}
      kpi={{ value: pct(value), comparator: budget.applies ? `Budget ${budget.value}%` : budget.why === "units" ? "No budget on quantity" : budget.why === "differs" ? "Budgets differ across these months" : undefined, status, delta }}
      source="computed" asOf={s.asOf} filters={filterChips(s)}
      tabs={[
        {
          key: "summary", label: "Summary", render: () => (
            <SummaryTab s={s} share={shareOfRatio(s)} lines={complianceSummary({
              where, when: s.when, pct: value, budget: budget.value, noBudget: budget.why,
              prev: prev ? { label: prev.label, pct: prev.row.compliance_pct } : null,
              segments, outOfFormulary: h.out_of_formulary, nonFormulary: h.non_formulary,
              amount: s.m.exact, units: s.m.units,
            })} />
          ),
        },
        { key: "trend", label: "Trend", render: () => <TrendPanel s={s} /> },
        { key: "breakdown", label: "Breakdown", render: () => <BreakdownTab s={s} onOpen={goTo} /> },
        { key: "method", label: "Method", render: () => <MethodTab s={s} budget={budget} /> },
      ]} />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DRAWER TABS
// ─────────────────────────────────────────────────────────────────────────────

function SummaryTab({ s, share, lines }: {
  s: OverviewScope;
  /** What the in-ratio amount's note says the % is (shareOfRatio). */
  share: string;
  lines: string[];
}) {
  const h = s.d.headline;
  const { m } = s;
  return (
    <>
      <DrawerSection title="In brief">
        <div className="space-y-2 text-[13.5px] leading-relaxed" style={{ color: INK }}>
          {lines.map((t, i) => <p key={i}>{t}</p>)}
        </div>
      </DrawerSection>
      <DrawerSection title="Key figures" note={`${m.source} · ${num(h.lines)} drug lines in scope`}>
        <KeyFigures figures={[
          { label: "Formulary", value: m.exact(h.formulary), color: F_COL, note: "in the ratio" },
          { label: "Out of formulary", value: m.exact(h.out_of_formulary), color: OOF_COL, note: "in the ratio" },
          { label: "Formulary + out of formulary", value: m.exact(inRatioOf(h)), note: `${share} of it` },
          { label: "Non formulary", value: m.exact(h.non_formulary), color: NF_COL, hatched: true, note: "outside the ratio" },
          { label: `All drug ${m.noun}`, value: m.exact(h.total), note: "formulary + out of formulary + non formulary" },
        ]} />
      </DrawerSection>
    </>
  );
}

function BreakdownTab({ s, onOpen }: { s: OverviewScope; onOpen: (v: View) => void }) {
  const { d, filters } = s;
  const h = d.headline;
  return (
    <>
      <DrawerSection title="Onco vs non-onco"
        note={!oneSegment(filters)
          ? <>Each segment&apos;s own ratio. Pooled {pct(h.pooled_pct)} is HCG&apos;s current method; the mean of the two segments ({pct(h.mean_pct)}) was its earlier one.</>
          : "Material type is filtered to one segment, so only that segment has spend here."}>
        <SplitRows m={s.m} rows={(d.segments || []).map((g) => ({ key: g.key, label: g.label, s: g }))} />
      </DrawerSection>
      <DrawerSection title="Inpatient vs outpatient" note="The same ratio per patient type. IP and OP lines both come from the HIS consolidated sales file.">
        <SplitRows m={s.m} rows={(d.by_type || []).map((t) => ({ key: t.type, label: t.type === "IP" ? "Inpatient (IP)" : t.type === "OP" ? "Outpatient (OP)" : t.type, s: t }))} />
      </DrawerSection>
      <DrawerSection title={`Where the out-of-formulary ${s.m.noun} is`}>
        <div className="flex flex-wrap gap-2">
          <LinkButton onClick={() => onOpen("doctors")}>Out of formulary by doctor</LinkButton>
          <LinkButton onClick={() => onOpen("items")}>Out of formulary items</LinkButton>
        </div>
      </DrawerSection>
    </>
  );
}

function MethodTab({ s, budget }: { s: OverviewScope; budget: BudgetView }) {
  const h = s.d.headline;
  const method = effectiveMethod(s.filters);
  const gap = gapOf(h.compliance_pct);
  const hcgMis = s.meta.hcg_mis?.file;
  return (
    <>
      <MethodText>
        <p>
          {method === "mean" ? (
            <>Mean = the average of the onco ratio and the non-onco ratio, each Formulary ÷ (Formulary + Out of formulary): HCG&apos;s earlier method. A segment with nothing in its ratio is skipped.</>
          ) : (
            <>Pooled = Formulary ÷ (Formulary + Out of formulary){!oneSegment(s.filters)
              ? <> over onco and non-onco drugs together: HCG&apos;s current method.</>
              : <> for the selected material type.</>}
              {gap != null && (s.m.units
                ? <> Of every 100 units in the ratio, <b style={{ color: INK }}>{gap.toFixed(2)}</b> were out-of-formulary items.</>
                : <> Of every ₹100 in the ratio, <b style={{ color: INK }}>₹{gap.toFixed(2)}</b> went to out-of-formulary items.</>)}</>
          )}
        </p>
        <p>Non formulary items and consumables are outside the ratio. {num(h.lines)} drug lines in scope.</p>
        {s.m.units && (
          <p>
            Quantity view: the same ratio over units sold instead of cost. Quantity adds tablets, vials and bottles together (the sales
            files keep no unit of measure), so a cheap tablet weighs as much as a costly vial; it is a second lens, not the figure HCG budgets.
          </p>
        )}
        <p>
          {budget.why === "units"
            ? <>Budget: none on quantity. HCG&apos;s compliance budget is set on drug cost, so a quantity figure is never set against it and
                no status is shown. Switch the header to Value for the figure HCG budgets.{s.prev && <> The chart compares the figure with {s.prev.label} instead, the grey tick.</>}</>
            : budget.value == null
            ? <>{budget.why === "network"
                ? <>Budget: HCG sets a compliance budget for each hospital, so all hospitals together have none.</>
                : budget.why === "differs"
                ? <>Budget: HCG&apos;s PAN MIS sets this hospital different budgets in the months selected (each month&apos;s is named under How these figures are built), so the span is not set against one budget and no status is shown. Pick one month to see it against its own budget.</>
                : <>Budget: HCG&apos;s PAN MIS sets no budget for this hospital.</>}
                {s.prev && <> The chart compares the figure with {s.prev.label} instead, the grey tick.</>}</>
            : h.budget_source === "hcg_mis"
              ? <>Budget = {budget.value}%, this hospital&apos;s FY budget in HCG&apos;s PAN MIS{hcgMis ? <> ({hcgMis})</> : null}.</>
              : <>Budget = {budget.value}%, the default target: HCG&apos;s PAN MIS, which sets each hospital&apos;s own, has not been read yet.</>}
          {budget.why !== "units" && (
            <>
              {" "}The status compares the whole percentage HCG&apos;s MIS would print with the budget: met when it prints at or above it,
              within {WITHIN_PTS} pts when it prints up to {WITHIN_PTS} points below, otherwise more than {WITHIN_PTS} pts below. The budget is set for
              a hospital&apos;s whole drug spend, pooled, so no status is shown under a patient-type, payer, material or mean filter.
            </>
          )}
          {budget.why === "filters" && s.prev && <> Under these filters the chart compares the figure with {s.prev.label}, the grey tick.</>}
        </p>
        <p>
          On the Overview each figure is a bar on one axis from 0 to 100%, so 98% is a bar 98% full. The grey tick is the month
          before; when the figure is judged against a budget, the black tick is the budget and the bar takes its status colour
          (met, within {WITHIN_PTS} pts, below), otherwise the rate colour.
        </p>
      </MethodText>
      <HowBuilt s={s} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TREND — the gap from 100% on a zero-based axis (default), or HCG's own Budget vs Actual
// bars on a 94–101% axis
// ─────────────────────────────────────────────────────────────────────────────
type TrendView = "gap" | "hcg";

function TrendPanel({ s }: { s: OverviewScope }) {
  const [view, setView] = useState<TrendView>("gap");
  return (
    <>
      <div className="flex items-center justify-end mb-2">
        <Pills value={view} onChange={setView} options={[
          { key: "gap", label: "Gap from 100%", title: "Points short of 100%, on an axis from zero" },
          { key: "hcg", label: "HCG view", title: s.m.budgetJudged ? "Budget vs Actual bars per month, as in HCG's MIS chart" : "Actual bars per month, as in HCG's MIS chart (no budget on quantity)" },
        ]} />
      </div>
      {view === "hcg" ? <HcgChart months={s.months} m={s.m} /> : <Trend s={s} />}
    </>
  );
}

/** Every published month, whatever the Month filter says (the months in the selection shaded):
 *  the points short of 100% as bars from zero, each month's compliance riding its bar's top. */
function Trend({ s }: { s: OverviewScope }) {
  const { d, meta } = s;
  const sel = new Set(d.scope?.months || []);
  return (
    <MonthCombo ariaLabel="Points short of 100% by month, with each month's compliance on its bar"
      series={[{ key: "gap", label: "Points short of 100%", color: OOF_COL }]}
      months={(d.trend || []).map((r) => ({
        key: r.period, label: r.label || monthLabel(meta, r.period), selected: sel.has(r.period),
        values: { gap: gapOf(r.compliance_pct) }, pct: r.compliance_pct,
        detail: <>formulary <b>{s.m.exact(r.formulary)}</b> and out of formulary <b>{s.m.exact(r.out_of_formulary)}</b> of {s.m.exact(inRatioOf(r))}{s.m.units ? " units" : ""} in the ratio · non formulary {s.m.exact(r.non_formulary)} (outside it)</>,
      }))}
      format={fmtPts} line={{ label: "Compliance", decimals: 2 }} />
  );
}
