"use client";
// Inventory: the stock story on one screen of charts (LandingShell; HCG reads graphs, not cards
// of numbers). Each panel opens its drawer, which ends on the KPI page that shows it in full; the
// menu lists all thirteen.
//   r1      the stock value at cost (hero) · days on hand · turnover · the simulated holding cost
//   r2–3    the stock value by category
//   r2      the value by age band
//   r3      the near-expiry ladder · the non-moving stock
// Answers, for the hospital and material type chosen, each failing alone in its panels' places:
// GET /api/dashboard/all (value, age bands, days on hand, turnover, near expiry, non-moving
// count), /kpi/current-stock-value by category, /kpi/near-expiry/insights (the ladder) and
// /kpi/non-moving-inventory/insights (the blocked value and why).
import React from "react";
import { TbBuildingWarehouse } from "react-icons/tb";
import LandingShell from "@/components/hcg/LandingShell";
import { hospitalWords } from "@/components/hcg/HospitalChip";
import { PartBar, RankBars } from "@/components/portfolio/ledger/bars";
import { LOSS, MEASURE, URGENCY } from "@/components/portfolio/analyticsColors";
import { AnswerPlaces, DrawerTable, FigureBody, KpiPanel, SimulatedPanel, usePlant } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import type { Place } from "@/components/portfolio/ledger/onescreen";
import { useRegion } from "@/context/RegionContext";
import { useFetchState } from "@/hooks/useFetchState";
import { useMaterialType } from "@/hooks/useMaterialType";
import { PAGE_NAMES } from "@/lib/appName";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { snapshotLabel, useWindows } from "@/lib/useWindows";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { EXPIRY_SLABS, ageBandColor, shareOf } from "./shared";

const TITLE = PAGE_NAMES.inventory;

type Summary = {
  stockAging: { fresh: number; aging: number; problem: number; deadStock: number };
  kpiStockLevel: { currentStock: number; stockValue: number; margin: number };
  daysOnHand: { daysOnHand: number; optimalRange?: { min: number; max: number } };
  inventoryTurnover: { currentITR: number; targetITR: number; industryAverage: number };
  stockValue: { currentStockValue: number; stockMrpValue: number; skuCount: number };
  nearExpiry: { skuCount: number; value: number };
  stockAgingSummary: { nonMovingSkus: number };
};
type CatRow = { material_group: string; stock_value_cost: number };
type Expiry = { totals?: { exposure?: number; expired_value?: number }; ladder?: { slab: string; value?: number; items?: number; lines?: number }[] };
type NonMoving = { totals?: { blocked_value?: number; blocked_skus?: number }; reasons?: { reason: string; value: number }[] };

/** A short row of headline figures, then two rows of charts (one screen from 1280×760). */
const ROWS = "clamp(150px, 24%, 200px) minmax(0, 1fr) minmax(0, 1fr)";
const P = {
  value: { col: 1, span: 3, row: 1, minH: 170 } as Place,
  doh: { col: 4, span: 3, row: 1, minH: 170 } as Place,
  turnover: { col: 7, span: 3, row: 1, minH: 170 } as Place,
  simulated: { col: 10, span: 3, row: 1, minH: 170 } as Place,
  categories: { col: 1, span: 5, row: 2, rows: 2, minH: 360 } as Place,
  ages: { col: 6, span: 7, row: 2, minH: 200 } as Place,
  expiry: { col: 6, span: 4, row: 3, minH: 240 } as Place,
  nonMoving: { col: 10, span: 3, row: 3, minH: 200 } as Place,
};

/** The age bands /api/dashboard/all sends, youngest first, in the same colours as the stock
 *  count's five bands (./shared AGE_BANDS): 91–365 takes the first of its two bands' tones. */
const AGES = [
  { key: "fresh", label: "0–30 days", color: ageBandColor("0-30") },
  { key: "aging", label: "31–90 days", color: ageBandColor("31-90") },
  { key: "problem", label: "91–365 days", color: ageBandColor("91-180") },
  { key: "deadStock", label: "365+ days", color: ageBandColor("365+") },
] as const;

