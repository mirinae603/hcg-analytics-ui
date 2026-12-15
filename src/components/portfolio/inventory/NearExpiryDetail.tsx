"use client";
// Near Expiry: the stock that will expire, or already has, at the last count. The decision it asks
// for is what is lost (already expired) and what can still be sold (within 180 days), so:
//   band 1  the exposure within 180 days on the hero (lost · sellable · batches) · the cost
//           expiring each coming month
//   band 2  the expiry ladder: the four slabs that need a decision, then the two that do not yet;
//           each slab opens its item lines (search, CSV)
//   band 3  the exposure by category
// then every batch in the table. Answers: GET /kpi/near-expiry/insights for the hospital and
// material type chosen, and /kpi/near-expiry/items for a slab's lines.
import React, { useMemo, useState } from "react";
import { TbClockExclamation } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { LOSS, URGENCY } from "@/components/portfolio/analyticsColors";
import DetailDrawer, { DrawerSection } from "@/components/portfolio/ledger/DetailDrawer";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer, usePageName, usePlant } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { ExactTable } from "@/components/portfolio/executive/shared";
import { ErrorState } from "@/components/hcg/Notice";
import { useFetchState } from "@/hooks/useFetchState";
import { useMaterialType } from "@/hooks/useMaterialType";
import { catName, countAbbr, inr, num } from "@/lib/kpiFormat";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { EXPIRY_SLABS, STOCK } from "./shared";

type Insights = {
  totals?: { exposure?: number; skus?: number; expired_value?: number; urgent_value?: number; mrp_exposure?: number };
  timeline?: { label: string; value: number; count: number }[];
  categories?: { name: string; value: number; skus: number }[];
  ladder?: { slab: string; value?: number; items?: number; lines?: number }[];
  ladder_asof?: string | null;
};
type ItemLine = { material: string; desc: string; batch: string | null; plant: string; qty: number; value: number; mrp: number; days: number; expiry: string | null; slab: string };
type Items = { count: number; returned: number; items: ItemLine[]; asof: string | null };
type Slab = (typeof EXPIRY_SLABS)[number];

const COLUMNS = [
  { field: "plant", label: "Hospital" }, { field: "material", label: "Material" }, { field: "material_desc", label: "Description" },
  { field: "batch", label: "Batch" }, { field: "expiry_date", label: "Expiry", kind: "date" as const },
  { field: "days_to_expiry", label: "Days left", kind: "num" as const }, { field: "expiry_bucket", label: "Bucket" },
  { field: "total_cost", label: "Value", kind: "inr" as const },
];

/** A slab's item lines, largest first: searchable, and the shown lines download as CSV. */
function SlabDrawer({ slab, type, open, onClose }: { slab: Slab; type: string; open: boolean; onClose: () => void }) {
  const plant = usePlant();
  const page = usePageName();
  const [q, setQ] = useState("");
  const params = new URLSearchParams({ slab: slab.key, Plant: plant, limit: "500", ...(type ? { Category: type } : {}) });
  const items = useFetchState<Items>(`${DASHBOARD_API_BASE_URL}/kpi/near-expiry/items?${params.toString()}`);
  const shown = useMemo(() => {
    const all = items.data?.items ?? [];
    const ql = q.trim().toLowerCase();
    return ql ? all.filter((r) => String(r.desc ?? "").toLowerCase().includes(ql) || String(r.material).toLowerCase().includes(ql)) : all;
  }, [items.data, q]);
  const d = items.data;
  return (
    <DetailDrawer open={open} onClose={onClose} eyebrow={`${page} · Expiry ladder`} title={slab.label} size="wide"
      sub={d ? `${num(d.count)} item lines expiring in this band${d.asof ? ` · as on ${d.asof}` : ""}` : undefined}
      tabs={[{
        key: "items", label: "Items", render: () => items.status === "error" ? (
          <ErrorState what="the item lines" status={items.error.status} message={items.error.message} onRetry={items.retry} />
        ) : items.status === "loading" ? (
          <div aria-hidden="true" className="space-y-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-9 rounded-control bg-skeleton motion-safe:animate-pulse" />)}</div>
        ) : (
          <DrawerSection title={`${num(shown.length)} of ${num(d?.returned ?? 0)} lines`} note={d && d.count > d.returned ? `The ${num(d.returned)} largest of ${num(d.count)}; the table on the page has every batch.` : undefined}>
            <label className="mb-3 block">
              <span className="text-meta text-sub">Search the items</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item name or code" autoComplete="off"
                className="mt-1 h-9 w-full rounded-control border border-field-edge bg-surface px-3 text-body-sm text-ink placeholder:text-placeholder focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
            </label>
            <ExactTable rows={shown} rowKey={(r) => `${r.material}|${r.batch}|${r.plant}`} caption={`Near expiry ${slab.label}`} page={page}
              empty={q ? "No items match the search." : "No items in this band."}
              // The file keeps the batch, the hospital and the band as their own columns, as it
              // did before v10; the screen puts the batch and hospital under the item's name.
              csvColumns={[
                { label: "Material", value: (r) => r.material, text: true },
                { label: "Description", value: (r) => r.desc, text: true },
                { label: "Batch", value: (r) => r.batch ?? "", text: true },
                { label: "Hospital", value: (r) => r.plant, text: true },
                { label: "Qty", value: (r) => r.qty, raw: (r) => r.qty, unit: "units" },
                { label: "Value", value: (r) => r.value, raw: (r) => r.value, unit: "₹" },
                { label: "MRP", value: (r) => r.mrp, raw: (r) => r.mrp, unit: "₹" },
                { label: "Days left", value: (r) => r.days, raw: (r) => r.days },
                { label: "Expiry", value: (r) => r.expiry ?? "", text: true },
                { label: "Band", value: (r) => r.slab, text: true },
              ]}
              columns={[
                { label: "Item", value: (r) => <><span className="block max-w-[260px] truncate" title={r.desc}>{r.desc}</span><span className="block text-meta font-normal text-sub">{[r.batch, r.plant].filter(Boolean).join(" · ")}</span></>, raw: (r) => r.desc, text: true },
                { label: "Material", value: (r) => r.material, text: true },
                { label: "Days left", value: (r) => num(r.days), raw: (r) => r.days },
                { label: "Expiry", value: (r) => r.expiry ?? "—", text: true },
                { label: "Qty", value: (r) => num(r.qty), raw: (r) => r.qty, unit: "units" },
                { label: "Value", value: (r) => inr(r.value), raw: (r) => r.value, unit: "₹" },
                { label: "MRP", value: (r) => inr(r.mrp), raw: (r) => r.mrp, unit: "₹" },
              ]} />
          </DrawerSection>
        ),
      }]} />
  );
}

