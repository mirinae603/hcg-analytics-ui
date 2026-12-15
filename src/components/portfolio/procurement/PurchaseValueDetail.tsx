"use client";
// Purchase Value: what HCG spends on purchase orders, on what and with whom.
//   band 1  the total spend on the hero (PO lines, vendors, average PO value) · the spend each month
//   band 2  the spend map by PO category (blocks sized by spend; each opens its vendors)
//   band 3  the largest vendors · the spend by hospital
// then every PO line. Answer: GET /kpi/purchase-value/insights for the hospital and material type
// chosen. The PO "category" is the spend taxonomy (antineoplastic, capitals…), a different list
// from the material type in the strip.
import React from "react";
import { TbCoin } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { Treemap } from "@/components/portfolio/ledger/treemap";
import { SERIES, seriesCol } from "@/components/portfolio/ledger/kit";
import { MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { PO, pct1 } from "./shared";

type Insights = {
  totals?: { spend?: number; lines?: number; qty?: number; avg_po?: number; vendors?: number };
  timeline?: { label: string; month: string; value: number }[];
  categories?: { name: string; value: number; lines: number; uncat: boolean }[];
  vendors?: { name: string; value: number; share: number; lines: number }[];
  plants?: { plant: string; value: number; vendors: number; lines: number }[];
};

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "vendor_name", label: "Vendor" }, { field: "category", label: "Category" },
  { field: "month", label: "Month" }, { field: "purchase_value", label: "Spend", kind: "inr" as const },
  { field: "purchase_qty", label: "Qty", kind: "num" as const }, { field: "po_lines", label: "PO lines", kind: "num" as const },
];

