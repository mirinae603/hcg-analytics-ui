"use client";
// Procurement: spend, orders and vendors on one screen of charts (LandingShell). Each panel opens
// its drawer, which ends on the KPI page that shows it in full; the menu lists all nine.
//   r1      the spend (hero) · the orders and their completion · the vendors and their top-5 share ·
//           the simulated vendor SLA and reorder accuracy
//   r2      the spend each month · where the spend goes (PO categories)
//   r3      the largest vendors · the open purchase orders · the price-consolidation headroom
// Answers, for the hospital and material type chosen, each failing alone in its panels' places:
// GET /portfolio/procurement/overview (spend, orders, vendors, months, categories, open orders, the
// MRP-proxy margin) and /portfolio/procurement/savings (items bought above their own median price).
import React from "react";
import { TbCoin } from "react-icons/tb";
import LandingShell from "@/components/hcg/LandingShell";
import { hospitalWords } from "@/components/hcg/HospitalChip";
import { EmptyState } from "@/components/hcg/Notice";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { LOSS, MEASURE, PLAIN } from "@/components/portfolio/analyticsColors";
import { AnswerPlaces, DrawerTable, FigureBody, KpiPanel, SimulatedPanel, usePlant } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { PanelNotice, type Place } from "@/components/portfolio/ledger/onescreen";
import { useRegion } from "@/context/RegionContext";
import { useFetchState } from "@/hooks/useFetchState";
import { useMaterialType } from "@/hooks/useMaterialType";
import { PAGE_NAMES } from "@/lib/appName";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { useWindows, windowLabel } from "@/lib/useWindows";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { pct1, signedPct } from "./shared";

const TITLE = PAGE_NAMES.procurement;

type Overview = {
  totals: { spend: number; vendors: number; po_lines: number; completion: number; completion_raw?: number; top5_share: number; margin_pct: number; margin_value: number; mrp_value: number };
  timeline: { label: string; month: string; value: number }[];
  categories: { name: string; value: number; uncat: boolean }[];
  vendors: { name: string; value: number; share: number; lines: number }[];
  cards?: Record<string, { value: number }>;
  open_po?: { total_value: number; total_pos: number; total_lines: number; categories: { category: string; pos: number; value: number }[] };
};
type Savings = {
  totals: { opportunity: number; items_flagged: number; spend_base: number };
  items: { material: string; desc: string; group: string; median: number; max: number; lines: number; over: number; spread_pct: number }[];
};

/** A short row of headline figures, then two rows of charts (one screen from 1280×760). */
const ROWS = "clamp(150px, 24%, 200px) minmax(0, 1fr) minmax(0, 1fr)";
const P = {
  spend: { col: 1, span: 3, row: 1, minH: 170 } as Place,
  orders: { col: 4, span: 3, row: 1, minH: 170 } as Place,
  vendorsCount: { col: 7, span: 3, row: 1, minH: 170 } as Place,
  simulated: { col: 10, span: 3, row: 1, minH: 200 } as Place,
  months: { col: 1, span: 8, row: 2, minH: 260 } as Place,
  categories: { col: 9, span: 4, row: 2, minH: 260 } as Place,
  vendors: { col: 1, span: 4, row: 3, minH: 260 } as Place,
  open: { col: 5, span: 4, row: 3, minH: 240 } as Place,
  savings: { col: 9, span: 4, row: 3, minH: 260 } as Place,
};

