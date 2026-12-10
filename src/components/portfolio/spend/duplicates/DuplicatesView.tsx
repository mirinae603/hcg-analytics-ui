"use client";
// Spend Analysis — Duplicate molecules (HCG's new list #2): the same molecule, strength and form
// (e.g. NIVOLUMAB 100MG injection) sold under two or more brands, what each brand costs per unit,
// and an indicative standardisation saving: each hospital's units of the group bought at its
// cheapest brand's cost per unit (a brand with at least the floor's share of the group's units, so
// one odd cheap sale cannot set it), so the brands and the hospitals add up to the group. The item,
// manufacturer and molecule searches pick groups: a group holding a brand picked is shown whole,
// the picked brands marked in its drill. Always labelled indicative: moving between originator and biosimilar
// brands is a clinical decision.
//
// One scrolling tab, top to bottom: the key figures; the groups with the largest indicative
// saving (most units sold under the Quantity switch) beside the onco / non-onco split; then every
// group as the shared KpiTable (server paging, search, its own filters, Total row, CSV of every
// matching row). A group — its bar or its row — opens the drill (the Prices tab's pattern: a
// SlideOver holding KpiTables): its brands, cheapest marked and those under the floor flagged,
// then its hospitals, for every brand or one (a brand row opens its hospitals). Every table
// downloads as CSV.
//
// Value ↔ Quantity: amounts, sorting and the top list follow the header's switch (the answer's
// basis); saving, cost per unit and margin have no quantity version and stay in rupees (the
// answer's notes say so).
import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { basisParam, type Basis } from "@/context/BasisContext";
import type { Col } from "@/lib/kpiRegistry";
import { Card, Head, SUB, TEAL, INK } from "@/components/portfolio/ledger/kit";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { KeyFigures, type KeyFigure } from "@/components/portfolio/ledger/DetailDrawer";
import { lakhs, pct, rupeesExact } from "@/components/portfolio/ledger/format";
import { Notice, Pills, SlideOver } from "../../formulary/parts";
import { useTableHead } from "../../formulary/api";
import { count, measureFor, perBasis, type Measure } from "../../formulary/measure";
import { DataTable, type Col as DrawerCol } from "../DataTable";
import {
  BRANDS_PATH, GROUPS_PATH, UNITS_PATH, duplicatesParams, isSearching, useDuplicatesOverview,
  type DuplicatesOverview, type GroupRow, type TopGroup,
} from "./api";

const KpiTable = dynamic(() => import("../../KpiTable"), { ssr: false, loading: () => <div className="p-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-gray-50 animate-pulse mb-2" />)}</div> });

/** The tab's colour: one hue for its bars, as each Spend section keeps its own. */
const DUP_COL = TEAL;
const INDICATIVE = "indicative";

/** "NIVOLUMAB 100MG INJ": a group's name, from whichever of its parts it has. */
const groupName = (g: Pick<GroupRow, "molecule" | "strength" | "form">) =>
  [g.molecule, g.strength, g.form].filter(Boolean).join(" ");

/** The amount a column or bar shows on the basis: cost (₹) or units sold. */
const amountCol = (m: Measure): Col => (m.units ? { field: "qty", label: "Units sold", kind: "num" } : { field: "cost", label: "Cost", kind: "inr" });
const otherAmountCol = (m: Measure): Col => (m.units ? { field: "cost", label: "Cost", kind: "inr" } : { field: "qty", label: "Units sold", kind: "num" });