export default function NearExpiryDetail() {
  const type = useMaterialType("stock");
  const answer = useKpiAnswer<Insights>("/kpi/near-expiry/insights", type.params);
  const [slab, setSlab] = useState<{ s: Slab; open: boolean } | null>(null);
  const catDrill = useDrillDrawer({ kpi: "near-expiry", dim: "material_group", measure: "total_cost", noun: "items", dimLabel: "Category", format: inr, type: type.type });

  const about = (
    <p>Each batch on the shelf at the stock count, by the days left to its expiry date, valued at cost. Exposure is the stock that has expired or expires within 180 days; the ladder adds the batches with longer shelf life.</p>
  );

  return (
    <KpiPage kpiKey="near-expiry" source={STOCK} type={type} about={about}>
      <KpiBand answer={answer} what="the expiry figures" ariaLabel="Expiry exposure and the months ahead" height={240}
        places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
        {(d) => {
          const t = d.totals ?? {};
          const exposure = Number(t.exposure ?? 0), expired = Number(t.expired_value ?? 0), urgent = Number(t.urgent_value ?? 0);
          const sellable = Math.max(exposure - expired, 0);
          const tl = d.timeline ?? [];
          return (
            <>
              <KpiPanel id="exposure" hero icon={TbClockExclamation} title="Expiry exposure" context="within 180 days" place={{ col: 1, span: 5, row: 1 }}
                label={`Expiry exposure ${inr(exposure)} at cost: ${inr(expired)} already expired, ${inr(sellable)} still sellable`}
                drawer={{
                  figures: [
                    { label: "Exposure at cost", value: rupeesExact(exposure), note: "expired or expiring within 180 days" },
                    { label: "At retail (MRP)", value: rupeesExact(Number(t.mrp_exposure ?? 0)) },
                    { label: "Already expired", value: rupeesExact(expired), note: "write-off: cannot be recovered", color: URGENCY.now },
                    { label: "Still sellable", value: rupeesExact(sellable), note: `${inr(urgent)} of it inside 30 days` },
                    { label: "Batches", value: num(Number(t.skus ?? 0)) },
                  ],
                  about,
                }}>
                <FigureBody value={inr(exposure)} lines={[
                  `${inr(Number(t.mrp_exposure ?? 0))} retail · ${num(Number(t.skus ?? 0))} batches`,
                  `Already expired ${inr(expired)} · still sellable ${inr(sellable)}`,
                  `${inr(urgent)} of it inside 30 days`,
                  ...(d.ladder_asof ? [`Stock position as on ${d.ladder_asof}`] : []),
                ]} />
              </KpiPanel>
              <KpiPanel id="months" title="Expiring each month" context="at cost, not yet expired" place={{ col: 6, span: 7, row: 1 }}
                label={`Cost value expiring each coming month, ${tl.length} months`}
                drawer={{
                  table: <DrawerTable title="Each month" rows={tl} rowKey={(m) => m.label} caption="Cost value expiring each month"
                    columns={[
                      { label: "Month", value: (m) => m.label, text: true },
                      { label: "Cost expiring", value: (m) => rupeesExact(m.value), raw: (m) => m.value, unit: "₹" },
                      { label: "Batches", value: (m) => num(m.count), raw: (m) => m.count },
                    ]} />,
                }}>
                <MonthCombo ariaLabel="Cost value expiring each month" format={inr}
                  series={[{ key: "value", label: "Cost expiring", color: LOSS }]}
                  months={tl.map((m) => ({ key: m.label, label: m.label, values: { value: m.value }, detail: `${num(m.count)} batches` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the expiry ladder" ariaLabel="Expiry ladder" height={230}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {(d) => {
          const at = new Map((d.ladder ?? []).map((r) => [r.slab, r]));
          const rows = EXPIRY_SLABS.map((s) => ({ s, value: Number(at.get(s.key)?.value ?? 0), items: Number(at.get(s.key)?.items ?? 0), lines: Number(at.get(s.key)?.lines ?? 0) }));
          const act = rows.filter((r) => r.s.act), later = rows.filter((r) => !r.s.act);
          const sum = (rs: typeof rows) => rs.reduce((t, r) => t + r.value, 0);
          const ladder = (rs: typeof rows, label: string) => (
            <RankBars ariaLabel={label} color={LOSS} format={inr}
              rows={rs.map((r) => ({ key: r.s.key, label: r.s.label, value: r.value, valueLabel: inr(r.value), color: r.s.color, aside: `${countAbbr(r.items)} items · ${countAbbr(r.lines)} batches`, onClick: () => setSlab({ s: r.s, open: true }) }))} />
          );
          const table = (rs: typeof rows, title: string) => (
            <DrawerTable title={title} rows={rs} rowKey={(r) => r.s.key} caption={`Expiry ladder, ${title.toLowerCase()}`}
              columns={[
                { label: "Band", value: (r) => r.s.label, text: true },
                { label: "Value", value: (r) => rupeesExact(r.value), raw: (r) => r.value, unit: "₹" },
                { label: "Items", value: (r) => num(r.items), raw: (r) => r.items },
                { label: "Batches", value: (r) => num(r.lines), raw: (r) => r.lines },
              ]} />
          );
          return (
            <>
              <KpiPanel id="decide" interactive title="Needs a decision" context={`within 180 days · ${inr(sum(act))}`} place={{ col: 1, span: 7, row: 1 }}
                label={`Needs a decision within 180 days: ${inr(sum(act))}`}
                drawer={{ table: table(act, "Needs a decision"), about: <p>The bands that expire within 180 days: the exposure above is their sum. Open a band for its item lines.</p> }}>
                {ladder(act, "Expiry bands that need a decision")}
              </KpiPanel>
              <KpiPanel id="later" interactive title="Not yet at risk" context={`beyond 180 days · ${inr(sum(later))}`} place={{ col: 8, span: 5, row: 1 }}
                label={`Not yet at risk, beyond 180 days: ${inr(sum(later))}`}
                drawer={{ table: table(later, "Not yet at risk") }}>
                {ladder(later, "Expiry bands not yet at risk")}
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the exposure by category" ariaLabel="Expiry exposure by category" height={320}
        places={[{ col: 1, span: 12, row: 1 }]}>
        {(d) => {
          const cats = (d.categories ?? []).slice(0, 10);
          return (
            <KpiPanel id="categories" interactive title="By category" context="cost value near expiry" place={{ col: 1, span: 12, row: 1 }}
              label="Expiry exposure by category"
              drawer={{
                table: <DrawerTable title="Every category" rows={d.categories ?? []} rowKey={(c) => c.name} caption="Expiry exposure by category"
                  columns={[
                    { label: "Category", value: (c) => catName(c.name), text: true },
                    { label: "Value", value: (c) => rupeesExact(c.value), raw: (c) => c.value, unit: "₹" },
                    { label: "SKUs", value: (c) => num(c.skus), raw: (c) => c.skus },
                  ]} />,
              }}>
              <RankBars ariaLabel="Expiry exposure by category" color={LOSS} format={inr}
                rows={cats.map((c) => ({ key: c.name, label: catName(c.name), value: c.value, valueLabel: inr(c.value), aside: `${num(c.skus)} SKUs`, onClick: () => catDrill.open(c.name, catName(c.name)) }))} />
            </KpiPanel>
          );
        }}
      </KpiBand>

      <TableCard title="Every batch" note="Batch-level expiry at the count; sort, search and export below." kpiKey="near-expiry" columns={COLUMNS} type={type.type} />
      {slab && <SlabDrawer slab={slab.s} type={type.type} open={slab.open} onClose={() => setSlab({ ...slab, open: false })} />}
      {catDrill.drawer}
    </KpiPage>
  );
}