export default function ProcurementOverview() {
  const { selectedRegion } = useRegion();
  const plant = usePlant();
  const type = useMaterialType("procurement");
  const win = useWindows()?.windows;
  const q = new URLSearchParams({ Plant: plant, ...type.params }).toString();
  const overview = useFetchState<Overview>(`${DASHBOARD_API_BASE_URL}/portfolio/procurement/overview?${q}`);
  const savings = useFetchState<Savings>(`${DASHBOARD_API_BASE_URL}/portfolio/procurement/savings?${q}`);
  const po = win?.po ? windowLabel(win.po) : "";
  const grn = win?.grn ? windowLabel(win.grn) : "";

  const about = (
    <>
      <p>Purchase-order spend (excluding tax){po ? ` over ${po}` : ""}, the orders and the vendors, for the hospital and material type chosen. Each chart opens its details and the page that shows it in full.</p>
      <ul className="mt-2 list-disc pl-4">
        <li>The margin is a proxy: unit MRP − purchase cost on goods-receipt lines where MRP is recorded{grn ? ` (${grn})` : ""}, not the billed margin.</li>
        <li>Order completion is 1 − open ÷ ordered, capped at 100% (a proxy: some lines over-receive).</li>
        <li>The PO category is the spend taxonomy (antineoplastic, capitals…), a different list from the material type.</li>
      </ul>
    </>
  );

  return (
    <LandingShell title={TITLE} about={about} sources={[po ? `Purchase orders ${po}` : null]}
      filters={{ controls: [type.control], words: type.words, onReset: type.reset }}
      grid={{ ariaLabel: `${TITLE}, ${hospitalWords(selectedRegion)}`, rows: ROWS }}>
      <AnswerPlaces answer={overview} what="the procurement overview"
        places={[
          { place: P.spend, title: "Spend" }, { place: P.orders, title: "Orders" }, { place: P.vendorsCount, title: "Vendors" },
          { place: P.months, title: "Spend each month" }, { place: P.categories, title: "Where spend goes" },
          { place: P.vendors, title: "Largest vendors" }, { place: P.open, title: "Open purchase orders" },
        ]}>
        {(d) => {
          const t = d.totals;
          const avgMonth = d.timeline.length ? t.spend / d.timeline.length : 0;
          const mom = Number(d.cards?.["procurement-variance"]?.value ?? 0);
          const open = d.open_po;
          return (
            <>
              <KpiPanel id="spend" hero icon={TbCoin} page={TITLE} title="Spend" context="PO value" place={P.spend}
                label={`Procurement spend ${inr(t.spend)}, ${inr(avgMonth)} a month; latest month ${signedPct(mom)}`}
                drawer={{
                  figures: [
                    { label: "Spend", value: rupeesExact(t.spend), note: "purchase-order value, excluding tax" },
                    { label: "Average month", value: rupeesExact(avgMonth) },
                    { label: "Latest month on the one before", value: signedPct(mom) },
                    { label: "MRP-proxy margin", value: pct1(t.margin_pct), note: `${inr(t.margin_value)} on goods receipts (a proxy, not the billed margin)` },
                  ],
                  link: { href: "/kpi/purchase-value", name: "Purchase Value" },
                }}>
                <FigureBody value={inr(t.spend)} lines={[`latest month ${signedPct(mom)}`, `MRP-proxy margin ${pct1(t.margin_pct)}`]} />
              </KpiPanel>
              <KpiPanel id="orders" page={TITLE} title="Orders" context="PO lines" place={P.orders}
                label={`${num(t.po_lines)} purchase-order lines, ${pct1(t.completion)} completed`}
                drawer={{
                  figures: [
                    { label: "Purchase-order lines", value: num(t.po_lines) },
                    { label: "Order completion", value: pct1(t.completion), note: `capped at 100% (a proxy)${t.completion_raw != null ? `; the raw figure is ${pct1(t.completion_raw)}` : ""}` },
                  ],
                  link: { href: "/kpi/fill-rate", name: "Fill Rate" },
                }}>
                <FigureBody value={countAbbr(t.po_lines)} lines={[`${pct1(t.completion)} completed (a proxy)`]} />
              </KpiPanel>
              <KpiPanel id="vendor-count" page={TITLE} title="Vendors" place={P.vendorsCount}
                label={`${num(t.vendors)} active vendors; the five largest hold ${pct1(t.top5_share)} of the spend`}
                drawer={{
                  figures: [
                    { label: "Active vendors", value: num(t.vendors) },
                    { label: "Top-5 share", value: pct1(t.top5_share) },
                    ...(d.vendors[0] ? [{ label: `Largest · ${d.vendors[0].name}`, value: pct1(d.vendors[0].share) }] : []),
                  ],
                  link: { href: "/kpi/vendor-volume-contribution", name: "Vendor Volume" },
                }}>
                <FigureBody value={num(t.vendors)} lines={[`top 5 hold ${pct1(t.top5_share)} of spend`]} />
              </KpiPanel>
              <KpiPanel id="months" page={TITLE} title="Spend each month" context={`average ${inr(avgMonth)}`} place={P.months} label="Purchase-order spend each month"
                drawer={{
                  table: <DrawerTable title="Each month" rows={d.timeline} rowKey={(m) => m.month} caption="Procurement spend by month"
                    columns={[{ label: "Month", value: (m) => m.month, text: true }, { label: "Spend", value: (m) => rupeesExact(m.value), raw: (m) => m.value, unit: "₹" }]} />,
                  link: { href: "/kpi/monthly-purchase-value", name: "Monthly Purchase" },
                }}>
                <MonthCombo ariaLabel="Purchase-order spend each month" format={inr}
                  series={[{ key: "value", label: "Spend", color: MEASURE }]}
                  months={d.timeline.map((m) => ({ key: m.month, label: m.label, values: { value: m.value } }))} />
              </KpiPanel>
              <KpiPanel id="categories" page={TITLE} title="Where spend goes" context="by PO category" place={P.categories} label="Spend by PO category"
                drawer={{
                  table: <DrawerTable title="The largest categories" rows={d.categories} rowKey={(c) => c.name} caption="Spend by PO category"
                    columns={[
                      { label: "Category", value: (c) => catName(c.name), text: true },
                      { label: "Spend", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                      { label: "Share", value: (c) => pct1(t.spend ? (c.value / t.spend) * 100 : 0), raw: (c) => (t.spend ? (c.value / t.spend) * 100 : null), unit: "%" },
                    ]} />,
                  link: { href: "/kpi/purchase-value", name: "Purchase Value" },
                }}>
                <RankBars ariaLabel="Spend by PO category" color={MEASURE} format={inr}
                  rows={d.categories.slice(0, 7).map((c) => ({ key: c.name, label: catName(c.name), value: c.value, valueLabel: inr(c.value), color: c.uncat ? PLAIN : undefined }))} />
              </KpiPanel>
              <KpiPanel id="vendors" page={TITLE} title="Largest vendors" place={P.vendors} label="The largest vendors by share of spend"
                drawer={{
                  table: <DrawerTable title="The largest vendors" rows={d.vendors} rowKey={(v) => v.name} caption="Spend by vendor"
                    columns={[
                      { label: "Vendor", value: (v) => v.name, text: true },
                      { label: "Spend", value: (v) => rupeesExact(v.value), raw: (v) => v.value, unit: "₹" },
                      { label: "Share", value: (v) => pct1(v.share), raw: (v) => v.share, unit: "%" },
                      { label: "PO lines", value: (v) => num(v.lines), raw: (v) => v.lines },
                    ]} />,
                  link: { href: "/kpi/vendor-volume-contribution", name: "Vendor Volume" },
                }}>
                <RankBars ariaLabel="Share of spend by vendor" color={MEASURE} format={(v) => `${v.toFixed(0)}%`}
                  rows={d.vendors.slice(0, 7).map((v) => ({ key: v.name, label: v.name, value: v.share, valueLabel: pct1(v.share), aside: `${inr(v.value)} · ${countAbbr(v.lines)} lines` }))} />
              </KpiPanel>
              {open && open.categories.length ? (
                <KpiPanel id="open" page={TITLE} title="Open purchase orders" context={`${inr(open.total_value)} · ${countAbbr(open.total_pos)} POs`} place={P.open}
                  label={`Open purchase orders: ${inr(open.total_value)} not yet received across ${num(open.total_pos)} orders`}
                  drawer={{
                    figures: [
                      { label: "Open value", value: rupeesExact(open.total_value), note: "ordered, not yet received" },
                      { label: "Open POs", value: num(open.total_pos) },
                      { label: "Open lines", value: num(open.total_lines) },
                    ],
                    table: <DrawerTable title="By PO category" rows={open.categories} rowKey={(c) => c.category} caption="Open purchase orders by category"
                      columns={[
                        { label: "Category", value: (c) => catName(c.category), text: true },
                        { label: "Open value", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                        { label: "POs", value: (c) => num(c.pos), raw: (c) => c.pos },
                      ]} />,
                    link: { href: "/kpi/fill-rate", name: "Fill Rate" },
                  }}>
                  <RankBars ariaLabel="Undelivered order value by PO category" color={MEASURE} format={inr}
                    rows={open.categories.map((c) => ({ key: c.category, label: catName(c.category), value: c.value, valueLabel: inr(c.value), color: /uncateg/i.test(c.category) ? PLAIN : undefined, aside: `${countAbbr(c.pos)} POs` }))} />
                </KpiPanel>
              ) : (
                <PanelNotice place={P.open} title="Open purchase orders">
                  <EmptyState title="No open purchase orders">Every order in this selection has been received.</EmptyState>
                </PanelNotice>
              )}
            </>
          );
        }}
      </AnswerPlaces>

      <SimulatedPanel portfolio="procurement" place={P.simulated} page={TITLE} />

      <AnswerPlaces answer={savings} what="the price headroom" places={[{ place: P.savings, title: "Price consolidation" }]}>
        {(s) => s.items.length ? (
          <KpiPanel id="savings" page={TITLE} title="Price consolidation" context={`${inr(s.totals.opportunity)} headroom`} place={P.savings}
            label={`Price consolidation headroom ${inr(s.totals.opportunity)} across ${num(s.totals.items_flagged)} items`}
            drawer={{
              figures: [
                { label: "Headroom", value: rupeesExact(s.totals.opportunity), note: "paid above each item's own median price" },
                { label: "Items flagged", value: num(s.totals.items_flagged) },
              ],
              table: <DrawerTable title="The largest headrooms" rows={s.items} rowKey={(i) => i.material} caption="Price consolidation headroom"
                columns={[
                  { label: "Item", value: (i) => i.desc, text: true },
                  { label: "Above median", value: (i) => rupeesExact(i.over), raw: (i) => i.over, unit: "₹" },
                  { label: "Spread", value: (i) => `+${i.spread_pct.toFixed(0)}%`, raw: (i) => i.spread_pct, unit: "%" },
                  { label: "Buys", value: (i) => num(i.lines), raw: (i) => i.lines },
                  { label: "Median price", value: (i) => rupeesExact(i.median), raw: (i) => i.median, unit: "₹" },
                  { label: "Highest price", value: (i) => rupeesExact(i.max), raw: (i) => i.max, unit: "₹" },
                ]} />,
              about: <p>For each item bought at least 4 times at a consistent unit price (the highest at most 2.5× the lowest, so mixed pack sizes are left out), the spend above that item&apos;s own median price{grn ? ` over ${grn}` : ""}: negotiation headroom, not a guaranteed saving.</p>,
            }}>
            <RankBars ariaLabel="Spend above each item's median price" color={LOSS} format={inr}
              rows={s.items.slice(0, 8).map((i) => ({ key: i.material, label: i.desc, value: i.over, valueLabel: inr(i.over), aside: `+${i.spread_pct.toFixed(0)}% · ${i.lines} buys` }))} />
          </KpiPanel>
        ) : (
          <PanelNotice place={P.savings} title="Price consolidation">
            <EmptyState title="No price headroom found">No item in this selection was bought at least 4 times above its own median price.</EmptyState>
          </PanelNotice>
        )}
      </AnswerPlaces>
    </LandingShell>
  );
}
