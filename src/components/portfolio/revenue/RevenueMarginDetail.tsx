"use client";
// Revenue history: the billed rupee, in points, on the older billed-sales tables (KpiShell, v10
// slice 4d; the menu adds the months: "Revenue history (Dec–May)").
//   band 1  the gross margin on billed items (hero) · each month in points of its billed revenue:
//           the gross margin and the stock issued with no bill, side by side on one scale
//   band 2  inpatient and outpatient on the same rate axis · margin at stake against the book rate,
//           by hospital or manufacturer
//   band 3  the profit pool by material group · how concentrated the margin is (the top 12 items)
// Every hospital, group, manufacturer and item opens its billed items in a drawer. Answer: GET
// /revenue/insights (network-wide; the billing tables are not cut by the hospital picker).
//
// The law this page keeps: billed cost of goods and internal goods issue are two SAP processes
// whose categories reconcile on only part of the revenue, so the two are shown on one scale and
// never in one sum. There is no "net margin" anywhere.
import React, { useMemo, useState } from "react";
import { TbReceipt2 } from "react-icons/tb";
import KpiShell from "@/components/hcg/KpiShell";
import Segmented from "@/components/hcg/Segmented";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { GOOD, LOSS, PLAIN } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPanel } from "@/components/portfolio/ledger/kpipage";
import { ErrorState } from "@/components/hcg/Notice";
import { kpiSourceLine } from "@/components/portfolio/ledger/kpiSource";
import { ListDrawer } from "@/components/portfolio/ledger/listDrawer";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { IP_COL, OP_COL } from "@/components/portfolio/margin/shared";
import { useFetchState } from "@/hooks/useFetchState";
import { SUB_PAGE_NAMES } from "@/lib/appName";
import { catName, inr, num } from "@/lib/kpiFormat";
import { useWindows } from "@/lib/useWindows";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { BILLING, pct1, signedPts } from "@/components/portfolio/procurement/consumption";
import { stakesOf } from "@/components/portfolio/ledger/billing";

const TITLE = SUB_PAGE_NAMES.revenueHistory;

type Totals = {
  revenue?: number; cost?: number; margin?: number; margin_pct?: number; internal_cost?: number; months?: number;
  ip_revenue?: number; op_revenue?: number; ip_share?: number; op_share?: number; ip_margin?: number; op_margin?: number;
  hospitals?: number; manufacturers?: number; materials?: number;
};
type Month = { label: string; revenue: number; margin: number; internal_cost: number; ip_revenue: number; ip_margin: number; op_revenue: number; op_margin: number };
type Entity = { revenue: number; margin: number; qty?: number; margin_pct: number };
type Insights = {
  ready?: boolean;
  totals?: Totals;
  timeline?: Month[];
  by_hospital?: (Entity & { hospital: string })[];
  by_manufacturer?: (Entity & { manufacturer: string })[];
  by_category?: (Entity & { group: string })[];
  top_items?: (Entity & { material: string; desc: string; group: string })[];
};
type Item = { material: string; desc: string; group: string; revenue: number; margin: number; margin_pct: number; qty: number };
type Dim = "hospital" | "manufacturer";
/** A list of billed items behind a figure: its title and its /revenue/items query. */
type Drill = { title: string; query: string };

const DIMS = [{ key: "hospital" as const, label: "Hospitals" }, { key: "manufacturer" as const, label: "Manufacturers" }];
/** A group under this share of the revenue folds into "Other and unlisted groups". */
const POOL_MIN_SHARE = 3;
const n = (v: unknown) => Number(v) || 0;
const rate = (m: number, r: number) => (r ? (m / r) * 100 : null);
/** A month's inpatient rate minus its outpatient rate, in points. */
const gapOf = (r: Month) => {
  const ip = rate(n(r.ip_margin), n(r.ip_revenue)), op = rate(n(r.op_margin), n(r.op_revenue));
  return ip != null && op != null ? ip - op : null;
};

