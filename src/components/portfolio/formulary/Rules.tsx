"use client";
// Formulary Compliance — Brand rules tab (Task 4).
//
// HCG's Item Master gives every formulary brand a letter (P, P-SCH, SCH, R, R-OPD, OPD, P-OPD,
// SCH-OPD); HCG's emails say which letters are wrong for which patients. brand_rules.csv (backend)
// turns that into MEASURES — e.g. restricted brands for scheme patients — each with a verdict:
//   breach = against HCG's guidelines · watch = a figure HCG reports · info = shown for information.
// Two views: "Rule breaches" (a band of panels: the measures, which pick one, beside that
// measure's trend, with its share riding the bars, over its hospitals; each opens the exact figures; then
// HCG's guidelines and the measure's brands and doctors) and "Rule book" (every formulary brand of the month: its letter, what each payer may
// get, its block of interchangeable brands and P1/P2 rank from HCG's Main Sheet SHARING).
// Measures can overlap, so they are shown side by side and never added up.
import { ErrorState } from "@/components/hcg/Notice";
import React, { useCallback, useEffect, useState } from "react";
import KpiTable from "@/components/portfolio/LazyKpiTable";
import type { Col as KpiCol } from "@/lib/kpiRegistry";
import { Card, Head, Skeleton } from "@/components/portfolio/ledger/kit";
import { num } from "@/lib/kpiFormat";
import { lakhs, pct, rupeesExact } from "@/components/portfolio/ledger/format";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { ChartPanel } from "@/components/portfolio/ledger/panel";
import { ChartBand, type Place } from "@/components/portfolio/ledger/onescreen";
import DetailDrawer, { DrawerSection, useDrawer } from "@/components/portfolio/ledger/DetailDrawer";
import { DataTable, type Col } from "@/components/portfolio/spend/DataTable";
import { useSelectHospital } from "@/context/RegionContext";
import { LIST_SEP, oneSegment, scopeWhere } from "@/lib/dashboardFilters";
import { FORMULARY_PAGE, Pills, SlideOver, VERDICT } from "./parts";
import Guidelines from "./Guidelines";
import { SHARES_NOTE } from "../table/query";
import { filterParams, monthLabel, monthsLabel, useRulesOverview, valueOnly, type Filters, type Meta, type RuleMeasure, type RulesOverview, type Verdict } from "./api";