export default function PurchaseValueDetail() {
  const type = useMaterialType("procurement");
  const answer = useKpiAnswer<Insights>("/kpi/purchase-value/insights", type.params);
  const plants = usePlantNames();
  const name = (c: string) => plants[c] ?? c;
  const vendorsOf = useDrillDrawer({ kpi: "purchase-value", dim: "category", by: "vendor", measure: "purchase_value", noun: "vendors", dimLabel: "Spend category", format: inr, type: type.type });

  const about = (
    <p>Purchase-order value excluding tax, for the months of purchase orders held. The spend map uses the PO&apos;s own category (the spend taxonomy); the type in the strip is the material type, a different list.</p>
  );

  return (
    <KpiPage kpiKey="purchase-value" source={PO} type={type} about={about}>
      <KpiBand answer={answer} what="the purchase value" ariaLabel="Total spend and the months" height={260}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const tl = d.timeline ?? [];
          return (
            <>
              <KpiPanel id="spend" hero icon={TbCoin} title="Total spend" context="PO value" place={{ col: 1, span: 4, row: 1 }}
                label={`Total procurement spend ${inr(Number(t.spend ?? 0))}, ${num(Number(t.lines ?? 0))} PO lines, ${num(Number(t.vendors ?? 0))} vendors`}
                drawer={{ figures: [
                  { label: "Total spend", value: rupeesExact(Number(t.spend ?? 0)) },
                  { label: "PO lines", value: num(Number(t.lines ?? 0)) },
                  { label: "Vendors", value: num(Number(t.vendors ?? 0)) },
                  { label: "Average PO value", value: rupeesExact(Number(t.avg_po ?? 0)) },
                  { label: "Quantity ordered", value: num(Number(t.qty ?? 0)) },
                ], about }}>
                <FigureBody value={inr(Number(t.spend ?? 0))} lines={[
                  `${countAbbr(Number(t.lines ?? 0))} PO lines · ${countAbbr(Number(t.vendors ?? 0))} vendors`,
                  `Average PO value ${inr(Number(t.avg_po ?? 0))}`,
                ]} />
              </KpiPanel>
              <KpiPanel id="months" title="Spend each month" place={{ col: 5, span: 8, row: 1 }} label="Purchase value each month"
                drawer={{ table: <DrawerTable title="Each month" rows={tl} rowKey={(m) => m.month} caption="Purchase value by month"
                  columns={[{ label: "Month", value: (m) => m.month, text: true }, { label: "Spend", value: (m) => rupeesExact(m.value), raw: (m) => m.value, unit: "₹" }]} /> }}>
                <MonthCombo ariaLabel="Purchase value each month" format={inr}
                  series={[{ key: "value", label: "Spend", color: MEASURE }]}
                  months={tl.map((m) => ({ key: m.month, label: m.label, values: { value: m.value } }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the spend by category" ariaLabel="Spend map by PO category" height={360}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(d) => {
          const cats = d.categories ?? [];
          const spend = Number(d.totals?.spend ?? 0);
          const uncat = cats.find((c) => c.uncat)?.value ?? 0;
          return (
            <KpiPanel id="map" interactive title="Spend map" context={`${pct1(spend ? (1 - uncat / spend) * 100 : 0)} classified`}
              place={{ col: 1, span: 12, row: 1 }} label="Purchase value by PO category, blocks sized by spend"
              drawer={{ table: <DrawerTable title="Every category" rows={cats} rowKey={(c) => c.name} caption="Purchase value by PO category"
                columns={[
                  { label: "Category", value: (c) => catName(c.name), text: true },
                  { label: "Spend", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                  { label: "Share", value: (c) => pct1(spend ? (c.value / spend) * 100 : 0), raw: (c) => (spend ? (c.value / spend) * 100 : null), unit: "%" },
                  { label: "PO lines", value: (c) => num(c.lines), raw: (c) => c.lines },
                ]} />, about }}>
              <Treemap ariaLabel="Purchase value by PO category" format={inr}
                groups={cats.filter((c) => c.value > 0).slice(0, SERIES.length).map((c, i) => ({ key: c.name, label: catName(c.name), value: c.value, color: c.uncat ? PLAIN : seriesCol(i) }))}
                blockAction={(g) => ({ label: "show its vendors", run: () => vendorsOf.open(g.key, g.label) })} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the vendors and hospitals" ariaLabel="Largest vendors and spend by hospital" height={320}
        places={[{ col: 1, span: 6, row: 1 }, { col: 7, span: 6, row: 1 }]}>
        {(d) => {
          const vendors = d.vendors ?? [], rows = d.plants ?? [];
          return (
            <>
              <KpiPanel id="vendors" title="Top vendors" context="largest suppliers by spend" place={{ col: 1, span: 6, row: 1 }} label="The largest vendors by spend"
                drawer={{ table: <DrawerTable title="The largest vendors" rows={vendors} rowKey={(v) => v.name} caption="Spend by vendor"
                  columns={[
                    { label: "Vendor", value: (v) => v.name, text: true },
                    { label: "Spend", value: (v) => rupeesExact(v.value), raw: (v) => v.value, unit: "₹" },
                    { label: "Share", value: (v) => pct1(v.share), raw: (v) => v.share, unit: "%" },
                    { label: "PO lines", value: (v) => num(v.lines), raw: (v) => v.lines },
                  ]} /> }}>
                <RankBars ariaLabel="Spend by vendor" color={MEASURE} format={inr}
                  rows={vendors.slice(0, 6).map((v) => ({ key: v.name, label: v.name, value: v.value, valueLabel: inr(v.value), aside: `${pct1(v.share)} · ${countAbbr(v.lines)} lines` }))} />
              </KpiPanel>
              <KpiPanel id="hospitals" title="Spend by hospital" context="where purchasing happens" place={{ col: 7, span: 6, row: 1 }} label="Purchase value by hospital"
                drawer={{ table: <DrawerTable title="Every hospital" rows={rows} rowKey={(r) => r.plant} caption="Spend by hospital"
                  columns={[
                    { label: "Hospital", value: (r) => name(r.plant), text: true },
                    { label: "Spend", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                    { label: "Vendors", value: (r) => num(r.vendors), raw: (r) => r.vendors },
                    { label: "PO lines", value: (r) => num(r.lines), raw: (r) => r.lines },
                  ]} /> }}>
                <RankBars ariaLabel="Spend by hospital" color={MEASURE} format={inr}
                  rows={rows.slice(0, 6).map((r) => ({ key: r.plant, label: name(r.plant), value: r.value, valueLabel: inr(r.value), aside: `${r.vendors} vendors · ${countAbbr(r.lines)} lines` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every PO line" note="Sort, search and export below." kpiKey="purchase-value" columns={COLUMNS} type={type.type} />
      {vendorsOf.drawer}
    </KpiPage>
  );
}
