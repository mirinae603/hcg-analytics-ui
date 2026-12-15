"use client";
// Replenishment & Aging Risk: what to reorder now, and what is sitting too long (KpiPage, v10
// slice 4d; titled as the menu).
//   band 1  the whole requisition (hero) · the lines already at zero stock · the cash in aging stock
//   band 2  the requisition by priority band (a band filters the order list) · stock health
//           across the catalogue (a status opens its items)
//   the order list: every line, searchable, by band, re-sortable, the queue rank always shown
//   band 3  reorder pressure by department · order now · sitting too long · cash locked by age
// then one item's own status. Answers, for the hospital and material type chosen: GET
// /forecast/replenishment-insights; /forecast/reorder-priority (the list); /forecast/risk-items
// (a status, an age band or "see all", in a drawer); /forecast/item-risk (one item).
//
// "Cover" is how long current stock lasts at forecast usage. The list is ranked by priority band
// (band 1 is already at zero stock, band 5 a planned top-up) and not by value: most of the queue
// carries no unit cost, so a value sort would bury it.
import React, { useEffect, useState } from "react";
import { TbShoppingCartPlus } from "react-icons/tb";
import Badge, { type BadgeTone } from "@/components/hcg/Badge";
import { buttonClass } from "@/components/hcg/Button";
import { EmptyState, ErrorState } from "@/components/hcg/Notice";
import Segmented from "@/components/hcg/Segmented";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { KeyFigures } from "@/components/portfolio/ledger/DetailDrawer";
import { ExactTable, type ExactColumn } from "@/components/portfolio/executive/shared";
import { Card, Head } from "@/components/portfolio/ledger/kit";
import { LOSS, MEASURE, PLAIN, URGENCY } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, useKpiAnswer, usePlant } from "@/components/portfolio/ledger/kpipage";
import { ListDrawer } from "@/components/portfolio/ledger/listDrawer";
import { PanelLink, PanelPart } from "@/components/portfolio/ledger/panel";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { useFetchState } from "@/hooks/useFetchState";
import { useMaterialType } from "@/hooks/useMaterialType";
import { SUB_PAGE_NAMES } from "@/lib/appName";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { pct1 } from "@/components/portfolio/procurement/consumption";
import ItemPicker, { useCatalogue, type CatalogueItem } from "./ItemPicker";
import { BAND_COL, cover } from "./replenish";
import { USAGE } from "./shared";

const TITLE = SUB_PAGE_NAMES.replenishment;

type Band = { band: number; label: string; desc?: string; lines: number; skus: number; priced_lines?: number; value_priced?: number };
type Insights = {
  totals?: { aging_value?: number; aging_skus?: number; total_skus?: number; value_disclosure?: string; accuracy?: number };
  reorder?: { reorder_lines?: number; reorder_skus_all?: number; out_of_stock_lines?: number };
  priority?: Band[];
  spectrum?: { status: string; count: number; value: number }[];
  by_category?: { group: string; reorder_value: number; reorder_count: number }[];
  order_now?: { material: string; desc: string; group: string; value: number; qty: number; cover: number }[];
  aging?: { material: string; desc: string; group: string; value: number; aging_days: number; bucket?: string }[];
  ladder?: { bucket: string; value: number; count: number }[];
};
type Line = {
  priority_rank: number; priority_band: number; priority_label: string; material: string; desc: string; group: string; category?: string; plant: string;
  status: string; stock: number; cover: number; demand_monthly: number; reorder_qty: number; unit_cost: number | null; reorder_value: number; priced?: boolean;
};
/** The order list's CSV: every field of each line, codes first (the material, the hospital, the
 *  group and category as the server sends them), raw figures, as the file had before v10. The
 *  table on screen shows fewer, in words. */
