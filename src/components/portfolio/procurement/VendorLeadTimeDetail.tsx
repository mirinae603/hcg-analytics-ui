"use client";
// Lead Time: how long vendors take from purchase order to goods receipt.
//   band 1  the median vendor lead time on the hero (the share of receipt lines within 7 days,
//           vendors, the fastest and slowest) · the receipt lines by lead-time band
//   band 2  the fastest vendors · the slowest (with at least 20 receipt lines)
// then every vendor. Answer: GET /kpi/vendor-lead-time/insights for the hospital chosen. No
// material type: this KPI refuses a type cut (re-applying its line gate inside a type would change
// which vendors it counts), so the page offers none.
import React from "react";
import { TbTruckDelivery } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { GOOD, LOSS, MEASURE } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { countAbbr, num } from "@/lib/kpiFormat";
import { GRN, days, pct1 } from "./shared";

type Vendor = { name: string; days: number; lines: number };
type Insights = {
  totals?: { median?: number; under7?: number; vendors?: number; fastest?: Vendor | null; slowest?: Vendor | null };
  dist?: { label: string; lines: number; vendors: number }[];
  slow?: Vendor[];
  fast?: Vendor[];
};

const COLUMNS = [
  { field: "vendor_name", label: "Vendor" }, { field: "avg_lead_time_days", label: "Avg (d)", kind: "num" as const },
  { field: "median_lead_time_days", label: "Median (d)", kind: "num" as const }, { field: "gr_lines", label: "GR lines", kind: "num" as const },
];

export default function VendorLeadTimeDetail() {
  const answer = useKpiAnswer<Insights>("/kpi/vendor-lead-time/insights");

  const about = (
    <p>Days from the purchase order to the goods receipt, per receipt line; each vendor&apos;s figure is its median. On-time is the share of receipt lines received within 7 days. The slowest list keeps vendors with at least 20 receipt lines.</p>
  );
  const vendorTable = (rows: Vendor[], title: string) => (
    <DrawerTable title={title} rows={rows} rowKey={(v) => v.name} caption={title}
      columns={[
        { label: "Vendor", value: (v) => v.name, text: true },
        { label: "Median lead time", value: (v) => days(v.days), raw: (v) => v.days },
        { label: "Receipt lines", value: (v) => num(v.lines), raw: (v) => v.lines },
      ]} />
  );

  return (
    <KpiPage kpiKey="vendor-lead-time" source={GRN} about={about}>
      <KpiBand answer={answer} what="the lead times" ariaLabel="Median lead time and the delivery bands" height={250}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const dist = d.dist ?? [];
          const lines = dist.reduce((s, b) => s + b.lines, 0);
          return (
            <>
              <KpiPanel id="median" hero icon={TbTruckDelivery} title="Median lead time" context="PO → GR" place={{ col: 1, span: 4, row: 1 }}
                label={`Median vendor lead time ${days(Number(t.median ?? 0))}; ${pct1(Number(t.under7 ?? 0))} of receipt lines within 7 days`}
                drawer={{ figures: [
                  { label: "Median lead time", value: days(Number(t.median ?? 0)) },
                  { label: "On time (within 7 days)", value: pct1(Number(t.under7 ?? 0)), note: "share of receipt lines", color: GOOD },
                  { label: "Vendors", value: num(Number(t.vendors ?? 0)) },
                  ...(t.fastest ? [{ label: `Fastest · ${t.fastest.name}`, value: days(t.fastest.days) }] : []),
                  ...(t.slowest ? [{ label: `Slowest · ${t.slowest.name}`, value: days(t.slowest.days), color: LOSS }] : []),
                ], about }}>
                <FigureBody value={days(Number(t.median ?? 0))} lines={[
                  `${pct1(Number(t.under7 ?? 0))} on time: receipt lines within 7 days`,
                  `${num(Number(t.vendors ?? 0))} vendors`,
                ]} />
              </KpiPanel>
              <KpiPanel id="bands" title="Delivery speed" context="receipt lines, fast → slow" place={{ col: 5, span: 8, row: 1 }}
                label="Goods-receipt lines in each lead-time band"
                drawer={{ table: <DrawerTable title="Every band" rows={dist} rowKey={(b) => b.label} caption="Receipt lines by lead-time band"
                  columns={[
                    { label: "Lead time", value: (b) => b.label, text: true },
                    { label: "Receipt lines", value: (b) => num(b.lines), raw: (b) => b.lines },
                    { label: "Share", value: (b) => pct1(lines ? (b.lines / lines) * 100 : 0), raw: (b) => (lines ? (b.lines / lines) * 100 : null), unit: "%" },
                    { label: "Vendors", value: (b) => num(b.vendors), raw: (b) => b.vendors },
                  ]} /> }}>
                <RankBars ariaLabel="Receipt lines by lead-time band" color={MEASURE} format={countAbbr}
                  rows={dist.map((b) => ({ key: b.label, label: b.label, value: b.lines, valueLabel: `${countAbbr(b.lines)} lines`, aside: `${pct1(lines ? (b.lines / lines) * 100 : 0)} · ${num(b.vendors)} vendors` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the fastest and slowest vendors" ariaLabel="The fast lane and the slow lane" height={320}
        places={[{ col: 1, span: 6, row: 1 }, { col: 7, span: 6, row: 1 }]}>
        {(d) => (
          <>
            <KpiPanel id="fast" title="Fastest suppliers" context="shortest median lead time" place={{ col: 1, span: 6, row: 1 }}
              label="The vendors with the shortest median lead time" drawer={{ table: vendorTable(d.fast ?? [], "Fastest suppliers") }}>
              <RankBars ariaLabel="Median lead time of the fastest vendors" color={GOOD} format={(v) => `${v.toFixed(0)}d`}
                rows={(d.fast ?? []).map((v) => ({ key: v.name, label: v.name, value: v.days, valueLabel: days(v.days), aside: `${countAbbr(v.lines)} lines` }))} />
            </KpiPanel>
            <KpiPanel id="slow" title="Slowest suppliers" context="≥ 20 receipt lines each" place={{ col: 7, span: 6, row: 1 }}
              label="The vendors with the longest median lead time" drawer={{ table: vendorTable(d.slow ?? [], "Slowest suppliers") }}>
              <RankBars ariaLabel="Median lead time of the slowest vendors" color={LOSS} format={(v) => `${v.toFixed(0)}d`}
                rows={(d.slow ?? []).map((v) => ({ key: v.name, label: v.name, value: v.days, valueLabel: days(v.days), aside: `${countAbbr(v.lines)} lines` }))} />
            </KpiPanel>
          </>
        )}
      </KpiBand>

      <TableCard title="Every vendor's lead time" note="Sort, search and export below." kpiKey="vendor-lead-time" columns={COLUMNS} />
    </KpiPage>
  );
}
