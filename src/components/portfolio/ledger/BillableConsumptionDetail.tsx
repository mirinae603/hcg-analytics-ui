"use client";
// Billable vs Non-Billable Consumption: two catalogues (KpiPage, v10 slice 4d). The billed
// catalogue and the internally issued one barely overlap: most materials are either sold to a
// patient or consumed by the hospital, rarely both. So the hero splits the same three buckets
// twice, by rupees (where "Billed only" dominates) and by how many materials (where "Internal
// only" is nearly as large); that disagreement is the finding.
//   band 1  the material cost (hero) · the two catalogues: the three buckets by rupees and by count
//   band 2  each bucket's internal cost (open one for its materials) · the overlap, by what is not
//           recovered · never billed, pure absorption
// then every material. Answers, network-wide (the table has no hospital or month), for the
// material type chosen: GET /kpi/billable-consumption by scope, its table's scope counts
// (facets=only; a failure leaves the counts out, never 0) and the 400 largest materials for the
// two ladders. Internal cost is never subtracted from billed margin.
import React, { useMemo } from "react";
import { TbReceipt2 } from "react-icons/tb";
import { PartBar, RankBars } from "@/components/portfolio/ledger/bars";
import { GOOD, LOSS, MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { byKey } from "@/lib/kpiRegistry";
import { catName, inr, num } from "@/lib/kpiFormat";
import { BILLING, pct1 } from "@/components/portfolio/procurement/consumption";
import { scopeCounts, type Facets } from "./billing";

type ScopeRow = { scope: string; billed_cost?: number; internal_cost?: number; total_material_cost?: number };
type Material = { material: string; material_desc: string; material_group?: string; scope: string; internal_cost: number; billed_cost: number; billable_share_pct: number };

const BUCKETS = [
  { key: "Billed only", blurb: "sold to a patient, never issued internally", color: GOOD },
  { key: "Both", blurb: "sold and issued internally: the overlap", color: PLAIN },
  { key: "Internal only", blurb: "consumed by the hospital, never billed", color: LOSS },
] as const;
/** The materials each ladder ranks. */
const LADDER = 8;
/** The materials fetched to rank the ladders (plenty for the tail). */
const SAMPLE = "400";

export default function BillableConsumptionDetail() {
  const type = useMaterialType("billing");
  const scope = useKpiAnswer<ScopeRow[]>("/kpi/billable-consumption", { group_by: "scope", measures: "billed_cost,internal_cost,total_material_cost", ...type.params }, { byHospital: false });
  const facets = useKpiAnswer<Facets>("/kpi/billable-consumption/table", { facets: "only", ...type.params }, { byHospital: false });
  const sample = useKpiAnswer<{ data?: Material[] }>("/kpi/billable-consumption/table", { page: "0", page_size: SAMPLE, sort_field: "total_material_cost", sort_order: "desc" }, { byHospital: false });
  const kpi = byKey("billable-consumption");
  const drill = useDrillDrawer({ kpi: "billable-consumption", dim: "scope", measure: "internal_cost", noun: "materials", dimLabel: "Scope · internal cost", format: inr, type: type.type });
  const counts = facets.status === "ready" ? scopeCounts(facets.data) : null;
  const known = counts != null;

  const buckets = useMemo(() => BUCKETS.map((b) => {
    const f = (scope.data ?? []).find((x) => x.scope === b.key);
    return { ...b, money: Number(f?.total_material_cost || 0), billed: Number(f?.billed_cost || 0), internal: Number(f?.internal_cost || 0), count: counts?.[b.key] ?? 0 };
  }), [scope.data, counts]);
  const rows = sample.data?.data ?? [];
  const ladder = (bucket: string) => rows.filter((r) => r.scope === bucket).sort((a, b) => b.internal_cost - a.internal_cost).slice(0, LADDER);
  const totalMoney = buckets.reduce((s, b) => s + b.money, 0);
  const totalCount = buckets.reduce((s, b) => s + b.count, 0);
  const share = (v: number, of: number) => (of ? (v / of) * 100 : 0);
  const topOf = (key: string) => (known ? `top ${LADDER} of ${num(counts?.[key] ?? 0)}` : `top ${LADDER}`);
  const internalOnly = buckets[2];

  const about = (
    <>
      <p>Each material&apos;s cost over the billing months, put in one of three buckets: billed only, both, or internal only (issued to a cost centre with no patient bill anywhere in the window).</p>
      <p className="mt-2">Internal cost is never subtracted from billed margin. The table has no month or hospital cut.</p>
    </>
  );
  const bucketTable = (
    <DrawerTable title="The three buckets" rows={buckets} rowKey={(b) => b.key} caption="Material cost and count by billing scope"
      columns={[
        { label: "Bucket", value: (b) => b.key, text: true },
        { label: "Material cost", value: (b) => rupeesExact(b.money), raw: (b) => b.money, unit: "₹" },
        { label: "Share of cost", value: (b) => pct1(share(b.money, totalMoney)), raw: (b) => share(b.money, totalMoney), unit: "%" },
        { label: "Billed cost", value: (b) => rupeesExact(b.billed), raw: (b) => b.billed, unit: "₹" },
        { label: "Internal cost", value: (b) => rupeesExact(b.internal), raw: (b) => b.internal, unit: "₹" },
        ...(known ? [
          { label: "Materials", value: (b: typeof buckets[number]) => num(b.count), raw: (b: typeof buckets[number]) => b.count },
          { label: "Share of materials", value: (b: typeof buckets[number]) => pct1(share(b.count, totalCount)), raw: (b: typeof buckets[number]) => share(b.count, totalCount), unit: "%" as const },
        ] : []),
      ]} />
  );
  const materialTable = (title: string, list: Material[], recovered: boolean) => (
    <DrawerTable title={title} rows={list} rowKey={(r) => r.material} caption={title}
      columns={[
        { label: "Material", value: (r) => r.material_desc, text: true },
        { label: "Group", value: (r) => (r.material_group ? catName(r.material_group) : "—"), text: true },
        { label: "Internal cost", value: (r) => rupeesExact(r.internal_cost), raw: (r) => r.internal_cost, unit: "₹" },
        ...(recovered ? [
          { label: "Billed cost", value: (r: Material) => rupeesExact(r.billed_cost), raw: (r: Material) => r.billed_cost, unit: "₹" as const },
          { label: "Share billed", value: (r: Material) => pct1(r.billable_share_pct), raw: (r: Material) => r.billable_share_pct, unit: "%" as const },
        ] : []),
      ]} />
  );

  return (
    <KpiPage kpiKey="billable-consumption" source={BILLING} type={type} hospital={false} about={about}>
      <KpiBand answer={scope} what="the billable split" ariaLabel="Material cost, and the two catalogues" height={260}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {() => (
          <>
            <KpiPanel id="cost" hero icon={TbReceipt2} title="Material cost" context="billing months" place={{ col: 1, span: 4, row: 1 }}
              label={`Material cost ${inr(totalMoney)}${known ? ` across ${num(totalCount)} materials` : ""}; internal only is ${pct1(share(internalOnly.money, totalMoney))} of the cost`}
              drawer={{ figures: [
                { label: "Material cost", value: rupeesExact(totalMoney) },
                ...(known ? [
                  { label: "Materials", value: num(totalCount) },
                  { label: "Never billed", value: pct1(share(internalOnly.count, totalCount)), note: `of materials, ${pct1(share(internalOnly.money, totalMoney))} of the cost` },
                  { label: "On both sides", value: num(buckets[1].count), note: "materials billed and issued internally" },
                ] : []),
              ], table: bucketTable, about }}>
              <FigureBody value={inr(totalMoney)} lines={known ? [
                `across ${num(totalCount)} materials`,
                `${pct1(share(internalOnly.count, totalCount))} of materials never billed, ${pct1(share(internalOnly.money, totalMoney))} of the cost`,
                `only ${num(buckets[1].count)} on both sides`,
              ] : ["How many materials sit in each bucket could not be loaded, so the counts are left out."]} />
            </KpiPanel>
            <KpiPanel id="catalogues" title="Two catalogues" context="by rupees and by count" place={{ col: 5, span: 8, row: 1 }}
              label="The three buckets by material cost and by number of materials"
              drawer={{ table: bucketTable }}>
              <div className="flex h-full flex-col justify-center gap-4">
                <div>
                  <p className="mb-1.5 text-meta font-semibold text-sub">By rupees: material cost</p>
                  <PartBar ariaLabel="Material cost by billing scope" whole={`the material cost, ${inr(totalMoney)}`}
                    parts={buckets.map((b) => ({ key: b.key, label: b.key, share: share(b.money, totalMoney), valueLabel: inr(b.money), color: b.color }))} />
                </div>
                {known ? (
                  <div>
                    <p className="mb-1.5 text-meta font-semibold text-sub">By count: number of materials</p>
                    <PartBar ariaLabel="Number of materials by billing scope" whole={`${num(totalCount)} materials`}
                      parts={buckets.map((b) => ({ key: b.key, label: b.key, share: share(b.count, totalCount), valueLabel: `${num(b.count)} materials`, color: b.color }))} />
                  </div>
                ) : <p className="text-body-sm text-sub">Material counts could not be loaded.</p>}
              </div>
            </KpiPanel>
          </>
        )}
      </KpiBand>

      <KpiBand answer={sample} what="the materials in each bucket" ariaLabel="Internal cost by bucket, the overlap and the never-billed" height={330}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {() => {
          const overlap = ladder("Both"), never = ladder("Internal only");
          return (
            <>
              <KpiPanel id="buckets" interactive title="Internal cost by bucket" context="open one for its materials" place={{ col: 1, span: 4, row: 1 }}
                label="Internal (unrecovered) cost in each bucket; open a bucket for its materials"
                drawer={{ table: bucketTable }}>
                <RankBars ariaLabel="Internal cost by billing scope" color={MEASURE} format={inr}
                  rows={buckets.map((b) => ({ key: b.key, label: b.key, sub: b.blurb, value: b.internal, valueLabel: inr(b.internal), color: b.color, onClick: () => drill.open(b.key, b.key) }))} />
              </KpiPanel>
              <KpiPanel id="overlap" title="The overlap" context={topOf("Both")} place={{ col: 5, span: 4, row: 1 }}
                label="Materials issued internally and billed, by internal (unrecovered) cost, with the share of each one's cost that is billed"
                drawer={{ table: materialTable("The overlap, by internal cost", overlap, true),
                  about: <p>Materials issued internally and also billed. The bar is the internal (unrecovered) cost; the line under it says how much of that material&apos;s cost is billed.</p> }}>
                <RankBars ariaLabel="Internal cost of the overlap materials" color={PLAIN} format={inr}
                  rows={overlap.map((r) => ({ key: r.material, label: r.material_desc, value: r.internal_cost, valueLabel: inr(r.internal_cost), aside: `${pct1(r.billable_share_pct)} billed` }))} />
              </KpiPanel>
              <KpiPanel id="never" title="Never billed" context={topOf("Internal only")} place={{ col: 9, span: 4, row: 1 }}
                label="Materials issued to cost centres with no patient bill anywhere in the window, by internal cost"
                drawer={{ table: materialTable("Never billed, by internal cost", never, false),
                  about: <p>Materials issued to cost centres with no patient bill anywhere in the window. Hatched because none of it is recovered.</p> }}>
                <RankBars ariaLabel="Internal cost of the never-billed materials" color={LOSS} format={inr}
                  rows={never.map((r) => ({ key: r.material, label: r.material_desc, sub: r.material_group ? catName(r.material_group) : undefined, value: r.internal_cost, valueLabel: inr(r.internal_cost) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>
      {drill.drawer}

      {kpi && <TableCard title="Every material" note={known ? `${num(totalCount)} materials. Sort, search and export below.` : "Sort, search and export below."}
        kpiKey="billable-consumption" columns={kpi.columns} type={type.type} byHospital={false} />}
    </KpiPage>
  );
}
