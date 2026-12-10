"use client";
// IP & OP Revenue — Molecule margin (HCG's new list #4): per molecule (the item's generic name,
// HCG's Item Master Minor Group; "Not recorded" when the sales line has none) its revenue (MRP),
// cost, margin (MRP − cost) and margin % (margin ÷ MRP), over every item of every material type.
//
// One scrolling tab: the key figures; the high- and low-margin molecules side by side (the
// server's top ten each by margin %, among the molecules with at least its floor share of the
// selection's revenue, so a molecule sold once cannot top the list), each downloadable; then
// every molecule as the shared KpiTable (server paging, search, Segment filter, Total row, CSV of
// every matching row). A molecule — its bar or its row — opens its brands (a SlideOver holding a
// KpiTable, the Prices tab's drill pattern).
//
// Value ↔ Quantity: amounts, sorting and the headline follow the header's switch (the answer's
// basis); margin and margin % have no quantity version and stay in rupees (the answer's notes
// say so). The bars rank by margin % on both.
import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { basisParam, type Basis } from "@/context/BasisContext";
import type { Col } from "@/lib/kpiRegistry";
import { PAGE_NAMES } from "@/lib/appName";
import { Card, Head, SUB, CORAL_MARK } from "@/components/portfolio/ledger/kit";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { KeyFigures, type KeyFigure } from "@/components/portfolio/ledger/DetailDrawer";
import { lakhs, pct, rupeesExact } from "@/components/portfolio/ledger/format";
import { DownloadCsv, type CsvColumn } from "@/components/portfolio/table/DownloadCsv";
import { Notice, SlideOver } from "@/components/portfolio/formulary/parts";
import { count, measureFor, perBasis, type Measure } from "@/components/portfolio/formulary/measure";
import { MARGIN_COL, blankCostWords, sizeShort, sizeWord } from "./shared";
import {
  MOLECULES_PATH, MOLECULE_BRANDS_PATH, moleculesParams, useMoleculesOverview, type MoleculeRow, type MoleculesOverview,
} from "./api";

const KpiTable = dynamic(() => import("../KpiTable"), { ssr: false, loading: () => <div className="p-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-gray-50 animate-pulse mb-2" />)}</div> });

/** The two ranked panels' colours: margin earned (the page's margin hue) and the thin end. */
const HIGH_COL = MARGIN_COL;
const LOW_COL = CORAL_MARK;

/** The size column on the basis (revenue, or units sold) and the other one after the money. */
const sizeCol = (m: Measure): Col => (m.units ? { field: "qty", label: "Units sold", kind: "num" } : { field: "mrp", label: "Revenue (MRP)", kind: "inr" });
const otherSizeCol = (m: Measure): Col => (m.units ? { field: "mrp", label: "Revenue (MRP)", kind: "inr" } : { field: "qty", label: "Units sold", kind: "num" });

