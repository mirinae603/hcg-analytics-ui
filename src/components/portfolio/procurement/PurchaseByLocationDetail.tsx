"use client";
// By Location: where the purchase-order spend happens across the hospitals, and how broad each
// one's supplier base is.
//   band 1  the network spend on the hero (hospitals, average per hospital, the lead location) ·
//           each hospital's spend and share
//   band 2  spend against supplier diversity (dot area = PO lines) · the most diverse buyers
// then every hospital's figures. Answer: GET /kpi/purchase-by-location/insights for the hospital
// and material type chosen.
import React from "react";
import { TbMapPin } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { Scatter } from "@/components/portfolio/ledger/scatter";
import { MEASURE } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { countAbbr, inr, num } from "@/lib/kpiFormat";
import { PO, pct1 } from "./shared";

type Plant = { plant: string; value: number; share: number; vendors: number; lines: number };
type Insights = {
  totals?: { plants?: number; total?: number; avg?: number; top_plant?: string; top_value?: number };
  plants?: Plant[];
  diverse?: { plant: string; vendors: number; value: number }[];
};

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "purchase_value", label: "Spend", kind: "inr" as const },
  { field: "purchase_qty", label: "Qty", kind: "num" as const }, { field: "vendor_count", label: "Vendors", kind: "num" as const },
  { field: "po_lines", label: "PO lines", kind: "num" as const },
];

export default function PurchaseByLocationDetail() {
  const type = useMaterialType("procurement");
  const answer = useKpiAnswer<Insights>("/kpi/purchase-by-location/insights", type.params);
  const plants = usePlantNames();
  const name = (c: string) => plants[c] ?? c;

  const about = <p>Purchase-order spend by the hospital that raised the order, its share of the network, and how many vendors it buys from.</p>;
  const plantTable = (rows: Plant[]) => (
    <DrawerTable title="Every hospital" rows={rows} rowKey={(r) => r.plant} caption="Spend by hospital"
      columns={[
        { label: "Hospital", value: (r) => name(r.plant), text: true },
        { label: "Spend", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
        { label: "Share", value: (r) => pct1(r.share), raw: (r) => r.share, unit: "%" },
        { label: "Vendors", value: (r) => num(r.vendors), raw: (r) => r.vendors },
        { label: "PO lines", value: (r) => num(r.lines), raw: (r) => r.lines },
      ]} />
  );

  return (
    <KpiPage kpiKey="purchase-by-location" source={PO} type={type} about={about}>
      <KpiBand answer={answer} what="the spend by hospital" ariaLabel="Network spend and the hospitals" height={320}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const rows = d.plants ?? [];
          return (
            <>
              <KpiPanel id="network" hero icon={TbMapPin} title="Network spend" place={{ col: 1, span: 4, row: 1 }}
                label={`Network spend ${inr(Number(t.total ?? 0))} across ${num(Number(t.plants ?? 0))} hospitals; the lead is ${name(t.top_plant ?? "—")}`}
                drawer={{ figures: [
                  { label: "Network spend", value: rupeesExact(Number(t.total ?? 0)) },
                  { label: "Hospitals", value: num(Number(t.plants ?? 0)) },
                  { label: "Average per hospital", value: rupeesExact(Number(t.avg ?? 0)) },
                  { label: `Lead location · ${name(t.top_plant ?? "—")}`, value: rupeesExact(Number(t.top_value ?? 0)) },
                ], about }}>
                <FigureBody value={inr(Number(t.total ?? 0))} lines={[
                  `procured across ${num(Number(t.plants ?? 0))} hospitals · ${inr(Number(t.avg ?? 0))} each on average`,
                  `Lead location ${name(t.top_plant ?? "—")} · ${inr(Number(t.top_value ?? 0))}`,
                ]} />
              </KpiPanel>
              <KpiPanel id="footprint" title="Spend footprint" context="by procurement spend" place={{ col: 5, span: 8, row: 1 }}
                label="Spend and share by hospital" drawer={{ table: plantTable(rows) }}>
                <RankBars ariaLabel="Spend by hospital" color={MEASURE} format={inr}
                  rows={rows.map((r) => ({ key: r.plant, label: name(r.plant), value: r.value, valueLabel: inr(r.value), aside: `${pct1(r.share)} · ${r.vendors} vendors` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the sourcing profile" ariaLabel="Spend against supplier diversity" height={330}
        places={[{ col: 1, span: 8, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const rows = d.plants ?? [], diverse = d.diverse ?? [];
          return (
            <>
              <KpiPanel id="profile" title="Sourcing profile" context="dot area = PO lines" place={{ col: 1, span: 8, row: 1 }}
                label="Each hospital's spend against how many vendors it buys from" drawer={{ table: plantTable(rows) }}>
                <Scatter ariaLabel="Spend against vendor count by hospital" noun="hospitals" sizeLabel="dot area = PO lines"
                  series={[{ key: "h", label: "Hospital", color: MEASURE }]} legend={false}
                  x={{ kind: "linear", label: "Vendors", tick: (v) => `${Math.round(v)}`, floor: 0 }}
                  y={{ kind: "linear", label: "Spend", tick: inr, floor: 0 }}
                  points={rows.map((r, i) => ({ key: r.plant, x: r.vendors, y: r.value, size: r.lines, series: "h", label: name(r.plant), detail: `${inr(r.value)} · ${r.vendors} vendors · ${countAbbr(r.lines)} PO lines`, tag: i < 3 }))} />
              </KpiPanel>
              <KpiPanel id="diverse" title="Broadest supplier base" context="vendors per hospital" place={{ col: 9, span: 4, row: 1 }}
                label="The hospitals buying from the most vendors"
                drawer={{ table: <DrawerTable title="The broadest supplier bases" rows={diverse} rowKey={(r) => r.plant} caption="Vendors by hospital"
                  columns={[
                    { label: "Hospital", value: (r) => name(r.plant), text: true },
                    { label: "Vendors", value: (r) => num(r.vendors), raw: (r) => r.vendors },
                    { label: "Spend", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                  ]} /> }}>
                <RankBars ariaLabel="Vendors by hospital" color={MEASURE} format={(v) => `${Math.round(v)}`}
                  rows={diverse.map((r) => ({ key: r.plant, label: name(r.plant), value: r.vendors, valueLabel: `${num(r.vendors)} vendors`, aside: inr(r.value) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <TableCard title="Every hospital's purchases" note="Sort, search and export below." kpiKey="purchase-by-location" columns={COLUMNS} type={type.type} />
    </KpiPage>
  );
}
