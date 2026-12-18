"use client";
// Stock-Out Rate — "the gap between count and consequence": the share of actively-moving items at
// zero stock, against the share of consumption value they carry. Stock-outs are not spread
// evenly: they gather in the expensive, high-turn items, so the two shares differ, and that
// difference is the finding.
//
// Universe (kept narrow on purpose): (hospital, material) pairs at the hospitals present in BOTH
// the stock count and consumption, used in two or more months including the count's month, i.e.
// live demand. The count never writes a zero row, so a stocked-out item is simply absent from it.
// No trend (one count, not a series) and nothing from billed sales (billing cannot be joined to a
// hospital's stock position).
//
//   band 1  the rate on the hero (pairs out) · share of items against share of value · the
//           hospitals by consumption value at stake, with each one's rate
//   band 2  the items to order first · the categories that break
// then every actively-moving item. Answer: GET /kpi/stock-out-rate/insights for the hospital and
// type chosen; a hospital outside the count has no coverage, said as such.
import React from "react";
import { TbPackageOff } from "react-icons/tb";
import { EmptyState } from "@/components/hcg/Notice";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { INK } from "@/components/portfolio/ledger/kit";
import { LOSS } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { STOCK } from "@/components/portfolio/inventory/shared";
import { useMaterialType } from "@/hooks/useMaterialType";
import { displayRegion, useRegion } from "@/context/RegionContext";
import { byKey } from "@/lib/kpiRegistry";
import { inr, num } from "@/lib/kpiFormat";
import { monthsText, useWindows } from "@/lib/useWindows";

type Bucket = { pairs: number; out: number; rate: number; value_out: number; value_all: number };
type Insights = {
  ready: boolean;
  totals: { pairs: number; out: number; rate: number; value_all: number; value_out: number; value_rate: number; plants: number; materials: number; materials_out: number };
  by_plant: (Bucket & { plant: string })[];
  by_group: (Bucket & { raw: string | null; label: string })[];
  top_out: { plant: string; material: string; desc: string; group: string; cost_6mo: number; units_6mo: number; months_consumed: number; last_month: string }[];
};

const pct2 = (v: number) => `${v.toFixed(2)}%`;