// Each list's columns per basis, built once (KpiTable rebuilds its columns when the array changes).
// Unit costs print to the paisa ("num", ₹ in the label), as the Prices tab prints unit prices.
const GROUP_COLS = perBasis((m): Col[] => [
  { field: "molecule", label: "Molecule" },
  { field: "strength", label: "Strength" },
  { field: "form", label: "Form" },
  { field: "brands", label: "Brands", kind: "num" },
  { field: "manufacturers", label: "Manufacturers", kind: "num" },
  amountCol(m),
  { field: "saving_indicative", label: "Indicative saving", kind: "inr" },
  { field: "saving_pct", label: "Saving as % of cost", kind: "pct2" },
  { field: "cheapest_desc", label: "Cheapest brand" },
  { field: "cheapest_manufacturer", label: "Cheapest brand's manufacturer" },
  { field: "cheapest_cost_per_unit", label: "Cheapest cost per unit (₹)", kind: "num" },
  { field: "dearest_cost_per_unit", label: "Dearest cost per unit (₹)", kind: "num" },
  { field: "spread", label: "Dearest ÷ cheapest", kind: "num" },
  { field: "cost_per_unit", label: "Average cost per unit (₹)", kind: "num" },
  otherAmountCol(m),
  { field: "mrp", label: "Revenue (MRP)", kind: "inr" },
  { field: "margin", label: "Margin", kind: "inr" },
  { field: "margin_pct", label: "Margin %", kind: "pct2" },
  { field: "units", label: "Hospitals", kind: "num" },
  { field: "segment_label", label: "Segment" },
  { field: "concentration", label: "Strength per mL or %", kind: "bool" },
  { field: "cheapest_material", label: "Cheapest brand's material code" },
  { field: "molecule_key", label: "Group key" },
]);
const PICKED_COL: Col = { field: "picked", label: "Picked in the search", kind: "bool" };
const BRAND_COLS = perBasis((m): Col[] => [
  { field: "material", label: "Material code" },
  { field: "material_desc", label: "Brand" },
  { field: "manufacturer", label: "Manufacturer" },
  { field: "cheapest", label: "Cheapest brand", kind: "bool" },
  { field: "below_floor", label: "Under the floor", kind: "bool" },
  amountCol(m),
  { field: "qty_share_pct", label: "Share of the group's units", kind: "pct2" },
  { field: "cost_per_unit", label: "Cost per unit (₹)", kind: "num" },
  { field: "saving_indicative", label: "Indicative saving", kind: "inr" },
  otherAmountCol(m),
  { field: "mrp", label: "Revenue (MRP)", kind: "inr" },
  { field: "margin", label: "Margin", kind: "inr" },
  { field: "margin_pct", label: "Margin %", kind: "pct2" },
  { field: "units", label: "Hospitals", kind: "num" },
]);
const unitCols = (m: Measure, oneBrand: boolean): Col[] => [
  { field: "hospital_name", label: "Hospital" },
  { field: "plant", label: "Plant" },
  { field: "region", label: "Region" },
  ...(oneBrand ? [] : [{ field: "brands", label: "Brands", kind: "num" } as Col]),
  amountCol(m),
  { field: "cost_per_unit", label: "Cost per unit (₹)", kind: "num" },
  { field: "saving_indicative", label: "Indicative saving", kind: "inr" },
  otherAmountCol(m),
  { field: "mrp", label: "Revenue (MRP)", kind: "inr" },
  { field: "margin", label: "Margin", kind: "inr" },
  { field: "margin_pct", label: "Margin %", kind: "pct2" },
];
const UNIT_COLS = { all: perBasis((m) => unitCols(m, false)), one: perBasis((m) => unitCols(m, true)) };

type BySegment = DuplicatesOverview["by_segment"][number];

/** The headline's key figures, on the answer's basis. */
function figures(d: DuplicatesOverview, m: Measure): KeyFigure[] {
  const h = d.headline;
  return [
    { label: "Groups", value: count(h.groups), note: `molecule, strength and form under ${d.min_brands} or more brands, of ${count(h.products)} products sold` },
    m.units
      ? { label: "Units sold in the groups", value: count(h.qty), note: `${lakhs(h.cost)} at cost` }
      : { label: "Cost of the groups", value: lakhs(h.cost), note: `${count(h.brands)} brands from ${count(h.manufacturers)} manufacturers` },
    { label: "Indicative saving", value: lakhs(h.saving_indicative), color: DUP_COL, note: `${pct(h.saving_pct, 1)} of the groups' cost, at each group's cheapest brand` },
    { label: "Not compared", value: lakhs(h.not_compared_cost), note: `${pct(h.not_compared_pct, 1)} of drug cost: no strength or form in its description` },
  ];
}

/** The open drill: the group (its key and name) and, on the hospitals tab, one brand or every one. */
type Drill = { key: string; name: string; tab: "brands" | "units"; brand: { material: string; name: string } | null };