const ORDER_CSV: ExactColumn<Line>[] = [
  { label: "Rank", value: (r) => r.priority_rank, raw: (r) => r.priority_rank },
  { label: "Band", value: (r) => r.priority_band, raw: (r) => r.priority_band },
  { label: "Priority", value: (r) => r.priority_label, text: true },
  { label: "Material", value: (r) => r.material, text: true },
  { label: "Description", value: (r) => r.desc, text: true },
  { label: "Group", value: (r) => r.group, text: true },
  { label: "Category", value: (r) => r.category ?? "", text: true },
  { label: "Hospital", value: (r) => r.plant, text: true },
  { label: "Status", value: (r) => r.status, text: true },
  { label: "On hand", value: (r) => r.stock, raw: (r) => r.stock, unit: "units" },
  { label: "Cover (months)", value: (r) => r.cover, raw: (r) => r.cover },
  { label: "Monthly use", value: (r) => r.demand_monthly, raw: (r) => r.demand_monthly, unit: "units" },
  { label: "To order", value: (r) => r.reorder_qty, raw: (r) => r.reorder_qty, unit: "units" },
  { label: "Unit cost", value: (r) => r.unit_cost, raw: (r) => r.unit_cost, unit: "₹" },
  { label: "Order value", value: (r) => r.reorder_value, raw: (r) => r.reorder_value, unit: "₹" },
];
type RiskItem = { material: string; desc: string; group: string; status: string; stock: number; cover: number; reorder_qty: number; reorder_value: number; stock_value: number; aging_days: number };
type ItemRisk = { found?: boolean; material: string; desc: string; status: string; cover: number; stock: number; demand_monthly: number; reorder_qty: number; reorder_value: number; stock_value: number; safe_stock: number; aging_days: number; demand_forecast: number };
/** A list of items behind a figure: its title and its /forecast/risk-items query. */
type Drill = { title: string; query: string };

const STATUS: Record<string, { color: string; tone: BadgeTone; advice: string }> = {
  "Stock-out": { color: URGENCY.now, tone: "bad", advice: "Out of stock: order immediately" },
  "Reorder now": { color: URGENCY.watch, tone: "watch", advice: "Under a month of cover: reorder this week" },
  "Healthy": { color: URGENCY.fine, tone: "good", advice: "Well covered: no action" },
  "Overstocked": { color: PLAIN, tone: "neutral", advice: "More than enough: hold buying" },
  "Dead stock": { color: URGENCY.soon, tone: "neutral", advice: "Not moving: review or return" },
};
const SORTS = [
  { key: "priority", label: "Priority" }, { key: "value", label: "Order value" }, { key: "qty", label: "Order qty" }, { key: "demand", label: "Monthly use" },
] as const;
type Sort = (typeof SORTS)[number]["key"];
const BANDS = [{ key: "all", label: "All" }, ...[1, 2, 3, 4, 5].map((b) => ({ key: String(b), label: String(b), title: `Band ${b}` }))];
/** The lines the list shows first, and how many more each "Show more" adds. */
const FIRST = 50, MORE = 100;
const SEARCH_DEBOUNCE_MS = 300;


const RISK_COLUMNS = [
  { label: "Item", value: (r: RiskItem) => r.desc, text: true },
  { label: "Material", value: (r: RiskItem) => r.material, text: true },
  { label: "Group", value: (r: RiskItem) => catName(r.group), text: true },
  { label: "Status", value: (r: RiskItem) => r.status, text: true },
  { label: "On hand", value: (r: RiskItem) => num(r.stock), raw: (r: RiskItem) => r.stock, unit: "units" as const },
  { label: "Cover", value: (r: RiskItem) => cover(r.cover), raw: (r: RiskItem) => r.cover },
  { label: "To order", value: (r: RiskItem) => num(r.reorder_qty), raw: (r: RiskItem) => r.reorder_qty, unit: "units" as const },
  { label: "Order value", value: (r: RiskItem) => rupeesExact(r.reorder_value), raw: (r: RiskItem) => r.reorder_value, unit: "₹" as const },
  { label: "Stock value", value: (r: RiskItem) => rupeesExact(r.stock_value), raw: (r: RiskItem) => r.stock_value, unit: "₹" as const },
  { label: "Age (days)", value: (r: RiskItem) => num(r.aging_days), raw: (r: RiskItem) => r.aging_days },
];