const ITEM_COLS: KpiCol[] = [
  { field: "material_desc", label: "Brand" },
  { field: "material", label: "Material" },
  { field: "letter", label: "Letter" },
  { field: "generic_name", label: "Molecule" },
  { field: "manufacturer", label: "Manufacturer" },
  { field: "cost", label: "Value", kind: "lakhs" },
  { field: "share_pct", label: "Share of measure", kind: "pct2" },
  { field: "qty", label: "Qty", kind: "num" },
  { field: "alternative", label: "Alternative in block" },
  { field: "p1_desc", label: "P1 of its block" },
  { field: "p_rank", label: "Its rank", kind: "num" },
  { field: "sharing", label: "Its SHARING %", kind: "num" },
  { field: "block_brands", label: "Block (letter, SHARING)" },
  { field: "hospitals", label: "Hospitals", kind: "num" },
];
const DOCTOR_COLS: KpiCol[] = [
  { field: "doctor_name", label: "Doctor" },
  { field: "doctor_id", label: "Doctor ID" },
  { field: "hospital_name", label: "Hospital" },
  { field: "cost", label: "Value", kind: "lakhs" },
  { field: "share_pct", label: "Share of measure", kind: "pct2" },
  { field: "brands", label: "Brands", kind: "num" },
  { field: "qty", label: "Qty", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
];
const BOOK_COLS: KpiCol[] = [
  { field: "molecule", label: "Molecule" },
  { field: "material_desc", label: "Brand" },
  { field: "material", label: "Material" },
  { field: "letter", label: "Letter" },
  { field: "gov", label: "Scheme (GOV)" },
  { field: "cash", label: "Cash" },
  { field: "tpa", label: "TPA" },
  { field: "p_rank", label: "Rank in block", kind: "num" },
  { field: "sharing", label: "SHARING %", kind: "num" },
  { field: "tie", label: "Tied", kind: "bool" },
  { field: "p1_desc", label: "P1 of its block" },
  { field: "sold", label: "Sold this month", kind: "bool" },
  { field: "conflict", label: "Main Sheet differs", kind: "bool" },
  { field: "ms_category", label: "Main Sheet letter" },
  { field: "scheme_suggested_desc", label: "Scheme suggestion" },
  { field: "cash_suggested_desc", label: "Cash suggestion" },
  { field: "manufacturer", label: "Manufacturer" },
];
const LETTERS = ["ALL", "P-SCH", "P", "SCH", "R", "R-OPD", "OPD", "P-OPD", "SCH-OPD"] as const;

type Sub = "breaches" | "book";

export default function Rules({ meta, filters, plant }: { meta: Meta; filters: Filters; plant: string }) {
  const [sub, setSub] = useState<Sub>("breaches");
  return (
    <div className="grid grid-cols-1 gap-5 md:gap-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Pills value={sub} onChange={setSub} options={[{ key: "breaches", label: "Rule breaches" }, { key: "book", label: "Rule book" }]} />
        <span className="text-meta text-sub">HCG&apos;s brand letters per payer · rules in brand_rules.csv</span>
      </div>
      {sub === "breaches" ? <Breaches meta={meta} filters={filters} plant={plant} /> : <Book meta={meta} filters={filters} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// RULE BREACHES
// ─────────────────────────────────────────────────────────────────────────────
/** The band of panels over the tables, on one desktop screen: the measures (the picker, half the
 *  width and both rows, so their names read whole) beside the picked one's trend over its
 *  hospitals (6 + 6). */
const BAND_H = 260;
const PLACES = {
  measures: { col: 1, span: 6, row: 1, rows: 2, minH: BAND_H * 2 },
  trend: { col: 7, span: 6, row: 1, minH: BAND_H },
  hospitals: { col: 7, span: 6, row: 2, minH: BAND_H },
} satisfies Record<string, Place>;
/** The verdicts in the order their measures are listed. */
const VERDICT_ORDER: Verdict[] = ["breach", "watch", "info"];

const verdictOf = (m: RuleMeasure) => VERDICT[m.verdict] ?? VERDICT.info;
/** "R, R-OPD → GOV (IP)": the letters a measure counts and the payers it counts them for. */
const ruleWords = (m: RuleMeasure) => `${m.letters.join(", ")} → ${m.payers.join(", ")}${m.patient_types[0] !== "*" ? ` (${m.patient_types.join("/")})` : ""}`;

function Breaches({ meta, filters, plant }: { meta: Meta; filters: Filters; plant: string }) {
  const [measure, setMeasure] = useState<string>("");
  const drawer = useDrawer();
  const selectHospital = useSelectHospital();
  // Brand rules are rupee measures: asked in value whatever the strip's Value ↔ Quantity says.
  const params = filterParams(valueOnly(filters), { payer: false });
  const { data, error, loading, retry } = useRulesOverview({ Plant: plant, ...params, ...(measure ? { Measure: measure } : {}) });
  useEffect(() => { if (data && !measure) setMeasure(data.selected); }, [data, measure]);
  if (error) return <ErrorState what="brand rules" status={error.status} message={error.message} onRetry={retry} />;
  if (!data) return <Skeleton />;
  const sel = data.measures.find((m) => m.measure === (measure || data.selected)) ?? data.measures[0];
  const where = scopeWhere(data.scope);
  const when = monthsLabel(meta, data.scope?.months || []);
  const spend = data.drug_spend;
  const v = verdictOf(sel);
  const months = new Set(data.scope?.months || []);
  const measures = VERDICT_ORDER.flatMap((k) => data.measures.filter((m) => (VERDICT[m.verdict] ? m.verdict : "info") === k));
  const hospitals = data.by_hospital || [];

  return (
    <div className="grid grid-cols-1 gap-5 md:gap-6">
      <p className="text-meta text-sub">
        {where} · {when} · drug spend {lakhs(spend.total)} (onco {lakhs(spend.onco)} · non-onco {lakhs(spend.non_onco)}), the base of every share
      </p>

      <ChartBand ariaLabel={`Brand rules, ${where}, ${when}`} height={BAND_H} rows={2} stale={loading}>
        <ChartPanel id="measures" title="HCG's brand-rule measures" context="share of drug spend" accent={v.color} place={PLACES.measures}
          label={`HCG's brand-rule measures, ${when}: ${measures.map((m) => `${m.label} ${lakhs(m.cost)}, ${pct(m.share_pct, 2)} of drug spend`).join("; ")}`}
          interactive onOpen={() => drawer.show("measures")} onInfo={() => drawer.show("method")}>
          <RankBars ariaLabel="Brand-rule measures, by verdict" format={lakhs} color={v.color} onMore={() => drawer.show("measures")}
            rows={measures.map((m) => ({
              key: m.measure, label: m.label, sub: ruleWords(m), value: m.cost, valueLabel: lakhs(m.cost),
              aside: `${pct(m.share_pct, 2)} of drug spend`, color: verdictOf(m).color, group: `${verdictOf(m).label}: ${verdictOf(m).note}`,
              selected: m.measure === sel.measure, onClick: () => setMeasure(m.measure),
            }))} />
        </ChartPanel>

        <ChartPanel id="trend" title={`${sel.label}, every month`} accent={v.color} place={PLACES.trend}
          label={`${sel.label} by month: ${(data.trend || []).map((r) => `${r.label || monthLabel(meta, r.period)} ${lakhs(r.cost)}, ${pct(r.share_pct, 2)}`).join("; ")}`}
          onOpen={() => drawer.show("trend")} onInfo={() => drawer.show("method")}>
          <MonthCombo ariaLabel={`${sel.label} by month, with each month's share of drug spend on its bar`}
            series={[{ key: "cost", label: sel.label, color: v.color }]} format={lakhs} line={{ label: "Share of drug spend", decimals: 2 }}
            months={(data.trend || []).map((r) => ({
              key: r.period, label: r.label || monthLabel(meta, r.period), selected: months.has(r.period), values: { cost: r.cost }, pct: r.share_pct,
              detail: r.drug_spend != null ? <>of drug spend {lakhs(r.drug_spend)}</> : undefined,
            }))} />
        </ChartPanel>

        <ChartPanel id="hospitals" title={`${sel.label}, by hospital`} context="share of own drug spend" accent={v.color} place={PLACES.hospitals}
          label={`${sel.label} by hospital: ${hospitals.map((h) => `${h.his_name || h.name} ${lakhs(h.cost)}`).join("; ")}`}
          interactive onOpen={() => drawer.show("hospitals")} onInfo={() => drawer.show("method")}>
          <RankBars ariaLabel={`${sel.label} by hospital; a hospital picks it in the Unit filter`} format={lakhs} color={v.color}
            onMore={() => drawer.show("hospitals")} empty="Nothing in this selection."
            rows={hospitals.map((h) => ({
              key: h.plant, label: h.his_name || h.name, value: h.cost, valueLabel: lakhs(h.cost), aside: pct(h.share_pct, 2),
              selected: h.selected, onClick: () => selectHospital(h),
            }))} />
        </ChartPanel>
      </ChartBand>

      <Guidelines d={data} filters={filters} plant={plant} selected={sel.measure} onPick={setMeasure} />

      <Brands m={sel} params={{ ...params, Measure: sel.measure }} plant={plant} />
      {sel.by_doctor && <Doctors m={sel} params={{ ...params, Measure: sel.measure }} plant={plant} />}

      <RulesDrawer d={data} sel={sel} measures={measures} meta={meta} where={where} when={when}
        open={drawer.open} first={drawer.tab} onClose={drawer.close} />
    </div>
  );
}

/** The band's exact figures: every measure, the picked one's months and hospitals, and how they
 *  are built. */
function RulesDrawer({ d, sel, measures, meta, where, when, open, first, onClose }: {
  d: RulesOverview; sel: RuleMeasure; measures: RuleMeasure[]; meta: Meta; where: string; when: string;
  open: boolean; first?: string; onClose: () => void;
}) {
  const spend = d.drug_spend;
  const context = `${where} · ${when}`;
  // drug_spend (the month's or hospital's base) arrives from a newer API; without it the column is left out.
  const monthBase = (d.trend || []).some((r) => r.drug_spend != null);
  const hospitalBase = (d.by_hospital || []).some((r) => r.drug_spend != null);
  type Trend = RulesOverview["trend"][number];
  type Hospital = RulesOverview["by_hospital"][number] | { plant: "__all"; name: string; his_name: null; cost: number; lines: number; rank: null; share_pct: null; drug_spend?: undefined; selected: false };
  const hospitals = d.by_hospital || [];
  const allHospitals: Hospital = {
    plant: "__all", name: "All hospitals listed", his_name: null, rank: null, share_pct: null, selected: false,
    cost: hospitals.reduce((t, r) => t + (Number(r.cost) || 0), 0), lines: hospitals.reduce((t, r) => t + (Number(r.lines) || 0), 0),
  };
  const measureCols: Col<RuleMeasure>[] = [
    { label: "Measure", render: (m) => m.label, align: "left", wrap: true },
    { label: "Verdict", render: (m) => verdictOf(m).label, align: "left" },
    { label: "Letters → payers", render: ruleWords, align: "left" },
    { label: "Value", render: (m) => rupeesExact(m.cost), raw: (m) => m.cost, unit: "₹" },
    { label: "Share of drug spend", render: (m) => pct(m.share_pct, 2), raw: (m) => m.share_pct, unit: "%" },
    { label: "Lines", render: (m) => num(m.lines), raw: (m) => m.lines },
    { label: "Onco", render: (m) => rupeesExact(m.onco.cost), raw: (m) => m.onco.cost, unit: "₹" },
    { label: "Share of onco", render: (m) => pct(m.onco.share_pct, 2), raw: (m) => m.onco.share_pct, unit: "%" },
    { label: "Non-onco", render: (m) => rupeesExact(m.non_onco.cost), raw: (m) => m.non_onco.cost, unit: "₹" },
    { label: "Share of non-onco", render: (m) => pct(m.non_onco.share_pct, 2), raw: (m) => m.non_onco.share_pct, unit: "%" },
    { label: "Alternative listed", render: (m) => (m.alternative ? rupeesExact(m.alternative.yes) : "—"), raw: (m) => m.alternative?.yes, unit: "₹" },
    { label: "No alternative", render: (m) => (m.alternative ? rupeesExact(m.alternative.no) : "—"), raw: (m) => m.alternative?.no, unit: "₹" },
    { label: "Not in list", render: (m) => (m.alternative ? rupeesExact(m.alternative["not in list"]) : "—"), raw: (m) => m.alternative?.["not in list"], unit: "₹" },
  ];
  const trendCols: Col<Trend>[] = [
    { label: "Month", render: (r) => r.label || monthLabel(meta, r.period), align: "left" },
    { label: "Value", render: (r) => rupeesExact(r.cost), raw: (r) => r.cost, unit: "₹" },
    { label: "Share", render: (r) => pct(r.share_pct, 2), raw: (r) => r.share_pct, unit: "%" },
    ...(monthBase ? [{ label: "Drug spend", render: (r: Trend) => rupeesExact(r.drug_spend), raw: (r: Trend) => r.drug_spend, unit: "₹" as const }] : []),
  ];
  const hospitalCols: Col<Hospital>[] = [
    { label: "#", render: (r) => (r.rank == null ? "" : String(r.rank)), raw: (r) => r.rank },
    { label: "Hospital", render: (r) => r.his_name || r.name, align: "left" },
    { label: "Value", render: (r) => rupeesExact(r.cost), raw: (r) => r.cost, unit: "₹" },
    { label: "Share", render: (r) => pct(r.share_pct, 2), raw: (r) => r.share_pct, unit: "%" },
    ...(hospitalBase ? [{ label: "Drug spend", render: (r: Hospital) => rupeesExact(r.drug_spend), raw: (r: Hospital) => r.drug_spend, unit: "₹" as const }] : []),
    { label: "Lines", render: (r) => num(r.lines), raw: (r) => r.lines },
  ];
  return (
    <DetailDrawer open={open} onClose={onClose} initialTab={first} size="wide" eyebrow="Formulary compliance · Brand rules"
      title={sel.label} sub={`${verdictOf(sel).label} (${verdictOf(sel).note}) · ${ruleWords(sel)}`} source="computed" asOf={d.data_as_of}
      filters={[{ label: "Selection", value: context }, { label: "Drug spend", value: rupeesExact(spend.total) }]}
      tabs={[
        {
          key: "measures", label: "Measures", render: () => (
            <DrawerSection title="Every measure, exact rupees" note={`Shares of all drug spend in the selection, every payer: ${rupeesExact(spend.total)} (onco ${rupeesExact(spend.onco)} · non-onco ${rupeesExact(spend.non_onco)}).`}>
              <DataTable rows={measures} rowKey={(m) => m.measure} cols={measureCols} caption="Brand-rule measures" context={context} page={FORMULARY_PAGE}
                strong={(m) => m.measure === sel.measure} minWidth={1100} />
            </DrawerSection>
          ),
        },
        {
          key: "trend", label: "Trend", render: () => (
            <DrawerSection title={`${sel.label}, every month`} note="Every month, whatever the Month filter; share = the month's value ÷ that month's drug spend, every payer.">
              <DataTable rows={d.trend || []} rowKey={(r) => r.period} cols={trendCols} caption={`${sel.label} by month`} context={where} page={FORMULARY_PAGE}
                strong={(r) => (d.scope?.months || []).includes(r.period)} minWidth={420} />
            </DrawerSection>
          ),
        },
        {
          key: "hospitals", label: "Hospitals", render: () => (
            <DrawerSection title={`${sel.label}, every hospital`} note="Every hospital for the same months and filters, whatever the Unit filter; share = of that hospital's drug spend, every payer.">
              <DataTable rows={[allHospitals, ...hospitals]} rowKey={(r) => r.plant} cols={hospitalCols} caption={`${sel.label} by hospital`} context={when} page={FORMULARY_PAGE}
                strong={(r) => r.plant === "__all" || r.selected} minWidth={560} />
            </DrawerSection>
          ),
        },
        {
          key: "method", label: "Method", render: () => (
            <DrawerSection title="How these figures are built">
              <ul className="list-disc space-y-1.5 pl-5 text-body text-ink-2">
                <li>Every sale carries its brand&apos;s letter from that month&apos;s Item Master (the same tag as HCG&apos;s own sales sheets) and its payer bucket.</li>
                <li>Each share is the measure&apos;s value ÷ all drug spend in the selection (every payer), as HCG&apos;s report divides it. A sale can count in more than one measure, so the measures are never added up.</li>
                <li>{sel.label}: letters {sel.letters.join(", ")} · payers {sel.payers.join(", ")}{sel.patient_types[0] !== "*" ? ` · ${sel.patient_types.join("/")} only` : ""} · {verdictOf(sel).label.toLowerCase()} ({verdictOf(sel).note}){sel.rule_ref ? ` · ${sel.rule_ref}` : ""}.{sel.note ? ` ${sel.note}` : ""}</li>
                {(d.notes || []).map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            </DrawerSection>
          ),
        },
      ]} />
  );
}

type ItemRow = { material: string; material_desc: string | null };
type DoctorRow = { doctor_id: string; doctor_name: string; plant: string; hospital_name: string };

function Brands({ m, params, plant }: { m: RuleMeasure; params: Record<string, string>; plant: string }) {
  const [item, setItem] = useState<ItemRow | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Card>
        <Head label={`Brands · ${m.label}`}
          note={`Most value first, each with its block of interchangeable brands and its P1 brand.${m.by_doctor ? " A brand opens the doctors who prescribed it." : ""}`}
          about={`The block of interchangeable brands comes from HCG's Main Sheet (letter and SHARING); P1/P2 are a proposed ranking. "Share of measure" = the brand's value ÷ the measure total. ${SHARES_NOTE}`}
          badge={`measure total ${lakhs(m.cost)}`} />
        <KpiTable key={m.measure} kpiKey="rules-items" endpoint="/formulary/rules/items" plant={plant} columns={ITEM_COLS}
          extraParams={params} onRowClick={m.by_doctor ? (r: ItemRow) => { setItem(r); setOpen(true); } : undefined} />
      </Card>
      <SlideOver open={open} onClose={close} eyebrow={m.label} title={item?.material_desc || item?.material || ""}
        sub={item ? `Material ${item.material} · doctors who prescribed it` : undefined}>
        {item && <KpiTable key={`${m.measure}|${item.material}|${plant}`} kpiKey="rules-item-doctors" endpoint="/formulary/rules/doctors"
          plant={plant} columns={DOCTOR_COLS} extraParams={{ ...params, Material: item.material }} />}
      </SlideOver>
    </>
  );
}

function Doctors({ m, params, plant }: { m: RuleMeasure; params: Record<string, string>; plant: string }) {
  const [doc, setDoc] = useState<DoctorRow | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Card>
        <Head label={`Doctors · ${m.label}`} note="HCG's guideline 6: monitor consultants who prescribe these brands to scheme patients. A doctor opens the brands."
          about={`"Share of measure" = the doctor's value ÷ the measure total. ${SHARES_NOTE}`} badge={`per treating doctor · measure total ${lakhs(m.cost)}`} />
        <KpiTable key={m.measure} kpiKey="rules-doctors" endpoint="/formulary/rules/doctors" plant={plant} columns={DOCTOR_COLS}
          extraParams={params} onRowClick={(r: DoctorRow) => { setDoc(r); setOpen(true); }} />
      </Card>
      <SlideOver open={open} onClose={close} eyebrow={`Doctor · ${m.label}`} title={doc?.doctor_name || doc?.doctor_id || ""}
        sub={doc ? `${doc.hospital_name || doc.plant} · ID ${doc.doctor_id}` : undefined}>
        {doc && <KpiTable key={`${m.measure}|${doc.plant}|${doc.doctor_id}`} kpiKey="rules-doctor-items" endpoint="/formulary/rules/items"
          plant={doc.plant} columns={ITEM_COLS} extraParams={{ ...params, Doctor: doc.doctor_id }} />}
      </SlideOver>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// RULE BOOK
// ─────────────────────────────────────────────────────────────────────────────
function Book({ meta, filters }: { meta: Meta; filters: Filters }) {
  const [letter, setLetter] = useState<(typeof LETTERS)[number]>("ALL");
  // The rule book is one month's Item Master: the month picked, or the latest of several.
  const picked = filters.month && filters.month !== "ALL" ? filters.month.split(LIST_SEP) : [];
  const month = picked[picked.length - 1] ?? (meta.latest || meta.months[meta.months.length - 1]);
  const segment = oneSegment(filters);
  const params: Record<string, string> = { Month: month };
  if (segment) params.Segment = segment;
  if (letter !== "ALL") params.Letter = letter;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <Pills value={letter} onChange={setLetter} options={LETTERS.map((l) => ({ key: l, label: l === "ALL" ? "All letters" : l }))} />
        <span className="text-meta text-sub">{monthLabel(meta, month)} Item Master{picked.length === 1 ? "" : " (latest month — the rule book is per month)"} · all hospitals</span>
      </div>
      <Head label="Rule book"
        note="Every formulary brand in the month's Item Master, with what the rules say for each payer. Search by molecule or brand."
        about="Each brand's letter, what the rules say for each payer (breach / watch / info / ok), and its block of interchangeable brands in HCG's FY Main Sheet with SHARING and rank; rank 1 is the proposed P1. 'Main Sheet differs' flags the few brands whose Main Sheet letter disagrees with the month's Item Master." />
      <KpiTable key={`${month}|${letter}|${segment}`} kpiKey="rules-book" endpoint="/formulary/rules/book" columns={BOOK_COLS} extraParams={params} />
      <p className="mt-3 text-meta text-sub">
        Verdicts come from brand_rules.csv (backend). Letters: P = preferred for cash &amp; TPA · P-SCH = preferred for everyone · SCH = scheme brand · R / R-OPD = restricted · -OPD = outpatient.
      </p>
    </Card>
  );
}