export default function DuplicatesView({ filterParams, plant, basis, context }: {
  /** The tab's filters as query params (sectionParams), without Plant. */
  filterParams: Record<string, string>;
  plant: string;
  basis: Basis;
  /** The selection in words ("All hospitals · Aug-26"), for titles and file names. */
  context: string;
}) {
  const params = duplicatesParams(plant, filterParams, basis);
  const { data, error, stale } = useDuplicatesOverview(params);
  const [drill, setDrill] = useState<Drill | null>(null);
  const close = useCallback(() => setDrill(null), []);
  const open = (g: Pick<GroupRow, "molecule_key" | "molecule" | "strength" | "form">) =>
    setDrill({ key: g.molecule_key, name: groupName(g), tab: "brands", brand: null });

  if (error) return <Notice title="Couldn't load duplicate molecules">{error}</Notice>;
  if (!data) return <div className="p-6 text-[12px]" style={{ color: SUB }}>Loading duplicate molecules…</div>;

  // The overview's figures print in the answer's unit, never the switch's: while a new answer
  // loads the old one stays. The lists ask in the switch's own (their columns follow it).
  const m = measureFor(data.basis);
  const asked = measureFor(basis);
  const tableParams = { ...filterParams, ...basisParam(basis) };
  const segCols: DrawerCol<BySegment>[] = [
    { label: "Segment", align: "left", render: (r) => r.label, raw: (r) => r.label },
    { label: "Groups", render: (r) => count(r.groups), raw: (r) => r.groups },
    m.units
      ? { label: "Units sold", render: (r) => count(r.qty), raw: (r) => r.qty, unit: "units" }
      : { label: "Cost", render: (r) => rupeesExact(r.cost), raw: (r) => r.cost, unit: "₹" },
    { label: "Indicative saving", render: (r) => <b>{rupeesExact(r.saving_indicative)}</b>, raw: (r) => r.saving_indicative, unit: "₹" },
  ];
  const topTitle = m.units ? "Groups with the most units sold" : "Groups with the largest indicative saving";
  const topValue = (g: TopGroup) => (m.units ? g.qty : g.saving_indicative);

  return (
    <div className="space-y-4" style={{ opacity: stale ? 0.6 : 1, transition: "opacity .2s ease" }}>
      <Card>
        <Head label="Duplicate molecules: one molecule, several brands" badge={context}
          note={`A group is one molecule, strength and form sold under ${data.min_brands} or more brands. The cheapest brand is the lowest cost per unit among the brands with at least ${data.floor_pct}% of the group's units; the saving is ${INDICATIVE}: each hospital's units of the group bought at that cost per unit.`} />
        <KeyFigures figures={figures(data, m)} />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <Card>
            <Head label={topTitle} badge={m.units ? "units sold" : `₹ in lakhs · ${INDICATIVE}`}
              note="Click a group to see its brands and hospitals." />
            <RankBars color={DUP_COL} ariaLabel={`${topTitle}, ${context}`} empty="No molecule is sold under two or more brands in this selection."
              format={(v) => (m.units ? count(v) : lakhs(v))}
              rows={data.top.map((g) => ({
                key: g.molecule_key, label: groupName(g), sub: `${g.brands} brands · ${lakhs(g.cost)} at cost`,
                value: topValue(g), valueLabel: m.units ? count(g.qty) : lakhs(g.saving_indicative),
                aside: m.units ? `${lakhs(g.saving_indicative)} ${INDICATIVE} saving` : `${count(g.qty)} units`,
                onClick: () => open(g),
              }))} />
          </Card>
        </div>
        <Card>
          <Head label="Onco and non-onco" badge="exact rupees" note="The groups of each segment (the segment holding most of a group's cost)." />
          <DataTable context={context} rows={data.by_segment} rowKey={(r) => r.segment} cols={segCols}
            caption="Duplicate molecules by segment" minWidth={320} />
        </Card>
      </div>

      <Card>
        <Head label="Every group" badge={asked.units ? "largest units sold first" : `largest ${INDICATIVE} saving first`}
          note="One row per molecule, strength and form with two or more brands. Click a row to see its brands and hospitals. Export CSV writes every row the filters and the search match." />
        <KpiTable key={asked.basis} kpiKey="spend-duplicates-groups" endpoint={GROUPS_PATH} plant={plant}
          columns={GROUP_COLS[asked.basis]} extraParams={tableParams} onRowClick={(r) => open(r as unknown as GroupRow)} />
      </Card>

      {data.notes.length > 0 && (
        <ul className="text-[11.5px] leading-snug space-y-1 px-1" style={{ color: SUB }}>
          {data.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}

      <SlideOver open={drill != null} onClose={close} eyebrow={`Duplicate molecule · ${context}`} title={drill?.name ?? ""}
        sub={drill ? <GroupLine moleculeKey={drill.key} plant={plant} params={tableParams} m={asked} /> : undefined}>
        {drill && <DrillBody drill={drill} plant={plant} params={tableParams} m={asked} floorPct={data.floor_pct} onDrill={setDrill} />}
      </SlideOver>
    </div>
  );
}

/** The drill's line under the title: the group's figures, from the brands list's own answer. */
function GroupLine({ moleculeKey, plant, params, m }: { moleculeKey: string; plant: string; params: Record<string, string>; m: Measure }) {
  const head = useTableHead<{ group?: GroupRow }>(BRANDS_PATH, { Plant: plant, ...params, Molecule: moleculeKey });
  const g = head?.group;
  if (!g) return null;
  const amount = m.units ? `${count(g.qty)} units` : `${lakhs(g.cost)} at cost`;
  return (
    <span>
      {g.brands} brands · {amount} · cheapest {g.cheapest_desc ?? "—"} at {rupeesExact(g.cheapest_cost_per_unit)} a unit ·{" "}
      <b style={{ color: INK }}>{lakhs(g.saving_indicative)} {INDICATIVE} saving</b>
      {g.concentration ? " · strength per mL or %: pack sizes may differ" : ""}
    </span>
  );
}

const DRILL_TABS: { key: Drill["tab"]; label: string }[] = [{ key: "brands", label: "Brands" }, { key: "units", label: "Hospitals" }];
const ALL_BRANDS = "ALL";

/** The drill's tables: the group's brands, then its hospitals for every brand or one. */
function DrillBody({ drill, plant, params, m, floorPct, onDrill }: {
  drill: Drill; plant: string; params: Record<string, string>; m: Measure; floorPct: number; onDrill: (d: Drill) => void;
}) {
  const group = { ...params, Molecule: drill.key };
  const brand = drill.brand;
  return (
    <>
      <div className="flex items-center gap-2 flex-wrap mb-3">
        <Pills value={drill.tab} options={DRILL_TABS} onChange={(tab) => onDrill({ ...drill, tab })} title="Brands or hospitals" />
        {drill.tab === "units" && brand && (
          <Pills value={brand.material} title="Which brand"
            options={[{ key: ALL_BRANDS, label: "Every brand" }, { key: brand.material, label: brand.name }]}
            onChange={(k) => onDrill({ ...drill, brand: k === ALL_BRANDS ? null : brand })} />
        )}
      </div>
      {drill.tab === "brands" ? (
        <>
          <p className="text-[11.5px] mb-2" style={{ color: SUB }}>
            The cheapest brand is the lowest cost per unit among the brands with at least {floorPct}% of the group&apos;s units; a brand under that floor
            cannot set it. A brand&apos;s indicative saving = at each hospital, its units at the cheapest brand&apos;s cost per unit, less what they cost.
            {isSearching(params) ? " The search picks groups: every brand of the group is listed, the ones it picks marked." : ""} Click a brand to see its hospitals.
          </p>
          <KpiTable key={`${drill.key}|${m.basis}`} kpiKey="spend-duplicates-brands" endpoint={BRANDS_PATH} plant={plant}
            columns={isSearching(params) ? [PICKED_COL, ...BRAND_COLS[m.basis]] : BRAND_COLS[m.basis]} extraParams={group}
            onRowClick={(r) => onDrill({ ...drill, tab: "units", brand: { material: String(r.material), name: String(r.material_desc ?? r.material) } })} />
        </>
      ) : (
        <>
          <p className="text-[11.5px] mb-2" style={{ color: SUB }}>
            {brand ? `${brand.name} by hospital.` : "The group by hospital, every brand together."} A hospital&apos;s indicative saving is at the
            selection&apos;s cheapest brand (network standardisation).
          </p>
          <KpiTable key={`${drill.key}|${brand?.material ?? ALL_BRANDS}|${m.basis}`} kpiKey="spend-duplicates-units" endpoint={UNITS_PATH} plant={plant}
            columns={UNIT_COLS[brand ? "one" : "all"][m.basis]} extraParams={brand ? { ...group, Material: brand.material } : group} />
        </>
      )}
    </>
  );
}
