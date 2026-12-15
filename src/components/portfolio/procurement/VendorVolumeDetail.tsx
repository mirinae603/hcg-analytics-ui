"use client";
// Vendor Volume: how concentrated the purchase-order spend is across vendors.
//   band 1  the top-5 share on the hero (vendors, how many reach 80%, HHI) · the spend split into
//           the largest vendor, vendors 2–5, 6–10 and the rest
//   band 2  each vendor's share with the running total · the largest suppliers by spend
// then every hospital × vendor. Answer: GET /kpi/vendor-volume-contribution/insights for the
// hospital and material type chosen.
import React from "react";
import { TbBuildingFactory2 } from "react-icons/tb";
import { PartBar, RankBars } from "@/components/portfolio/ledger/bars";
import { seriesCol } from "@/components/portfolio/ledger/kit";
import { MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { countAbbr, inr, num } from "@/lib/kpiFormat";
import { PO, pct1 } from "./shared";

type Vendor = { name: string; value: number; share: number; cum: number; lines: number };
type Insights = { totals?: { vendors?: number; total?: number; top1?: number; top5?: number; top10?: number; n80?: number; hhi?: number }; vendors?: Vendor[] };

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "vendor_name", label: "Vendor" },
  { field: "vendor_value", label: "Spend", kind: "inr" as const }, { field: "vendor_qty", label: "Qty", kind: "num" as const },
  { field: "po_lines", label: "PO lines", kind: "num" as const }, { field: "value_share_pct", label: "Share %", kind: "num" as const },
];

export default function VendorVolumeDetail() {
  const type = useMaterialType("procurement");
  const answer = useKpiAnswer<Insights>("/kpi/vendor-volume-contribution/insights", type.params);

  const about = (
    <p>Each vendor&apos;s share of the purchase-order spend, largest first, and the running total. HHI (the Herfindahl–Hirschman index) is the sum of the squared shares: the higher, the more the spend leans on a few vendors.</p>
  );
  const vendorTable = (rows: Vendor[]) => (
    <DrawerTable title="The vendors" rows={rows} rowKey={(v) => v.name} caption="Spend by vendor"
      columns={[
        { label: "Vendor", value: (v) => v.name, text: true },
        { label: "Spend", value: (v) => rupeesExact(v.value), raw: (v) => v.value, unit: "₹" },
        { label: "Share", value: (v) => pct1(v.share), raw: (v) => v.share, unit: "%" },
        { label: "Running total", value: (v) => pct1(v.cum), raw: (v) => v.cum, unit: "%" },
        { label: "PO lines", value: (v) => num(v.lines), raw: (v) => v.lines },
      ]} />
  );

  return (
    <KpiPage kpiKey="vendor-volume-contribution" source={PO} type={type} about={about}>
      <KpiBand answer={answer} what="the vendor concentration" ariaLabel="Concentration and the spend split" height={210}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const top1 = Number(t.top1 ?? 0), top5 = Number(t.top5 ?? 0), top10 = Number(t.top10 ?? 0), total = Number(t.total ?? 0);
          const parts = [
            { key: "top1", label: "Largest vendor", share: top1, color: seriesCol(0) },
            { key: "top5", label: "Vendors 2–5", share: Math.max(0, top5 - top1), color: seriesCol(1) },
            { key: "top10", label: "Vendors 6–10", share: Math.max(0, top10 - top5), color: seriesCol(2) },
            { key: "rest", label: "All others", share: Math.max(0, 100 - top10), color: PLAIN },
          ];
          return (
            <>
              <KpiPanel id="concentration" hero icon={TbBuildingFactory2} title="Top-5 share" place={{ col: 1, span: 4, row: 1 }}
                label={`The five largest vendors hold ${pct1(top5)} of the spend; ${num(Number(t.n80 ?? 0))} vendors reach 80%`}
                drawer={{ figures: [
                  { label: "Largest vendor", value: pct1(top1) }, { label: "Top 5", value: pct1(top5) }, { label: "Top 10", value: pct1(top10) },
                  { label: "Vendors to reach 80%", value: num(Number(t.n80 ?? 0)), note: `of ${num(Number(t.vendors ?? 0))}` },
                  { label: "HHI", value: Number(t.hhi ?? 0).toFixed(0) }, { label: "Spend", value: rupeesExact(total) },
                ], about }}>
                <FigureBody value={pct1(top5)} lines={[`${num(Number(t.vendors ?? 0))} vendors · ${num(Number(t.n80 ?? 0))} reach 80% of spend`, `HHI ${Number(t.hhi ?? 0).toFixed(0)} · ${inr(total)} spend`]} />
              </KpiPanel>
              <KpiPanel id="split" title="How the spend splits" place={{ col: 5, span: 8, row: 1 }}
                label={`Largest vendor ${pct1(top1)}, vendors 2 to 5 ${pct1(top5 - top1)}, 6 to 10 ${pct1(top10 - top5)}, the rest ${pct1(100 - top10)}`}
                drawer={{ figures: parts.map((p) => ({ label: p.label, value: pct1(p.share), note: rupeesExact((p.share / 100) * total), color: p.color })) }}>
                <div className="flex h-full flex-col justify-center">
                  <PartBar ariaLabel="The spend split across vendors" whole="the purchase-order spend"
                    parts={parts.map((p) => ({ key: p.key, label: p.label, share: p.share, valueLabel: inr((p.share / 100) * total), color: p.color }))} />
                </div>
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the vendors" ariaLabel="Vendor shares and the largest suppliers" height={360}
        places={[{ col: 1, span: 6, row: 1 }, { col: 7, span: 6, row: 1 }]}>
        {(d) => {
          const vendors = d.vendors ?? [];
          return (
            <>
              <KpiPanel id="pareto" title="Spend concentration" context="share · running total" place={{ col: 1, span: 6, row: 1 }}
                label="Each vendor's share of spend with the running total" drawer={{ table: vendorTable(vendors), about }}>
                <RankBars ariaLabel="Each vendor's share of spend" color={MEASURE} format={(v) => `${v.toFixed(0)}%`}
                  rows={vendors.map((v) => ({ key: v.name, label: v.name, value: v.share, valueLabel: pct1(v.share), aside: `running ${pct1(v.cum)}` }))} />
              </KpiPanel>
              <KpiPanel id="leaders" title="Largest suppliers" context="by spend" place={{ col: 7, span: 6, row: 1 }}
                label="The largest suppliers by spend" drawer={{ table: vendorTable(vendors) }}>
                <RankBars ariaLabel="Spend by vendor" color={MEASURE} format={inr}
                  rows={vendors.slice(0, 10).map((v) => ({ key: v.name, label: v.name, value: v.value, valueLabel: inr(v.value), aside: `${countAbbr(v.lines)} PO lines` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every hospital and vendor" note="Sort, search and export below." kpiKey="vendor-volume-contribution" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
