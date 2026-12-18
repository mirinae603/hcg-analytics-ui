"use client";
// Wastage %: the stock value already expired at the count over the whole stock value, on value and
// on quantity, and each hospital's. The expired value is the Near Expiry page's "Expired" slab
// (the same expiry data), so the two always agree.
//   band 1  the wastage % on value on the hero (expired of total; quantity basis) · the
//           reconciliation with Near Expiry
//   band 2  every hospital's wastage %, a verified 0.00% included; each opens its expired items
// There is no paged table for this KPI: the hospitals are its full detail. Answer: GET
// /kpi/wastage-rate/insights for the hospital and type chosen.
import React from "react";
import { TbTrash } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { LOSS, PLAIN, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, useDrillDrawer, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useMaterialType } from "@/hooks/useMaterialType";
import { countAbbr, inr } from "@/lib/kpiFormat";
import { STOCK } from "./shared";

type Totals = { expired_value: number; expired_qty: number; total_stock_value: number; total_stock_qty: number; wastage_pct_value: number; wastage_pct_qty: number };
type PlantRow = { plant: string; expired_value: number; stock_value: number; wastage_pct: number };
type Insights = { totals: Totals; by_plant: PlantRow[] };

const pct2 = (v: number) => `${v.toFixed(2)}%`;

export default function WastageRateDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/wastage-rate/insights", type.params);
  const plants = usePlantNames();
  // Expired value is additive, so a hospital's drawer ranks its expired items by it; the share
  // each prints is of that hospital's expired rupees, never of its percentage.
  const drill = useDrillDrawer({ kpi: "wastage-rate", dim: "plant", measure: "expired_value", noun: "expired items", dimLabel: "Hospital", format: inr, type: type.type });

  const about = (
    <p>Expired value ÷ total stock value at the count (and the same on quantity). The expired value comes from the same expiry data as the Near Expiry page&apos;s &quot;Expired&quot; slab, so the two must always match.</p>
  );

  return (
    <KpiPage kpiKey="wastage-rate" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the wastage" ariaLabel="Wastage on value and on quantity" height={200}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
        {({ totals: t }) => (
          <>
            <KpiPanel id="wastage" hero icon={TbTrash} title="Wastage" context="value basis" place={{ col: 1, span: 5, row: 1 }}
              label={`Wastage ${pct2(t.wastage_pct_value)} of stock value: ${inr(t.expired_value)} expired of ${inr(t.total_stock_value)}`}
              drawer={{ figures: [
                { label: "Wastage, value", value: pct2(t.wastage_pct_value) },
                { label: "Expired value", value: rupeesExact(t.expired_value), color: URGENCY.now },
                { label: "Stock value", value: rupeesExact(t.total_stock_value) },
                { label: "Wastage, quantity", value: pct2(t.wastage_pct_qty), note: `${countAbbr(t.expired_qty)} of ${countAbbr(t.total_stock_qty)} units` },
              ], about }}>
              <FigureBody value={pct2(t.wastage_pct_value)} lines={[
                `${inr(t.expired_value)} expired of ${inr(t.total_stock_value)} stock value`,
                `Quantity basis ${pct2(t.wastage_pct_qty)} (${countAbbr(t.expired_qty)} of ${countAbbr(t.total_stock_qty)} units)`,
              ]} />
            </KpiPanel>
            <KpiPanel id="reconcile" title="Matches Near Expiry" place={{ col: 6, span: 7, row: 1 }}
              label={`The expired value ${inr(t.expired_value)} is the Near Expiry page's Expired slab`}
              drawer={{ figures: [{ label: "Expired value", value: rupeesExact(t.expired_value), note: "the Near Expiry page's Expired slab" }], link: { href: "/kpi/near-expiry", name: "Near Expiry" } }}>
              <FigureBody value={inr(t.expired_value)} lines={["The expired value comes from the same expiry data as the Near Expiry page's “Expired” slab: they must always match."]} />
            </KpiPanel>
          </>
        )}
      </KpiBand>

      <KpiBand answer={answer} what="each hospital's wastage" ariaLabel="Wastage by hospital" height={560}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {({ by_plant }) => {
          const sorted = [...by_plant].sort((a, b) => b.wastage_pct - a.wastage_pct);
          const name = (c: string) => plants[c] ?? c;
          return (
            <KpiPanel id="hospitals" interactive title="Wastage by hospital" context={`all ${sorted.length} hospitals`} place={{ col: 1, span: 12, row: 1 }}
              label="Wastage % at every hospital"
              drawer={{ table: <DrawerTable title="Every hospital" rows={sorted} rowKey={(r) => r.plant} caption="Wastage by hospital"
                columns={[
                  { label: "Hospital", value: (r) => name(r.plant), text: true },
                  { label: "Wastage", value: (r) => pct2(r.wastage_pct), raw: (r) => r.wastage_pct, unit: "%" },
                  { label: "Expired value", value: (r) => rupeesExact(r.expired_value), raw: (r) => r.expired_value, unit: "₹" },
                  { label: "Stock value", value: (r) => rupeesExact(r.stock_value), raw: (r) => r.stock_value, unit: "₹" },
                ]} />,
                about: <p>A 0.00% is a verified result, not missing data: nothing expired at that hospital.</p> }}>
              <RankBars ariaLabel="Wastage % by hospital" color={LOSS} format={pct2}
                rows={sorted.map((r) => ({
                  key: r.plant, label: name(r.plant), value: r.wastage_pct, valueLabel: pct2(r.wastage_pct),
                  color: r.wastage_pct >= 2 ? URGENCY.soon : r.wastage_pct > 0 ? URGENCY.watch : PLAIN,
                  aside: `${inr(r.expired_value)} expired`,
                  // A verified 0.00% has nothing expired to list.
                  onClick: r.expired_value > 0 ? () => drill.open(r.plant, name(r.plant)) : undefined,
                }))} />
            </KpiPanel>
          );
        }}
      </KpiBand>
      {drill.drawer}
    </KpiPage>
  );
}