export default function InventoryOverview() {
  const { selectedRegion } = useRegion();
  const plant = usePlant();
  const type = useMaterialType("stock");
  const w = useWindows();
  const q = (extra: Record<string, string>) => new URLSearchParams({ ...extra, ...type.params }).toString();
  const summary = useFetchState<Summary>(`${DASHBOARD_API_BASE_URL}/api/dashboard/all?${q({ region: plant })}`);
  const cats = useFetchState<CatRow[]>(`${DASHBOARD_API_BASE_URL}/kpi/current-stock-value?${q({ Plant: plant, group_by: "material_group", measures: "stock_value_cost", top: "12" })}`);
  const expiry = useFetchState<Expiry>(`${DASHBOARD_API_BASE_URL}/kpi/near-expiry/insights?${q({ Plant: plant })}`);
  const nonMoving = useFetchState<NonMoving>(`${DASHBOARD_API_BASE_URL}/kpi/non-moving-inventory/insights?${q({ Plant: plant })}`);
  const snapshot = snapshotLabel(w?.inventory_snapshot);

  const about = (
    <>
      <p>The stock at the last count{snapshot ? ` (${snapshot})` : ""} for the hospital and material type chosen: what it is worth, how long it lasts, how fast it turns, how old it is, what nears expiry and what never moved. Each chart opens its details and the page that shows it in full.</p>
      <p className="mt-2">Consumption counts internal goods issue and patient billing (IP and OP). Turnover and days on hand are HCG&apos;s formulas; the holding cost is simulated.</p>
    </>
  );

  return (
    <LandingShell title={TITLE} about={about} sources={[snapshot ? `Stock count ${snapshot}` : null]}
      filters={{ controls: [type.control], words: type.words, onReset: type.reset }}
      grid={{ ariaLabel: `${TITLE}, ${hospitalWords(selectedRegion)}`, rows: ROWS }}>
      <AnswerPlaces answer={summary} what="the stock summary"
        places={[{ place: P.value, title: "Stock value" }, { place: P.doh, title: "Days on hand" }, { place: P.turnover, title: "Turnover" }, { place: P.ages, title: "Value by age" }]}>
        {(s) => {
          const ages = AGES.map((a) => ({ ...a, value: Number(s.stockAging[a.key] ?? 0) }));
          const agesTotal = ages.reduce((t, a) => t + a.value, 0);
          const cost = s.stockValue.currentStockValue, mrp = s.stockValue.stockMrpValue;
          const doh = s.daysOnHand.daysOnHand, itr = s.inventoryTurnover.currentITR;
          const range = s.daysOnHand.optimalRange;
          return (
            <>
              <KpiPanel id="value" hero icon={TbBuildingWarehouse} page={TITLE} title="Stock value" context="at cost" place={P.value}
                label={`Stock value ${inr(cost)} at cost, ${inr(mrp)} at MRP, ${num(s.stockValue.skuCount)} SKUs`}
                drawer={{
                  figures: [
                    { label: "Stock value at cost", value: rupeesExact(cost) },
                    { label: "Stock value at MRP", value: rupeesExact(mrp) },
                    { label: "SKUs in stock", value: num(s.stockValue.skuCount) },
                    { label: "Units on hand", value: num(s.kpiStockLevel.currentStock) },
                  ],
                  link: { href: "/kpi/current-stock-value", name: "Stock Value" },
                }}>
                <FigureBody value={inr(cost)} lines={[`${inr(mrp)} at MRP`, `${num(s.stockValue.skuCount)} SKUs · ${countAbbr(s.kpiStockLevel.currentStock)} units`]} />
              </KpiPanel>
              <KpiPanel id="doh" page={TITLE} title="Days on hand" place={P.doh}
                label={`${doh} days of stock on hand${range ? `, against a ${range.min} to ${range.max} day range` : ""}`}
                drawer={{
                  figures: [{ label: "Days of inventory on hand", value: `${doh.toFixed(1)} days`, note: range ? `target ${range.min}–${range.max} days` : undefined }],
                  about: <p>HCG&apos;s formula: the closing stock value ÷ the average daily value consumed (internal issue and patient billing) up to the count.</p>,
                  link: { href: "/kpi/days-on-hand", name: "Days on Hand" },
                }}>
                <FigureBody value={`${Math.round(doh)} days`} lines={range ? [`target ${range.min}–${range.max} days · ${doh < range.min ? "below" : doh > range.max ? "above" : "within"} range`] : []} />
              </KpiPanel>
              <KpiPanel id="turnover" page={TITLE} title="Turnover" context="a year" place={P.turnover}
                label={`Stock turns ${itr.toFixed(2)} times a year`}
                drawer={{
                  figures: [
                    { label: "Inventory turnover", value: `${itr.toFixed(2)}×`, note: "turns a year" },
                    { label: "HCG target", value: `${s.inventoryTurnover.targetITR}×` },
                    { label: "Industry average", value: `${s.inventoryTurnover.industryAverage}×` },
                  ],
                  about: <p>The yearly cost of goods consumed ÷ the stock value at the count.</p>,
                  link: { href: "/kpi/inventory-turnover-ratio", name: "Turnover" },
                }}>
                <FigureBody value={`${itr.toFixed(2)}×`} lines={[`target ${s.inventoryTurnover.targetITR}×`]} />
              </KpiPanel>
              <KpiPanel id="ages" page={TITLE} title="Value by age" context="days since received" place={P.ages}
                label={`Stock value by age: ${ages.map((a) => `${a.label} ${inr(a.value)}`).join(", ")}`}
                drawer={{
                  table: <DrawerTable title="Every age band" rows={ages} rowKey={(a) => a.key} caption="Stock value by age band"
                    columns={[
                      { label: "Age", value: (a) => a.label, text: true },
                      { label: "Value", value: (a) => rupeesExact(a.value), raw: (a) => a.value, unit: "₹" },
                      { label: "Share", value: (a) => shareOf(a.value, agesTotal, 1), raw: (a) => (agesTotal ? (a.value / agesTotal) * 100 : null), unit: "%" },
                    ]} />,
                  link: { href: "/kpi/inventory-aging", name: "Aging" },
                }}>
                <div className="flex h-full flex-col justify-center">
                  <PartBar ariaLabel="Stock value by age band" whole="the stock value at the count"
                    parts={ages.map((a) => ({ key: a.key, label: a.label, share: agesTotal ? (a.value / agesTotal) * 100 : null, valueLabel: inr(a.value), color: a.color }))} />
                </div>
              </KpiPanel>
            </>
          );
        }}
      </AnswerPlaces>

      <SimulatedPanel portfolio="inventory" place={P.simulated} page={TITLE} />

      <AnswerPlaces answer={cats} what="the stock value by category" places={[{ place: P.categories, title: "By category" }]}>
        {(rows) => {
          const total = rows.reduce((t, r) => t + Number(r.stock_value_cost ?? 0), 0);
          return (
            <KpiPanel id="categories" page={TITLE} title="By category" place={P.categories}
              label="Stock value by category"
              drawer={{
                table: <DrawerTable title="The twelve largest categories" rows={rows} rowKey={(r) => r.material_group} caption="Stock value by category"
                  columns={[
                    { label: "Category", value: (r) => catName(r.material_group), text: true },
                    { label: "Value", value: (r) => rupeesExact(Number(r.stock_value_cost)), raw: (r) => Number(r.stock_value_cost), unit: "₹" },
                  ]} />,
                link: { href: "/kpi/current-stock-value", name: "Stock Value" },
              }}>
              <RankBars ariaLabel="Stock value by category" color={MEASURE} format={inr}
                rows={rows.map((r) => ({ key: r.material_group, label: catName(r.material_group), value: Number(r.stock_value_cost), valueLabel: inr(Number(r.stock_value_cost)), aside: shareOf(Number(r.stock_value_cost), total) }))} />
            </KpiPanel>
          );
        }}
      </AnswerPlaces>

      <AnswerPlaces answer={expiry} what="the expiry ladder" places={[{ place: P.expiry, title: "Near expiry" }]}>
        {(d) => {
          const at = new Map((d.ladder ?? []).map((r) => [r.slab, r]));
          const act = EXPIRY_SLABS.filter((s) => s.act).map((s) => ({ ...s, value: Number(at.get(s.key)?.value ?? 0), items: Number(at.get(s.key)?.items ?? 0) }));
          const exposure = Number(d.totals?.exposure ?? 0);
          return (
            <KpiPanel id="expiry" page={TITLE} title="Near expiry" context={`${inr(exposure)} within 180 days`} place={P.expiry}
              label={`Near-expiry exposure ${inr(exposure)} within 180 days`}
              drawer={{
                figures: [
                  { label: "Exposure within 180 days", value: rupeesExact(exposure) },
                  { label: "Already expired", value: rupeesExact(Number(d.totals?.expired_value ?? 0)), color: URGENCY.now },
                ],
                table: <DrawerTable title="The bands that need a decision" rows={act} rowKey={(s) => s.key} caption="Expiry ladder within 180 days"
                  columns={[
                    { label: "Band", value: (s) => s.label, text: true },
                    { label: "Value", value: (s) => rupeesExact(s.value), raw: (s) => s.value, unit: "₹" },
                    { label: "Items", value: (s) => num(s.items), raw: (s) => s.items },
                  ]} />,
                link: { href: "/kpi/near-expiry", name: "Near Expiry" },
              }}>
              <RankBars ariaLabel="Value in each expiry band within 180 days" color={LOSS} format={inr}
                rows={act.map((s) => ({ key: s.key, label: s.label, value: s.value, valueLabel: inr(s.value), color: s.color, aside: `${countAbbr(s.items)} items` }))} />
            </KpiPanel>
          );
        }}
      </AnswerPlaces>

      <AnswerPlaces answer={nonMoving} what="the non-moving stock" places={[{ place: P.nonMoving, title: "Non-moving" }]}>
        {(d) => {
          const value = Number(d.totals?.blocked_value ?? 0);
          return (
            <KpiPanel id="non-moving" page={TITLE} title="Non-moving" context="blocked capital" place={P.nonMoving}
              label={`Non-moving stock ${inr(value)}, ${num(Number(d.totals?.blocked_skus ?? 0))} SKUs`}
              drawer={{
                figures: [
                  { label: "Blocked value", value: rupeesExact(value) },
                  { label: "Non-moving SKUs", value: num(Number(d.totals?.blocked_skus ?? 0)) },
                  ...(d.reasons ?? []).map((r) => ({ label: r.reason, value: rupeesExact(r.value) })),
                ],
                link: { href: "/kpi/non-moving-inventory", name: "Non-Moving" },
              }}>
              <FigureBody value={inr(value)} lines={[`${num(Number(d.totals?.blocked_skus ?? 0))} SKUs never moved`, ...(d.reasons ?? []).map((r) => `${r.reason} ${inr(r.value)}`)]} />
            </KpiPanel>
          );
        }}
      </AnswerPlaces>
    </LandingShell>
  );
}