// Each list's columns per basis, built once (KpiTable rebuilds its columns when the array changes).
const MOLECULE_COLS = perBasis((m): Col[] => [
  { field: "molecule", label: "Molecule" },
  { field: "segment_label", label: "Segment" },
  sizeCol(m),
  { field: "cost", label: "Cost", kind: "inr" },
  { field: "margin", label: "Margin", kind: "inr" },
  { field: "margin_pct", label: "Margin %", kind: "pct2" },
  { field: "revenue_share_pct", label: "Share of revenue", kind: "pct2" },
  otherSizeCol(m),
  { field: "brands", label: "Brands", kind: "num" },
  { field: "manufacturers", label: "Manufacturers", kind: "num" },
  { field: "units", label: "Hospitals", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
  { field: "cost_missing_lines", label: "Blank-cost lines", kind: "num" },
]);
const BRAND_COLS = perBasis((m): Col[] => [
  { field: "material", label: "Material code" },
  { field: "material_desc", label: "Brand" },
  { field: "manufacturer", label: "Manufacturer" },
  sizeCol(m),
  { field: "cost", label: "Cost", kind: "inr" },
  { field: "margin", label: "Margin", kind: "inr" },
  { field: "margin_pct", label: "Margin %", kind: "pct2" },
  { field: "revenue_share_pct", label: "Share of the molecule's revenue", kind: "pct2" },
  otherSizeCol(m),
  { field: "units", label: "Hospitals", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
]);

/** A ranked list's download: the rows as the panel lists them, each figure raw. */
const RANKED_CSV: CsvColumn<MoleculeRow>[] = [
  { label: "Molecule", value: (r) => r.molecule, text: true },
  { label: "Segment", value: (r) => r.segment_label ?? "", text: true },
  { label: "Margin %", value: (r) => pct(r.margin_pct), raw: (r) => r.margin_pct, unit: "%" },
  { label: "Revenue (MRP)", value: (r) => rupeesExact(r.mrp), raw: (r) => r.mrp, unit: "₹" },
  { label: "Cost", value: (r) => rupeesExact(r.cost), raw: (r) => r.cost, unit: "₹" },
  { label: "Margin", value: (r) => rupeesExact(r.margin), raw: (r) => r.margin, unit: "₹" },
  { label: "Units sold", value: (r) => count(r.qty), raw: (r) => r.qty, unit: "units" },
  { label: "Brands", value: (r) => count(r.brands), raw: (r) => r.brands },
  { label: "Share of revenue", value: (r) => pct(r.revenue_share_pct), raw: (r) => r.revenue_share_pct, unit: "%" },
];

function figures(d: MoleculesOverview, basis: Basis): KeyFigure[] {
  const h = d.headline;
  return [
    { label: "Molecules", value: count(h.molecules), note: "generic names sold in the selection" },
    { label: sizeWord(basis), value: sizeShort(basis === "qty" ? h.qty : h.mrp, basis), note: basis === "qty" ? `${lakhs(h.mrp)} at MRP` : `${count(h.qty)} units sold` },
    { label: "Margin", value: lakhs(h.margin), color: MARGIN_COL, note: `MRP − cost (${lakhs(h.cost)})` },
    { label: "Margin %", value: pct(h.margin_pct), note: "margin ÷ MRP" },
  ];
}

/** One ranked panel: the molecules as bars of margin %, their revenue (or units) beside. */
function Ranked({ title, rows, color, basis, context, onPick }: {
  title: string; rows: MoleculeRow[]; color: string; basis: Basis; context: string; onPick: (r: MoleculeRow) => void;
}) {
  return (
    <Card>
      <Head label={title} badge="margin %" />
      <DownloadCsv rows={rows} columns={RANKED_CSV} page={PAGE_NAMES.revenue} caption={`${title}, ${context}`} />
      <RankBars color={color} ariaLabel={`${title}, ${context}`} format={(v) => pct(v, 0)} signed
        empty="No molecule has enough revenue to rank in this selection."
        rows={rows.map((r) => ({
          key: r.molecule, label: r.molecule, sub: `${r.brands} brands · ${r.segment_label ?? "—"}`,
          value: r.margin_pct, valueLabel: pct(r.margin_pct, 1),
          aside: sizeShort(basis === "qty" ? r.qty : r.mrp, basis), onClick: () => onPick(r),
        }))} />
    </Card>
  );
}

export default function Molecules({ filterParams, plant, basis, context }: {
  /** The page's shown filters as query params (filterParams), without Plant. */
  filterParams: Record<string, string>;
  plant: string;
  basis: Basis;
  /** The selection in words ("All hospitals · Aug-26"), for titles and file names. */
  context: string;
}) {
  const q = useMoleculesOverview(moleculesParams({ Plant: plant, ...filterParams }, basis));
  const [picked, setPicked] = useState<string | null>(null);
  const close = useCallback(() => setPicked(null), []);

  if (q.error) return <Notice title="Couldn't load the molecule margins">{q.error.message}</Notice>;
  const d = q.data;
  if (!d) return <div className="p-6 text-[12px]" style={{ color: SUB }}>Loading the molecule margins…</div>;

  // The overview prints in the answer's unit (the old answer stays while a new one loads); the
  // lists ask in the switch's own.
  const answered = d.basis;
  const asked = measureFor(basis);
  const tableParams = { ...filterParams, ...basisParam(basis) };
  const blank = blankCostWords(d.headline);
  const floor = `among the molecules with at least ${d.floor_share_pct}% of the revenue`;

  return (
    <div className="space-y-4" style={{ opacity: q.loading ? 0.6 : 1, transition: "opacity .2s ease" }}>
      <Card>
        <Head label="Molecule margin: revenue, cost and margin per molecule" badge={context}
          note={`A molecule is the item's generic name (HCG's Item Master Minor Group), every brand and material type together. Margin = MRP − cost; margin % = margin ÷ MRP.${blank ? ` ${blank}, as HCG's sheet does.` : ""}`} />
        <KeyFigures figures={figures(d, answered)} />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Ranked title={`High margin: the top ${d.top_n}`} rows={d.high} color={HIGH_COL} basis={answered} context={context} onPick={(r) => setPicked(r.molecule)} />
        <Ranked title={`Low margin: the bottom ${d.top_n}`} rows={d.low} color={LOW_COL} basis={answered} context={context} onPick={(r) => setPicked(r.molecule)} />
      </div>
      <p className="text-[11.5px] px-1" style={{ color: SUB }}>Ranked by margin % {floor}; {answered === "qty" ? "units sold" : "revenue at MRP"} beside each. Click a molecule to see its brands.</p>

      <Card>
        <Head label="Every molecule" badge={asked.units ? "most units sold first" : "largest revenue first"}
          note="Click a row to see the molecule's brands. The filters above the table narrow its rows and its Total row; Export CSV writes every row they and the search match." />
        <KpiTable key={asked.basis} kpiKey="revenue-molecules" endpoint={MOLECULES_PATH} plant={plant}
          columns={MOLECULE_COLS[asked.basis]} extraParams={tableParams} onRowClick={(r) => setPicked(String(r.molecule))} />
      </Card>

      {d.notes.length > 0 && (
        <ul className="text-[11.5px] leading-snug space-y-1 px-1" style={{ color: SUB }}>
          {d.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}

      <SlideOver open={picked != null} onClose={close} eyebrow={`Molecule · ${context}`} title={picked ?? ""}
        sub="Its brands, largest first: revenue, cost and margin of each.">
        {picked && (
          <KpiTable key={`${picked}|${asked.basis}`} kpiKey="revenue-molecule-brands" endpoint={MOLECULE_BRANDS_PATH} plant={plant}
            columns={BRAND_COLS[asked.basis]} extraParams={{ ...tableParams, Molecule: picked }} />
        )}
      </SlideOver>
    </div>
  );
}
