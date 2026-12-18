"use client";
// Volume vs Margin: the MRP-proxy margin per vendor-month, value-weighted, on outlier-clean goods
// receipt lines. Two answers for the hospital and material type chosen:
//   GET /kpi/vendor-volume-vs-margin        — the 200 vendor-months with the most receipt volume;
//   GET /kpi/vendor-volume-vs-margin-table  — every vendor-month (paged; asked for whole).
// The overall margin and the margin bands are rebuilt from EVERY vendor-month (MRP value =
// volume × selling price, cost value = volume × unit cost, summed), never from the top-200 slice,
// so they reconcile with the backend's own value-weighted figure.
//   band 1  the overall margin on the hero (MRP value − cost value, vendor-months, thin samples,
//           the top vendor's) · the largest vendor-months by volume with their margin
//   band 2  the vendor-months in each margin band
// then every vendor-month, thin samples flagged, not hidden.
import React from "react";
import { TbPercentage } from "react-icons/tb";
import Notice from "@/components/hcg/Notice";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { INK } from "@/components/portfolio/ledger/kit";
import { GOOD, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { countAbbr, inr, num } from "@/lib/kpiFormat";
import { GRN, pct1 } from "./shared";

type ChartRow = {
  Year: number; Month: string; "Vendor Name": string; "GRN Volume": number;
  "Unit Purchase Price": number | null; "Unit MRP Price": number | null;
  "Margin (%)": number | null; "Sample Size": number; Stable: boolean;
};
type TableRow = {
  year: number; period: string; vendorName: string; grnVolume: number;
  averageUnitCost: number; sellingPrice: number; margin: number | null;
  sampleSize: number; isStable: boolean;
};

const BANDS = [
  { label: "0–20%", lo: 0, hi: 20 }, { label: "20–40%", lo: 20, hi: 40 },
  { label: "40–60%", lo: 40, hi: 60 }, { label: "60–80%", lo: 60, hi: 80 },
  { label: "80–100%", lo: 80, hi: 100.001 },
];

/** The value-weighted margin and the bands, from every vendor-month. */
function aggregate(d: { data?: TableRow[]; total?: number }) {
  const rows = d?.data ?? [];
  let mrpValue = 0, costValue = 0, thin = 0;
  const buckets = BANDS.map((b) => ({ label: b.label, n: 0 }));
  for (const r of rows) {
    if (!r.isStable) thin += 1;
    if (r.margin == null) continue;
    mrpValue += (r.grnVolume || 0) * (r.sellingPrice || 0);
    costValue += (r.grnVolume || 0) * (r.averageUnitCost || 0);
    const i = BANDS.findIndex((b) => r.margin! >= b.lo && r.margin! < b.hi);
    if (i >= 0) buckets[i].n += 1;
  }
  return { mrpValue, costValue, n: d?.total ?? rows.length, thin, buckets };
}

const vendorMonth = (r: ChartRow) => `${r["Vendor Name"]} · ${String(r.Month).slice(0, 3)} ${r.Year}`;

const COLUMNS = [
  { field: "year", label: "Year" }, { field: "period", label: "Month" }, { field: "vendorName", label: "Vendor" },
  { field: "grnVolume", label: "GRN volume", kind: "num" as const }, { field: "averageUnitCost", label: "Average unit cost", kind: "inr" as const },
  { field: "sellingPrice", label: "Selling price (MRP)", kind: "inr" as const }, { field: "margin", label: "Margin %", kind: "pct" as const },
  { field: "sampleSize", label: "Sample size", kind: "num" as const }, { field: "isStable", label: "Stable (n≥5)", kind: "bool" as const },
];

export default function VendorMarginDetail() {
  const type = useMaterialType("procurement");
  const chart = useKpiAnswer<ChartRow[]>("/kpi/vendor-volume-vs-margin", type.params);
  const table = useKpiAnswer<{ data: TableRow[]; total: number }>("/kpi/vendor-volume-vs-margin-table", { page: "0", page_size: "20000", ...type.params });

  const about = (
    <p>MRP-proxy margin = (MRP value − cost value) ÷ MRP value, weighted by value, on the goods-receipt lines left after outliers are removed. A vendor-month with fewer than 5 clean receipt lines is a thin sample: flagged, not hidden.</p>
  );

  return (
    <KpiPage kpiKey="vendor-volume-vs-margin" source={GRN} type={type} about={about}>
      <KpiBand answer={table} what="the vendor margins" ariaLabel="Overall margin and the largest vendors" height={340}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(all) => {
          const agg = aggregate(all);
          const overall = agg.mrpValue > 0 ? ((agg.mrpValue - agg.costValue) / agg.mrpValue) * 100 : 0;
          const thinPct = agg.n > 0 ? Math.round((agg.thin / agg.n) * 100) : 0;
          const top = [...(chart.data ?? [])].sort((a, b) => (b["GRN Volume"] || 0) - (a["GRN Volume"] || 0));
          const lead = top[0];
          return (
            <>
              <KpiPanel id="overall" hero icon={TbPercentage} title="Overall margin" context="value-weighted" place={{ col: 1, span: 4, row: 1 }}
                label={`Overall MRP-proxy margin ${pct1(overall)} across ${num(agg.n)} vendor-months`}
                drawer={{ figures: [
                  { label: "Overall margin", value: pct1(overall) },
                  { label: "MRP value", value: rupeesExact(agg.mrpValue) },
                  { label: "Cost value", value: rupeesExact(agg.costValue) },
                  { label: "Vendor-months", value: num(agg.n) },
                  { label: "Thin samples (< 5 receipt lines)", value: `${thinPct}%`, note: `${num(agg.thin)} vendor-months` },
                  ...(lead ? [{ label: `Top vendor by volume · ${lead["Vendor Name"]}`, value: pct1(lead["Margin (%)"] ?? 0) }] : []),
                ], about }}>
                <FigureBody value={pct1(overall)} lines={[
                  `${inr(agg.mrpValue)} MRP value − ${inr(agg.costValue)} cost value`,
                  `${num(agg.n)} vendor-months · ${thinPct}% thin samples`,
                  ...(lead ? [`Top vendor by volume ${pct1(lead["Margin (%)"] ?? 0)}`] : []),
                ]} />
              </KpiPanel>
              <KpiPanel id="largest" title="Largest vendor-months by volume" context="their margin" place={{ col: 5, span: 8, row: 1 }}
                label="The vendor-months with the most receipt volume, and their margin"
                drawer={{ table: <DrawerTable title="The largest vendor-months" rows={top.slice(0, 50)} rowKey={vendorMonth} caption="Vendor-months by volume"
                  columns={[
                    { label: "Vendor-month", value: vendorMonth, text: true },
                    { label: "Receipt volume", value: (r) => num(r["GRN Volume"]), raw: (r) => r["GRN Volume"], unit: "units" },
                    { label: "Unit cost", value: (r) => (r["Unit Purchase Price"] == null ? "—" : rupeesExact(r["Unit Purchase Price"])), raw: (r) => r["Unit Purchase Price"], unit: "₹" },
                    { label: "Unit MRP", value: (r) => (r["Unit MRP Price"] == null ? "—" : rupeesExact(r["Unit MRP Price"])), raw: (r) => r["Unit MRP Price"], unit: "₹" },
                    { label: "Margin", value: (r) => (r["Margin (%)"] == null ? "—" : pct1(r["Margin (%)"])), raw: (r) => r["Margin (%)"], unit: "%" },
                    { label: "Sample", value: (r) => `${num(r["Sample Size"])}${r.Stable ? "" : " · thin"}`, text: true },
                  ]} />, about }}>
                {chart.status === "error" ? (
                  <Notice kind="error" title="The largest vendor-months did not load" onRetry={chart.retry}>{chart.error.message}</Notice>
                ) : (
                  <RankBars ariaLabel="Margin of the largest vendor-months" color={GOOD} format={(v) => `${v.toFixed(0)}%`}
                    rows={top.slice(0, 8).map((r) => ({ key: vendorMonth(r), label: vendorMonth(r), value: r["Margin (%)"] ?? 0, valueLabel: pct1(r["Margin (%)"] ?? 0), color: r.Stable ? GOOD : URGENCY.watch, hatched: !r.Stable, aside: `${countAbbr(r["GRN Volume"])} units${r.Stable ? "" : " · thin sample"}` }))} />
                )}
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={table} what="the margin bands" ariaLabel="Vendor-months by margin band" height={260}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(all) => {
          const agg = aggregate(all);
          return (
            <KpiPanel id="bands" title="Margin distribution" context={`${Math.round(agg.n ? (agg.thin / agg.n) * 100 : 0)}% thin samples`}
              place={{ col: 1, span: 12, row: 1 }} label="Vendor-months in each margin band"
              drawer={{ table: <DrawerTable title="Every band" rows={agg.buckets} rowKey={(b) => b.label} caption="Vendor-months by margin band"
                columns={[{ label: "Margin", value: (b) => b.label, text: true }, { label: "Vendor-months", value: (b) => num(b.n), raw: (b) => b.n }]} /> }}>
              <RankBars ariaLabel="Vendor-months by margin band" color={INK} format={countAbbr}
                rows={agg.buckets.map((b) => ({ key: b.label, label: b.label, value: b.n, valueLabel: `${num(b.n)} vendor-months` }))} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <TableCard title="Every vendor-month" note="Thin samples are flagged in the Sample Size and Stable columns: check them before trusting a margin." kpiKey="vendor-volume-vs-margin"
        endpoint="/kpi/vendor-volume-vs-margin-table" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