export default function StockOutRateDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/stock-out-rate/insights", type.params);
  const plants = usePlantNames();
  const { selectedRegion } = useRegion();
  const months = useWindows()?.windows.consumption_to_snapshot?.months;
  const usedOver = months ? `${months}-month consumption` : "consumption";
  const kpi = byKey("stock-out-rate");
  const plantDrill = useDrillDrawer({ kpi: "stock-out-rate", dim: "plant", measure: "cost_6mo", noun: "items", dimLabel: `Hospital · ${usedOver}`, format: inr, type: type.type });
  const groupDrill = useDrillDrawer({ kpi: "stock-out-rate", dim: "material_group", measure: "cost_6mo", noun: "items", dimLabel: `Category · ${usedOver}`, format: inr, type: type.type });
  const name = (c: string) => plants[c] ?? c;

  const about = (
    <>
      <p>The actively-moving items (used in two or more months, including the stock count&apos;s month) that hold zero stock at the count, at the hospitals in both the stock count and consumption.</p>
      <p>The rate counts hospital × material pairs; the value share weighs them by their consumption{months ? ` over ${monthsText(months)}` : ""}.</p>
    </>
  );

  return (
    <KpiPage kpiKey="stock-out-rate" source={STOCK} type={type} about={about}>
      {answer.status === "ready" && !answer.data.ready ? (
        <EmptyState title={`No stock count for ${displayRegion(selectedRegion?.name ?? "All Plants")}`}>
          This hospital appears in consumption but not in the stock count, so &ldquo;absent from stock&rdquo; here would mean not measured, not out of stock. Only the hospitals in both sources are reported.
        </EmptyState>
      ) : (
        <>
          <KpiBand answer={answer} what="the stock-out rate" ariaLabel="Stock-out rate, items against value, and hospitals" height={300}
            places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
            {(d) => {
              const t = d.totals;
              const rows = d.by_plant.slice(0, 12);
              return (
                <>
                  <KpiPanel id="rate" hero icon={TbPackageOff} title="Items at zero stock" context={`${t.plants} hospitals covered`} place={{ col: 1, span: 4, row: 1 }}
                    label={`${pct2(t.rate)} of actively-moving items are at zero stock, carrying ${pct2(t.value_rate)} of consumption value`}
                    drawer={{ figures: [
                      { label: "Stock-out rate, by items", value: pct2(t.rate), note: `${num(t.out)} of ${num(t.pairs)} hospital × material pairs` },
                      { label: "Share of consumption value", value: pct2(t.value_rate), note: `${inr(t.value_out)} of ${inr(t.value_all)}`, color: LOSS },
                      { label: "Consumption now unavailable", value: rupeesExact(t.value_out) },
                      { label: "Distinct materials affected", value: num(t.materials_out), note: `of ${num(t.materials)}` },
                    ], about }}>
                    <FigureBody value={pct2(t.rate)} lines={[
                      `${num(t.out)} of ${num(t.pairs)} hospital × material pairs`,
                      `but ${pct2(t.value_rate)} of consumption value: ${inr(t.value_out)}`,
                      `${num(t.materials_out)} distinct materials affected`,
                    ]}>
                      <RankBars ariaLabel="Share of items against share of consumption value" color={LOSS} format={(v) => `${v.toFixed(0)}%`}
                        rows={[
                          { key: "items", label: "By item count", value: t.rate, valueLabel: pct2(t.rate), color: INK },
                          { key: "value", label: "By consumption value", value: t.value_rate, valueLabel: pct2(t.value_rate) },
                        ]} />
                    </FigureBody>
                  </KpiPanel>
                  <KpiPanel id="hospitals" interactive title="Where it lands" context="consumption value at stake" place={{ col: 5, span: 8, row: 1 }}
                    label="Hospitals by consumption value out of stock, with each one's stock-out rate"
                    drawer={{ table: <DrawerTable title="Every hospital" rows={d.by_plant} rowKey={(r) => r.plant} caption="Stock-outs by hospital"
                      columns={[
                        { label: "Hospital", value: (r) => name(r.plant), text: true },
                        { label: "Value out of stock", value: (r) => rupeesExact(r.value_out), raw: (r) => r.value_out, unit: "₹" },
                        { label: "All consumption", value: (r) => rupeesExact(r.value_all), raw: (r) => r.value_all, unit: "₹" },
                        { label: "Items out", value: (r) => `${num(r.out)} of ${num(r.pairs)}`, text: true },
                        { label: "Rate", value: (r) => pct2(r.rate), raw: (r) => r.rate, unit: "%" },
                      ]} /> }}>
                    <RankBars ariaLabel="Consumption value out of stock by hospital" color={LOSS} format={inr}
                      rows={rows.map((r) => ({ key: r.plant, label: name(r.plant), value: r.value_out, valueLabel: inr(r.value_out), aside: `${r.rate.toFixed(1)}% of items out`, onClick: () => plantDrill.open(r.plant, name(r.plant)) }))} />
                  </KpiPanel>
                </>
              );
            }}
          </KpiBand>

          <KpiBand answer={answer} what="the items to order" ariaLabel="Items to order first and the categories that break" height={360}
            places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
            {(d) => (
              <>
                <KpiPanel id="reorder" title="Order these first" context={`top ${d.top_out.length} of ${num(d.totals.out)} gaps`} place={{ col: 1, span: 7, row: 1 }}
                  label="The stocked-out items with the most proven demand"
                  drawer={{ table: <DrawerTable title="The items to order first" rows={d.top_out} rowKey={(r) => `${r.plant}-${r.material}`} caption="Order these first"
                    columns={[
                      { label: "Item", value: (r) => r.desc, text: true },
                      { label: "Hospital", value: (r) => name(r.plant), text: true },
                      { label: "Category", value: (r) => r.group, text: true },
                      { label: "Consumed", value: (r) => rupeesExact(r.cost_6mo), raw: (r) => r.cost_6mo, unit: "₹" },
                      { label: "Units", value: (r) => num(r.units_6mo), raw: (r) => r.units_6mo, unit: "units" },
                      { label: "Months used", value: (r) => num(r.months_consumed), raw: (r) => r.months_consumed },
                      { label: "Last used", value: (r) => r.last_month, text: true },
                    ]} />,
                    about: <p>Stocked-out items ranked by what the network consumed{months ? ` over ${monthsText(months)}` : ""}: the largest proven demand now at zero stock.</p> }}>
                  <RankBars ariaLabel="Consumption of the stocked-out items" color={LOSS} format={inr}
                    rows={d.top_out.map((r) => ({ key: `${r.plant}-${r.material}`, label: r.desc, sub: name(r.plant), value: r.cost_6mo, valueLabel: inr(r.cost_6mo), aside: `${r.months_consumed} months · last ${r.last_month}` }))} />
                </KpiPanel>
                <KpiPanel id="groups" interactive title="Which categories break" context="by value at stake" place={{ col: 8, span: 5, row: 1 }}
                  label="Categories by consumption value now unavailable, with each one's stock-out rate"
                  drawer={{ table: <DrawerTable title="Every category" rows={d.by_group} rowKey={(r) => r.raw ?? r.label} caption="Stock-outs by category"
                    columns={[
                      { label: "Category", value: (r) => r.label, text: true },
                      { label: "Value out of stock", value: (r) => rupeesExact(r.value_out), raw: (r) => r.value_out, unit: "₹" },
                      { label: "All consumption", value: (r) => rupeesExact(r.value_all), raw: (r) => r.value_all, unit: "₹" },
                      { label: "Items out", value: (r) => `${num(r.out)} of ${num(r.pairs)}`, text: true },
                      { label: "Rate", value: (r) => pct2(r.rate), raw: (r) => r.rate, unit: "%" },
                    ]} /> }}>
                  <RankBars ariaLabel="Consumption value out of stock by category" color={LOSS} format={inr}
                    // A row with no group ("Uncategorised") has nothing to drill.
                    rows={d.by_group.map((r) => ({ key: r.raw ?? r.label, label: r.label, value: r.value_out, valueLabel: inr(r.value_out), aside: `${r.rate.toFixed(1)}% of items`, onClick: r.raw ? () => groupDrill.open(r.raw as string, r.label) : undefined }))} />
                </KpiPanel>
              </>
            )}
          </KpiBand>

          {kpi && <TableCard title="Every actively-moving item" note="Each hospital × material pair; sort, search and export below." kpiKey="stock-out-rate" columns={kpi.columns} type={type.type} />}
        </>
      )}
      {plantDrill.drawer}
      {groupDrill.drawer}
    </KpiPage>
  );
}