const ITEM_COLUMNS = [
  { label: "Item", value: (r: Item) => r.desc, text: true },
  { label: "Material", value: (r: Item) => r.material, text: true },
  { label: "Group", value: (r: Item) => catName(r.group), text: true },
  { label: "Billed revenue", value: (r: Item) => rupeesExact(r.revenue), raw: (r: Item) => r.revenue, unit: "₹" as const },
  { label: "Margin", value: (r: Item) => rupeesExact(r.margin), raw: (r: Item) => r.margin, unit: "₹" as const },
  { label: "Margin rate", value: (r: Item) => pct1(r.margin_pct), raw: (r: Item) => r.margin_pct, unit: "%" as const },
  { label: "Sold", value: (r: Item) => num(r.qty), raw: (r: Item) => r.qty, unit: "units" as const },
];

export default function RevenueMarginDetail() {
  const answer = useFetchState<Insights>(`${DASHBOARD_API_BASE_URL}/revenue/insights`);
  const line = kpiSourceLine(BILLING, useWindows());
  const [dim, setDim] = useState<Dim>("hospital");
  const [drill, setDrill] = useState<{ at: Drill; open: boolean } | null>(null);
  const openItems = (at: Drill) => setDrill({ at, open: true });
  const d = answer.data;
  const t = d?.totals ?? {};
  const tl = d?.timeline ?? [];
  const book = n(t.margin_pct);

  // The month draw is the SUM OF THE MONTHS DRAWN, not totals.internal_cost: the endpoint sums every
  // month of internal issue while the timeline keeps to the billing months, so the scalar and the
  // bars can never disagree.
  const issuedDrawn = tl.reduce((s, r) => s + n(r.internal_cost), 0);
  const costPts = n(t.revenue) ? (n(t.cost) / n(t.revenue)) * 100 : 0;
  const drawPts = n(t.revenue) ? (issuedDrawn / n(t.revenue)) * 100 : 0;
  const ofMargin = n(t.margin) ? (issuedDrawn / n(t.margin)) * 100 : 0;
  const range = (xs: number[]) => (xs.length ? `${Math.min(...xs).toFixed(0)}%–${Math.max(...xs).toFixed(0)}%` : "—");
  const stakes = useMemo(() => (dim === "hospital"
    ? stakesOf((d?.by_hospital ?? []).map((r) => ({ ...r, name: r.hospital })), t, n(t.hospitals), "hospitals")
    : stakesOf((d?.by_manufacturer ?? []).map((r) => ({ ...r, name: r.manufacturer })), t, n(t.manufacturers), "manufacturers")), [d, dim]); // eslint-disable-line react-hooks/exhaustive-deps

  const about = (
    <>
      <p>Billed pharmacy revenue, its true margin, and what leaves the shelf with no bill, on the older billed-sales tables (kept to their months on purpose).</p>
      <p className="mt-2">Billed cost of goods and internal goods issue are separate SAP processes, so they share a scale here, never a sum: internal consumption is not subtracted from margin anywhere on this page.</p>
    </>
  );
  // A failure, or an answer the server says is not built yet, takes the page's place.
  const failure = answer.status === "error"
    ? <ErrorState what="the revenue history" status={answer.error.status} message={answer.error.message} onRetry={answer.retry} />
    : d && !d.ready ? <ErrorState what="the revenue history" message="The sales figures are still being processed. Check back shortly." onRetry={answer.retry} /> : null;

  return (
    <KpiShell title={TITLE} about={about} source={line.source} asOf={line.asOf} hospital={false}>
      {failure ?? (
        <>
          <KpiBand answer={answer} what="the revenue history" ariaLabel="Gross margin, and each month in points of billed revenue" height={280}
            places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
            {() => (
              <>
                <KpiPanel id="margin" hero icon={TbReceipt2} page={TITLE} title="Gross margin on billed items" context={`${n(t.months)} months`} place={{ col: 1, span: 4, row: 1 }}
                  label={`Gross margin ${book.toFixed(2)}% on billed items: of every ₹100 billed, ₹${costPts.toFixed(2)} is cost of goods. Separately, ${drawPts.toFixed(2)} points of stock were issued with no bill`}
                  drawer={{ figures: [
                    { label: "Billed revenue", value: rupeesExact(n(t.revenue)) },
                    { label: "Gross margin", value: rupeesExact(n(t.margin)), note: `${book.toFixed(2)}% of billed revenue` },
                    { label: "Cost of goods", value: rupeesExact(n(t.cost)), note: `${costPts.toFixed(2)} points of every ₹100 billed` },
                    { label: "Issued with no bill (at cost)", value: rupeesExact(issuedDrawn), note: `${drawPts.toFixed(2)} points · ${ofMargin.toFixed(1)}% of the gross margin; never subtracted from it` },
                    { label: "Hospitals' margin rates", value: range((d?.by_hospital ?? []).map((r) => n(r.margin_pct))) },
                    { label: "Material groups' margin rates", value: range((d?.by_category ?? []).map((r) => n(r.margin_pct))) },
                  ], about }}>
                  <FigureBody value={`${book.toFixed(2)}%`} lines={[
                    `per ₹100 billed: ₹${costPts.toFixed(2)} cost, ₹${book.toFixed(2)} margin`,
                    `${drawPts.toFixed(2)} pts issued with no bill · ${ofMargin.toFixed(1)}% of margin`,
                    `hospitals ${range((d?.by_hospital ?? []).map((r) => n(r.margin_pct)))} · groups ${range((d?.by_category ?? []).map((r) => n(r.margin_pct)))}`,
                  ]} />
                </KpiPanel>
                <KpiPanel id="months" page={TITLE} title="Each month, in points" context={`book rate ${pct1(book)}`} place={{ col: 5, span: 8, row: 1 }}
                  label="Each month's gross margin and stock issued with no bill, in points of that month's billed revenue"
                  drawer={{ size: "wide", table: <DrawerTable title="Each month" rows={tl} rowKey={(r) => r.label} caption="Margin and internal draw by month"
                    columns={[
                      { label: "Month", value: (r) => r.label, text: true },
                      { label: "Billed revenue", value: (r) => rupeesExact(n(r.revenue)), raw: (r) => n(r.revenue), unit: "₹" },
                      { label: "Gross margin", value: (r) => rupeesExact(n(r.margin)), raw: (r) => n(r.margin), unit: "₹" },
                      { label: "Margin, points", value: (r) => (rate(n(r.margin), n(r.revenue)) ?? 0).toFixed(2), raw: (r) => rate(n(r.margin), n(r.revenue)), unit: "pts" },
                      { label: "Issued unbilled", value: (r) => rupeesExact(n(r.internal_cost)), raw: (r) => n(r.internal_cost), unit: "₹" },
                      { label: "Draw, points", value: (r) => (rate(n(r.internal_cost), n(r.revenue)) ?? 0).toFixed(2), raw: (r) => rate(n(r.internal_cost), n(r.revenue)), unit: "pts" },
                    ]} /> }}>
                  <MonthCombo layout="group" ariaLabel="Gross margin and internal draw by month, in points" format={(v) => `${v.toFixed(0)} pts`}
                    series={[{ key: "margin", label: "Gross margin", color: GOOD }, { key: "draw", label: "Issued with no bill", color: LOSS }]}
                    months={tl.map((r) => ({ key: r.label, label: r.label, values: { margin: rate(n(r.margin), n(r.revenue)), draw: rate(n(r.internal_cost), n(r.revenue)) },
                      detail: `${inr(n(r.revenue))} billed, ${inr(n(r.internal_cost))} issued unbilled` }))} />
                </KpiPanel>
              </>
            )}
          </KpiBand>

          <KpiBand answer={answer} what="the channels and stakes" ariaLabel="Inpatient and outpatient, and margin at stake" height={360}
            places={[{ col: 1, span: 5, row: 1 }, { col: 6, span: 7, row: 1 }]}>
            {() => {
              const channels = [
                { key: "ip", label: "Inpatient", color: IP_COL, rev: n(t.ip_revenue), share: n(t.ip_share), mg: n(t.ip_margin) },
                { key: "op", label: "Outpatient", color: OP_COL, rev: n(t.op_revenue), share: n(t.op_share), mg: n(t.op_margin) },
              ];
              return (
                <>
                  <KpiPanel id="channels" page={TITLE} title="Inpatient and outpatient" context={`IP ${pct1(n(t.ip_share))} of revenue`} place={{ col: 1, span: 5, row: 1 }}
                    label={`Inpatient is ${pct1(n(t.ip_share))} of billed revenue; each month's margin rate by channel on one axis`}
                    drawer={{ table: <>
                      <DrawerTable title="The two channels" rows={channels} rowKey={(c) => c.key} caption="Billed revenue and margin by channel"
                        columns={[
                          { label: "Channel", value: (c) => c.label, text: true },
                          { label: "Revenue", value: (c) => rupeesExact(c.rev), raw: (c) => c.rev, unit: "₹" },
                          { label: "Share", value: (c) => pct1(c.share), raw: (c) => c.share, unit: "%" },
                          { label: "Margin", value: (c) => rupeesExact(c.mg), raw: (c) => c.mg, unit: "₹" },
                          { label: "Rate", value: (c) => (c.rev ? pct1((c.mg / c.rev) * 100) : "—"), raw: (c) => rate(c.mg, c.rev), unit: "%" },
                        ]} />
                      <DrawerTable title="Each month" rows={tl} rowKey={(r) => r.label} caption="Margin rate by channel and month"
                        columns={[
                          { label: "Month", value: (r) => r.label, text: true },
                          { label: "Inpatient rate", value: (r) => { const v = rate(n(r.ip_margin), n(r.ip_revenue)); return v == null ? "—" : pct1(v); }, raw: (r) => rate(n(r.ip_margin), n(r.ip_revenue)), unit: "%" },
                          { label: "Outpatient rate", value: (r) => { const v = rate(n(r.op_margin), n(r.op_revenue)); return v == null ? "—" : pct1(v); }, raw: (r) => rate(n(r.op_margin), n(r.op_revenue)), unit: "%" },
                          { label: "Gap", value: (r) => { const g = gapOf(r); return g == null ? "—" : signedPts(g); }, raw: (r) => gapOf(r), unit: "pts" },
                        ]} />
                    </> }}>
                    <MonthCombo layout="group" ariaLabel="Margin rate by channel and month" format={(v) => `${v.toFixed(0)}%`}
                      series={channels.map((c) => ({ key: c.key, label: c.label, color: c.color }))}
                      months={tl.map((r) => ({ key: r.label, label: r.label, values: { ip: rate(n(r.ip_margin), n(r.ip_revenue)), op: rate(n(r.op_margin), n(r.op_revenue)) } }))} />
                  </KpiPanel>
                  <KpiPanel id="stake" interactive page={TITLE} title="Margin at stake" context={`against the book rate ${pct1(book)}`} place={{ col: 6, span: 7, row: 1 }}
                    label={`Margin at stake against the book rate, by ${dim}; open one for its billed items`}
                    drawer={{
                      table: <DrawerTable title={`Every ${dim} and the rest`} rows={stakes} rowKey={(r) => r.name} caption="Margin at stake against the book rate"
                        columns={[
                          { label: dim === "hospital" ? "Hospital" : "Manufacturer", value: (r) => r.name, text: true },
                          { label: "Billed revenue", value: (r) => rupeesExact(r.revenue), raw: (r) => r.revenue, unit: "₹" },
                          { label: "Margin rate", value: (r) => pct1(r.margin_pct), raw: (r) => r.margin_pct, unit: "%" },
                          { label: "At stake", value: (r) => rupeesExact(r.at_stake), raw: (r) => r.at_stake, unit: "₹" },
                          { label: "Margin a unit", value: (r) => (r.qty ? rupeesExact(r.margin / r.qty) : "—"), raw: (r) => (r.qty ? r.margin / r.qty : null), unit: "₹" },
                        ]} />,
                      about: <p>Rupees, not rates: revenue × (this one&apos;s margin % − the book&apos;s {pct1(book)}). A large hospital two points light costs more than a small one twenty points rich.</p>,
                    }}>
                    <div className="flex h-full min-h-0 flex-col gap-2">
                      <Segmented label="Margin at stake by" value={dim} options={DIMS} onChange={setDim} className="self-start" />
                      <div className="min-h-0 flex-1">
                        <RankBars signed negativeColor={LOSS} ariaLabel={`Margin at stake by ${dim}`} color={GOOD} format={inr}
                          rows={stakes.map((r) => ({ key: r.name, label: r.name, value: r.at_stake, valueLabel: `${r.at_stake >= 0 ? "+" : "−"}${inr(Math.abs(r.at_stake))}`,
                            aside: `${inr(r.revenue)} · ${pct1(r.margin_pct)}`, color: r.resid ? PLAIN : undefined,
                            onClick: r.resid ? undefined : () => openItems({ title: r.name, query: `${dim}=${encodeURIComponent(r.name)}` }) }))} />
                      </div>
                    </div>
                  </KpiPanel>
                </>
              );
            }}
          </KpiBand>

          <KpiBand answer={answer} what="the profit pool and concentration" ariaLabel="Profit pool by material group, and the top items' margin" height={380}
            places={[{ col: 1, span: 6, row: 1 }, { col: 7, span: 6, row: 1 }]}>
            {() => {
              const rev = n(t.revenue), mar = n(t.margin);
              const groups = [...(d?.by_category ?? [])].sort((a, b) => n(b.revenue) - n(a.revenue));
              const kept = groups.filter((g) => rev && (n(g.revenue) / rev) * 100 >= POOL_MIN_SHARE);
              const foldRev = rev - kept.reduce((s, g) => s + n(g.revenue), 0), foldMar = mar - kept.reduce((s, g) => s + n(g.margin), 0);
              const pool = [
                ...kept.map((g) => ({ name: g.group, revenue: n(g.revenue), margin: n(g.margin), margin_pct: n(g.margin_pct), fold: false })),
                ...(foldRev > 0 ? [{ name: "Other and unlisted groups", revenue: foldRev, margin: foldMar, margin_pct: (foldMar / foldRev) * 100, fold: true }] : []),
              ];
              const items = [...(d?.top_items ?? [])].sort((a, b) => n(b.margin) - n(a.margin));
              let run = 0;
              const cum = items.map((r) => { run += n(r.margin); return mar ? (run / mar) * 100 : 0; });
              return (
                <>
                  <KpiPanel id="pool" interactive page={TITLE} title="Profit pool" context="margin by material group" place={{ col: 1, span: 6, row: 1 }}
                    label="Gross margin by material group, with each group's share of revenue and its rate; open a group for its billed items"
                    drawer={{ table: <DrawerTable title="Every group" rows={groups} rowKey={(g) => g.group} caption="Billed revenue and margin by material group"
                      columns={[
                        { label: "Group", value: (g) => catName(g.group), text: true },
                        { label: "Billed revenue", value: (g) => rupeesExact(n(g.revenue)), raw: (g) => n(g.revenue), unit: "₹" },
                        { label: "Share of revenue", value: (g) => pct1(rev ? (n(g.revenue) / rev) * 100 : 0), raw: (g) => (rev ? (n(g.revenue) / rev) * 100 : null), unit: "%" },
                        { label: "Margin", value: (g) => rupeesExact(n(g.margin)), raw: (g) => n(g.margin), unit: "₹" },
                        { label: "Margin rate", value: (g) => pct1(n(g.margin_pct)), raw: (g) => n(g.margin_pct), unit: "%" },
                      ]} />,
                      about: <p>Groups under {POOL_MIN_SHARE}% of the revenue are folded into one row, whose margin is still their combined margin.</p> }}>
                    <RankBars ariaLabel="Gross margin by material group" color={GOOD} format={inr}
                      rows={pool.map((g) => ({ key: g.name, label: catName(g.name), value: g.margin, valueLabel: inr(g.margin), color: g.fold ? PLAIN : undefined,
                        aside: `${pct1(rev ? (g.revenue / rev) * 100 : 0)} of revenue · ${pct1(g.margin_pct)} rate`,
                        onClick: g.fold ? undefined : () => openItems({ title: catName(g.name), query: `group=${encodeURIComponent(g.name)}` }) }))} />
                  </KpiPanel>
                  <KpiPanel id="concentration" interactive page={TITLE} title={`Top ${items.length} items`} context={`${pct1(cum[cum.length - 1] ?? 0)} of the margin`} place={{ col: 7, span: 6, row: 1 }}
                    label={`How concentrated the margin is: these ${items.length} of ${num(n(t.materials))} materials hold ${pct1(cum[cum.length - 1] ?? 0)} of all billed margin; open one for its billed lines`}
                    drawer={{ table: <DrawerTable title="The top items, with the running share of all margin" rows={items.map((r, i) => ({ ...r, cum: cum[i] }))} rowKey={(r) => r.material} caption="Top items by margin"
                      columns={[
                        { label: "Item", value: (r) => r.desc, text: true },
                        { label: "Group", value: (r) => catName(r.group), text: true },
                        { label: "Billed revenue", value: (r) => rupeesExact(n(r.revenue)), raw: (r) => n(r.revenue), unit: "₹" },
                        { label: "Margin", value: (r) => rupeesExact(n(r.margin)), raw: (r) => n(r.margin), unit: "₹" },
                        { label: "Margin rate", value: (r) => pct1(n(r.margin_pct)), raw: (r) => n(r.margin_pct), unit: "%" },
                        { label: "Running share of all margin", value: (r) => pct1(r.cum), raw: (r) => r.cum, unit: "%" },
                        { label: "Margin a unit", value: (r) => (n(r.qty) ? rupeesExact(n(r.margin) / n(r.qty)) : "—"), raw: (r) => (n(r.qty) ? n(r.margin) / n(r.qty) : null), unit: "₹" },
                      ]} /> }}>
                    <RankBars ariaLabel="Gross margin of the top items" color={GOOD} format={inr}
                      rows={items.map((r, i) => ({ key: r.material, label: r.desc, sub: catName(r.group), value: n(r.margin), valueLabel: inr(n(r.margin)),
                        color: n(r.margin_pct) >= book ? undefined : PLAIN, aside: `${pct1(n(r.margin_pct))} · running ${pct1(cum[i])}`,
                        onClick: () => openItems({ title: r.desc, query: `material=${encodeURIComponent(r.material)}` }) }))} />
                  </KpiPanel>
                </>
              );
            }}
          </KpiBand>
        </>
      )}
      {/* Always mounted, so opening it moves focus in and closing it brings focus back. */}
      <ListDrawer<Item> url={drill ? `${DASHBOARD_API_BASE_URL}/revenue/items?${drill.at.query}&limit=500` : null} open={!!drill?.open}
        onClose={() => setDrill((d) => (d ? { ...d, open: false } : d))}
        eyebrow={`${TITLE} · Billed items`} title={drill?.at.title ?? ""} noun="billed items" page={TITLE}
        rowKey={(r) => r.material} text={(r) => `${r.desc} ${r.material}`} columns={ITEM_COLUMNS} />
    </KpiShell>
  );
}