/** The requisition: every line, searchable, by band, re-sortable; the queue rank always shown. */
function OrderList({ band, onBand, type }: { band: number | null; onBand: (b: number | null) => void; type: string }) {
  const plant = usePlant();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [sort, setSort] = useState<Sort>("priority");
  const [limit, setLimit] = useState(FIRST);
  useEffect(() => { const t = setTimeout(() => setDq(q), SEARCH_DEBOUNCE_MS); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setLimit(FIRST); }, [dq, sort, band, plant, type]);
  const p = new URLSearchParams({ Plant: plant, sort, limit: String(limit) });
  if (band) p.set("band", String(band));
  if (type) p.set("Category", type);
  if (dq) p.set("q", dq);
  const list = useFetchState<{ items?: Line[]; count?: number }>(`${DASHBOARD_API_BASE_URL}/forecast/reorder-priority?${p}`);
  const items = list.data?.items ?? [];
  const count = Number(list.data?.count ?? 0);

  return (
    <Card className="min-w-0">
      <div id="order-list" className="scroll-mt-24">
        <Head label="The order list" note={list.data ? `${num(items.length)} of ${num(count)} lines, ${sort === "priority" ? "most urgent first" : `by ${SORTS.find((s) => s.key === sort)?.label.toLowerCase()}`}` : undefined} />
      </div>
      <div className="mb-3 mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-[200px] flex-1">
          <span className="text-meta text-sub">Search the lines</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item name or code" autoComplete="off"
            className="mt-1 h-9 w-full rounded-control border border-field-edge bg-surface px-3 text-body-sm text-ink placeholder:text-placeholder focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
        </label>
        <Segmented label="Priority band" value={band ? String(band) : "all"} options={BANDS} onChange={(v) => onBand(v === "all" ? null : Number(v))} />
        <Segmented label="Sort by" value={sort} options={SORTS} onChange={setSort} />
      </div>
      {list.status === "error" ? (
        <ErrorState what="the order list" status={list.error.status} message={list.error.message} onRetry={list.retry} />
      ) : list.status === "loading" && !items.length ? (
        <div aria-hidden="true" className="space-y-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-10 rounded-control bg-skeleton motion-safe:animate-pulse" />)}</div>
      ) : (
        <>
          <ExactTable rows={items} rowKey={(r) => `${r.material}-${r.plant}-${r.priority_rank}`} caption={`Reorder priority${band ? ` band ${band}` : ""}`} page={TITLE}
            empty="No lines match this filter." csvColumns={ORDER_CSV}
            columns={[
              { label: "Rank", value: (r) => num(r.priority_rank), raw: (r) => r.priority_rank },
              { label: "Item", value: (r) => <><span className="block max-w-[280px] truncate" title={r.desc}>{r.desc}</span><span className="block text-meta font-normal text-sub">{r.material} · {r.plant} · {catName(r.group)}</span></>, raw: (r) => r.desc, text: true },
              { label: "Band", value: (r) => <Badge tone={r.priority_band === 1 ? "bad" : r.priority_band <= 3 ? "watch" : "neutral"}>{r.priority_label}</Badge>, raw: (r) => r.priority_band },
              { label: "To order", value: (r) => num(r.reorder_qty), raw: (r) => r.reorder_qty, unit: "units" },
              { label: "Order value", value: (r) => (r.reorder_value > 0 ? inr(r.reorder_value) : "no price"), raw: (r) => (r.reorder_value > 0 ? r.reorder_value : null), unit: "₹" },
              { label: "Cover", value: (r) => cover(r.cover), raw: (r) => r.cover },
              { label: "Monthly use", value: (r) => num(r.demand_monthly), raw: (r) => r.demand_monthly, unit: "units" },
            ]} />
          {count > items.length && (
            <button type="button" onClick={() => setLimit((l) => l + MORE)} disabled={list.status === "loading"} className={`${buttonClass("secondary")} mt-3 w-full`}>
              {list.status === "loading" ? "Loading…" : `Show ${MORE} more · ${num(count - items.length)} remaining`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}

/** One item's reorder status, from the hospital's forecast catalogue. */
function ItemCheck() {
  const plant = usePlant();
  const catalogue = useCatalogue(plant);
  const [item, setItem] = useState<CatalogueItem | null>(null);
  useEffect(() => { setItem(catalogue.data?.[0] ?? null); }, [catalogue.data]);
  const risk = useFetchState<ItemRisk>(item ? `${DASHBOARD_API_BASE_URL}/forecast/item-risk?${new URLSearchParams({ Plant: plant, Material: item.Material })}` : null);
  const info = risk.data;
  const st = info?.status ? STATUS[info.status] : undefined;
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Head label="Check any item" note="Search a medicine or supply for its reorder status." />
        {catalogue.data?.length ? <ItemPicker label="Item" items={catalogue.data} value={item} onChange={setItem} /> : null}
      </div>
      <div className="mt-4">
        {catalogue.status === "error" ? <ErrorState what="the item list" status={catalogue.error.status} message={catalogue.error.message} onRetry={catalogue.retry} />
          : risk.status === "error" ? <ErrorState what="the item's status" status={risk.error.status} message={risk.error.message} onRetry={risk.retry} />
          : !item || risk.status === "loading" ? <div aria-hidden="true" className="h-40 rounded-card bg-skeleton motion-safe:animate-pulse" />
          : !info?.found ? <EmptyState title="This item has no reorder status" />
          : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <Badge tone={st?.tone ?? "neutral"}>{info.status}</Badge>
                <span className="text-body-sm text-ink-2">{st?.advice}</span>
                <span className="ml-auto text-body-sm text-sub tnum">cover {info.cover >= 999 ? "—" : `${info.cover.toFixed(1)} months`}</span>
              </div>
              <KeyFigures figures={[
                { label: "On hand", value: num(info.stock), note: "units" }, { label: "Monthly use", value: num(info.demand_monthly), note: "units" },
                { label: "To order", value: num(info.reorder_qty), note: "units" }, { label: "Order value", value: rupeesExact(info.reorder_value) },
                { label: "Stock value", value: rupeesExact(info.stock_value) }, { label: "Safety stock", value: num(info.safe_stock), note: "units" },
                { label: "Age", value: `${num(info.aging_days)} days` }, { label: "Three months' need", value: num(info.demand_forecast), note: "units" },
              ]} />
            </>
          )}
      </div>
    </Card>
  );
}

export default function ReplenishmentRiskDetail() {
  const type = useMaterialType("reorder");
  const plant = usePlant();
  const answer = useKpiAnswer<Insights>("/forecast/replenishment-insights", type.params);
  const [band, setBand] = useState<number | null>(null);
  const [drill, setDrill] = useState<{ at: Drill; open: boolean } | null>(null);
  const openItems = (at: Drill) => setDrill({ at, open: true });
  const toList = (b: number | null) => { setBand(b); document.getElementById("order-list")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const accuracy = answer.data?.totals?.accuracy;

  const about = (
    <>
      <p>Cover is how long current stock lasts at forecast usage. Each product is counted once per hospital, because each hospital orders its own.</p>
      <p className="mt-2">The order list is ranked by priority band (band 1 is already at zero stock, band 5 a planned top-up), then by months of cover; most of the queue carries no unit cost, so value is a sort, never the rank.</p>
      <p className="mt-2">Stock health gives each item one status, so a line can read &ldquo;Healthy&rdquo; and still need an order.{accuracy != null ? ` Forecast reliability ${Number(accuracy).toFixed(0)}%: a category-level back-test, reliable for planning totals, a guide for one item.` : ""}</p>
    </>
  );

  return (
    <KpiPage title={TITLE} source={USAGE} type={type} about={about}>
      <KpiBand answer={answer} what="the replenishment figures" ariaLabel="The requisition, the zero-stock lines and the cash in aging stock" height={180}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 4, row: 1 }, { col: 9, span: 4, row: 1 }]}>
        {(d) => {
          const r = d.reorder ?? {}, t = d.totals ?? {};
          const lines = Number(r.reorder_lines ?? 0), out = Number(r.out_of_stock_lines ?? 0);
          return (
            <>
              <KpiPanel id="requisition" hero icon={TbShoppingCartPlus} title="To order" context="the full requisition" place={{ col: 1, span: 4, row: 1 }}
                label={`${num(lines)} lines to order, ${num(Number(r.reorder_skus_all ?? 0))} distinct items across 5 priority bands`}
                drawer={{ figures: [{ label: "Lines to order", value: num(lines) }, { label: "Distinct items", value: num(Number(r.reorder_skus_all ?? 0)), note: "across 5 priority bands" }], about }}>
                <FigureBody value={num(lines)} lines={[`${num(Number(r.reorder_skus_all ?? 0))} distinct items across 5 priority bands`]} />
              </KpiPanel>
              <KpiPanel id="zero" interactive title="Order today" context="zero stock · band 1" place={{ col: 5, span: 4, row: 1 }}
                label={`${num(out)} lines at zero stock, ${pct1((out / Math.max(lines, 1)) * 100)} of the queue`}
                drawer={{ figures: [{ label: "Lines at zero stock", value: num(out), note: `band 1 · ${pct1((out / Math.max(lines, 1)) * 100)} of the queue` }] }}>
                <FigureBody value={num(out)} lines={[`band 1 · ${Math.round((out / Math.max(lines, 1)) * 100)}% of the queue`]}>
                  <button type="button" className={buttonClass("link-pill")} onClick={() => toList(1)}>Show them in the order list</button>
                </FigureBody>
              </KpiPanel>
              <KpiPanel id="aging-cash" interactive title="Cash in aging stock" context="over 6 months" place={{ col: 9, span: 4, row: 1 }}
                label={`${inr(Number(t.aging_value ?? 0))} in ${num(Number(t.aging_skus ?? 0))} items held over 6 months`}
                drawer={{ figures: [{ label: "Cash in aging stock", value: rupeesExact(Number(t.aging_value ?? 0)), note: `${num(Number(t.aging_skus ?? 0))} items over 6 months` }] }}>
                <FigureBody value={inr(Number(t.aging_value ?? 0))} lines={[`${num(Number(t.aging_skus ?? 0))} items over 6 months`]}>
                  <button type="button" className={buttonClass("link-pill")} onClick={() => openItems({ title: "Aging stock, every item", query: "kind=aging" })}>See every item</button>
                </FigureBody>
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the bands and stock health" ariaLabel="The requisition by priority band, and stock health" height={300}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
        {(d) => {
          const bands = d.priority ?? [];
          const lines = Number(d.reorder?.reorder_lines ?? 0);
          const spectrum = d.spectrum ?? [];
          return (
            <>
              <KpiPanel id="bands" interactive title="By priority band" context="click a band to filter" place={{ col: 1, span: 5, row: 1 }}
                label="Lines to order in each priority band; choose a band to filter the order list"
                drawer={{ table: <DrawerTable title="Every band" rows={bands} rowKey={(b) => String(b.band)} caption="Reorder lines by priority band"
                  columns={[
                    { label: "Band", value: (b) => `${b.band} · ${b.label}`, text: true },
                    { label: "Lines", value: (b) => num(b.lines), raw: (b) => b.lines },
                    { label: "Share", value: (b) => pct1(lines ? (b.lines / lines) * 100 : 0), raw: (b) => (lines ? (b.lines / lines) * 100 : null), unit: "%" },
                    { label: "Items", value: (b) => num(b.skus), raw: (b) => b.skus },
                    { label: "Priced lines", value: (b) => num(b.priced_lines ?? 0), raw: (b) => b.priced_lines },
                    { label: "Value (priced lines)", value: (b) => rupeesExact(b.value_priced ?? 0), raw: (b) => b.value_priced, unit: "₹" },
                  ]} />,
                  about: d.totals?.value_disclosure ? <p>{d.totals.value_disclosure}</p> : undefined }}>
                <RankBars ariaLabel="Lines to order by priority band" color={LOSS} format={countAbbr}
                  rows={bands.map((b) => ({ key: String(b.band), label: `${b.band} · ${b.label}`, sub: b.desc, value: b.lines, valueLabel: num(b.lines),
                    aside: `${pct1(lines ? (b.lines / lines) * 100 : 0)} · ${num(b.skus)} items`, color: BAND_COL[b.band], selected: band === b.band, onClick: () => toList(band === b.band ? null : b.band) }))} />
              </KpiPanel>
              <KpiPanel id="health" interactive title="Stock health across the catalogue" context={`${num(Number(d.totals?.total_skus ?? 0))} item–locations`} place={{ col: 6, span: 7, row: 1 }}
                label="Item–locations by stock status, with the stock value on hand; open a status for its items"
                drawer={{ table: <DrawerTable title="Every status" rows={spectrum} rowKey={(s) => s.status} caption="Item–locations by stock status"
                  columns={[
                    { label: "Status", value: (s) => s.status, text: true },
                    { label: "Item–locations", value: (s) => num(s.count), raw: (s) => s.count },
                    { label: "Stock on hand", value: (s) => rupeesExact(s.value), raw: (s) => s.value, unit: "₹" },
                    { label: "What to do", value: (s) => STATUS[s.status]?.advice ?? "—", text: true },
                  ]} />,
                  about: <p>One row per item per hospital: the same medicine can be short at one hospital and excess at another. Each item has exactly one status here, separate from the order list.</p> }}>
                <RankBars ariaLabel="Item–locations by stock status" color={PLAIN} format={countAbbr}
                  rows={spectrum.map((s) => ({ key: s.status, label: s.status, sub: STATUS[s.status]?.advice, value: s.count, valueLabel: num(s.count), aside: `${inr(s.value)} on hand`,
                    color: STATUS[s.status]?.color, onClick: () => openItems({ title: `${s.status}: items`, query: `status=${encodeURIComponent(s.status)}` }) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <OrderList band={band} onBand={setBand} type={type.type} />

      <KpiBand answer={answer} what="the pressure and the aging" ariaLabel="Reorder pressure, order now, sitting too long and cash locked by age" height={320}
        places={[{ col: 1, span: 3, row: 1 }, { col: 4, span: 3, row: 1 }, { col: 7, span: 3, row: 1 }, { col: 10, span: 3, row: 1 }]}>
        {(d) => {
          const cats = (d.by_category ?? []).slice(0, 7);
          const now = d.order_now ?? [], aging = d.aging ?? [], ladder = d.ladder ?? [];
          return (
            <>
              <KpiPanel id="pressure" title="Reorder pressure" context="by department" place={{ col: 1, span: 3, row: 1 }}
                label="The cash needed to restock each department"
                drawer={{ table: <DrawerTable title="Every department" rows={d.by_category ?? []} rowKey={(c) => c.group} caption="Reorder value by department"
                  columns={[
                    { label: "Department", value: (c) => catName(c.group), text: true },
                    { label: "To restock", value: (c) => rupeesExact(c.reorder_value), raw: (c) => c.reorder_value, unit: "₹" },
                    { label: "Items", value: (c) => num(c.reorder_count), raw: (c) => c.reorder_count },
                  ]} /> }}>
                <RankBars ariaLabel="Cash to restock by department" color={MEASURE} format={inr}
                  rows={cats.map((c) => ({ key: c.group, label: catName(c.group), value: c.reorder_value, valueLabel: inr(c.reorder_value), aside: `${num(c.reorder_count)} items` }))} />
              </KpiPanel>
              <KpiPanel id="order-now" interactive title="Order now" context="low cover, high value" place={{ col: 4, span: 3, row: 1 }}
                label="Items with low cover and high value: restock these first"
                drawer={{ table: <DrawerTable title="Order now" rows={now} rowKey={(r) => r.material} caption="Items to order now"
                  columns={[
                    { label: "Item", value: (r) => r.desc, text: true },
                    { label: "Value", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                    { label: "Qty", value: (r) => num(r.qty), raw: (r) => r.qty, unit: "units" },
                    { label: "Cover", value: (r) => cover(r.cover), raw: (r) => r.cover },
                  ]} /> }}>
                <div className="flex h-full flex-col">
                  <PanelPart>
                    <RankBars ariaLabel="Value of the items to order now" color={LOSS} format={inr}
                      rows={now.map((r) => ({ key: r.material, label: r.desc, sub: `order ${num(r.qty)} · ${cover(r.cover)} · ${catName(r.group)}`, value: r.value, valueLabel: inr(r.value) }))} />
                  </PanelPart>
                  <PanelLink onClick={() => openItems({ title: "Order now, every item", query: "kind=order_now" })} label="See every item to order now">See all</PanelLink>
                </div>
              </KpiPanel>
              <KpiPanel id="sitting" interactive title="Sitting too long" context="over 6 months" place={{ col: 7, span: 3, row: 1 }}
                label="Items aged over 6 months: review, redistribute or return"
                drawer={{ table: <DrawerTable title="Sitting too long" rows={aging} rowKey={(r) => r.material} caption="Items aged over 6 months"
                  columns={[
                    { label: "Item", value: (r) => r.desc, text: true },
                    { label: "Value", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                    { label: "Age (days)", value: (r) => num(r.aging_days), raw: (r) => r.aging_days },
                  ]} /> }}>
                <div className="flex h-full flex-col">
                  <PanelPart>
                    <RankBars ariaLabel="Value of the items sitting too long" color={LOSS} format={inr}
                      rows={aging.map((r) => ({ key: r.material, label: r.desc, sub: `${num(r.aging_days)} days${r.bucket ? ` · ${r.bucket}` : ""} · ${catName(r.group)}`, value: r.value, valueLabel: inr(r.value) }))} />
                  </PanelPart>
                  <PanelLink onClick={() => openItems({ title: "Sitting too long, every item", query: "kind=aging" })} label="See every item sitting too long">See all</PanelLink>
                </div>
              </KpiPanel>
              <KpiPanel id="ladder" interactive title="Cash locked by age" context="stock value by how long held" place={{ col: 10, span: 3, row: 1 }}
                label="Stock value by how long it has been held; open an age band for its items"
                drawer={{ table: <DrawerTable title="Every age band" rows={ladder} rowKey={(r) => r.bucket} caption="Stock value by age"
                  columns={[
                    { label: "Age", value: (r) => r.bucket, text: true },
                    { label: "Value", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                    { label: "Items", value: (r) => num(r.count), raw: (r) => r.count },
                  ]} /> }}>
                <RankBars ariaLabel="Stock value by age" color={MEASURE} format={inr}
                  rows={ladder.map((r) => ({ key: r.bucket, label: r.bucket, value: r.value, valueLabel: inr(r.value), aside: `${num(r.count)} items`,
                    onClick: () => openItems({ title: `Aged ${r.bucket}: items`, query: `aging=${encodeURIComponent(r.bucket)}` }) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <ItemCheck />

      {/* Always mounted, so opening it moves focus in and closing it brings focus back. */}
      <ListDrawer<RiskItem> url={drill ? `${DASHBOARD_API_BASE_URL}/forecast/risk-items?${drill.at.query}&${new URLSearchParams({ Plant: plant, limit: "500" })}` : null}
        open={!!drill?.open} onClose={() => setDrill((d) => (d ? { ...d, open: false } : d))} eyebrow={`${TITLE} · Items`} title={drill?.at.title ?? ""} noun="items" page={TITLE}
        rowKey={(r) => r.material} text={(r) => `${r.desc} ${r.material}`} columns={RISK_COLUMNS} />
    </KpiPage>
  );
}
