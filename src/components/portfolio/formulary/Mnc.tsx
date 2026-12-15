"use client";
// Formulary Compliance — MNC products tab. HCG's list of MNC and immunotherapy products (received
// 31-10-2026) applied to the IP and OP sales lines of every month, at cost (units sold on the
// quantity view), for HCG's measures in HCG's order: Overall MNC products (the whole list: MNC
// immunotherapy + Indian immunotherapy + MNC non-immunotherapy — HCG: "overall is 100; within
// that split"), MNC immunotherapy, Indian immunotherapy, Overall immunotherapy and MNC
// (non-immunotherapy), each named as the answer names it. Every filter on the strip applies, the
// MNC filter included (its presets pick a measure's groups).
//
// From one /formulary/mnc answer: the five measures as bars on one scale (IP and OP under each,
// the share of the selection's sales after it) beside a 100% bar of the four disjoint groups for
// the selection and for each region, then unit-wise and region-wise tables of the five measures
// (in lakhs, the unit in the heading; exact figures in each table's CSV, and the measures' in
// their own drawer). A measure's bar or its
// column heading opens the items behind that measure; a unit
// row opens that unit's items on the list (/formulary/mnc/items, Mnc = the measure's groups, so
// the rows add up to the measure). Before the list is built (meta.mnc_groups empty) the tab
// says how to build it.
import { ErrorState } from "@/components/hcg/Notice";
import { unpublishedLine } from "@/components/hcg/notice";
import React, { useCallback, useState } from "react";
import KpiTable from "@/components/portfolio/LazyKpiTable";
import type { Col } from "@/lib/kpiRegistry";
import { Card, Head, Skeleton, RowStyles, INK, LINE, RULE, SEL_BG, CARD, TABLE_HEAD, FILL } from "@/components/portfolio/ledger/kit";
import { StackBars } from "@/components/portfolio/ledger/charts";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { dayLabel, pct } from "@/components/portfolio/ledger/format";
import { DownloadCsv, type CsvColumn } from "@/components/portfolio/table/DownloadCsv";
import DetailDrawer, { DrawerSection, useDrawer } from "@/components/portfolio/ledger/DetailDrawer";
import { LinkButton } from "@/components/portfolio/ledger/panel";
import { DataTable } from "@/components/portfolio/spend/DataTable";
import { staleStyle } from "@/components/portfolio/ledger/onescreen";
import { useHeld } from "@/hooks/useHeld";
import { formularyApplies } from "@/lib/filterApplicability";
import { LIST_SEP, selectionWords, type FilterOptions } from "@/lib/dashboardFilters";
import { FORMULARY_PAGE, Notice, SlideOver } from "./parts";
import { measureOf, perBasis, type Measure } from "./measure";
import { Notes } from "./Consumption";
import { drillGroups, listedPlaces, regionGroups, type MncAnswer, type MncMeasure } from "./consumption";
import { filterParams, useMnc, type Filters, type Meta } from "./api";


/** Each group's hue by its place among the groups on HCG's list (listedPlaces): sky, apricot and
 *  rose in this order (MNC immunotherapy, Indian immunotherapy, MNC non-immunotherapy), and stone,
 *  hatched, for what is not on the list (DESIGN.md "Semantic jobs"). Rose/stone and apricot/rose
 *  are weak colour-blind pairs: the hatch and each group's printed value are their cues
 *  (tests/dashboard/chartPalette pins them). */
const LISTED_HUES = [FILL.sky, FILL.apricot, FILL.rose];
const groupCol = (place: number | null) =>
  (place != null && place < LISTED_HUES.length ? { color: LISTED_HUES[place] } : { color: FILL.stone, hatched: true });

const ITEM_COLS = perBasis((m): Col[] => [
  { field: "material", label: "Material" },
  { field: "material_desc", label: "Item" },
  { field: "generic_name", label: "Generic" },
  { field: "manufacturer", label: "Manufacturer" },
  { field: "category", label: "Category" },
  { field: "mnc_label", label: "MNC group" },
  { field: "formulary_status_label", label: "Status" },
  { field: "cost", label: "Value", kind: "lakhs" },
  { field: "qty", label: "Units", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
  { field: "share_pct", label: m.units ? "Share of list's units" : "Share of list", kind: "pct2" },
  { field: "hospitals", label: "Hospitals", kind: "num" },
]);

/** What the drill shows: a measure's items over the selection, or one unit's items on the list. */
type Drill = { title: string; eyebrow: string; groups: string[]; plant: string };

export default function Mnc({ meta, filters, plant, options }: { meta: Meta; filters: Filters; plant: string; options: FilterOptions }) {
  const built = !!meta.mnc_groups?.length;
  const params = { Plant: plant, ...filterParams(filters) };
  const { data, error, stale, retry } = useMnc(params, built);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const exact = useDrawer();
  // The selection in words: the drill lists items for the filters as they are now; the cards and
  // tables, while a new answer loads, keep their own answer's words (and open no drill: the drill
  // would list the new selection's items beside the old figures).
  const liveWords = selectionWords(filters, options, formularyApplies("mnc"));
  const words = useHeld(liveWords, stale);

  if (!built) {
    return (
      <Notice kind="unpublished" title="HCG's MNC and immunotherapy list hasn't been published yet">
        {unpublishedLine()}
      </Notice>
    );
  }
  if (error) return <ErrorState what="the MNC figures" status={error.status} message={error.message} onRetry={retry} />;
  if (!data) return <Skeleton />;

  const m = measureOf(data);
  const picked = !!data.scope.plants?.length;
  // Every group on HCG's list: what a unit row opens.
  const listed = [...new Set(data.measures.flatMap((x) => x.groups))];
  const places = listedPlaces(data);
  const show = (d: Drill | null | undefined) => { if (d) { setDrill(d); setOpen(true); } };
  const openMeasure = (x: MncMeasure) => {
    const groups = drillGroups(x.groups, filters.mnc);
    show(groups && { title: x.label, eyebrow: "MNC products", groups, plant });
  };
  const openUnit = (p: string) => {
    const u = data.by_unit.find((x) => x.plant === p);
    const groups = drillGroups(listed, filters.mnc);
    show(u && groups && { title: u.his_name || u.name, eyebrow: "Items on HCG's MNC list", groups, plant: u.plant });
  };
  const list = data.list;

  return (
    <div className="grid grid-cols-1 gap-5 md:gap-6" aria-busy={stale || undefined} style={staleStyle(stale)}>
      <RowStyles />
      {/* One quiet line: what is counted and which list it is (the tab names the products); the
          selection in words only below 1024px, where the chips are behind the Filters button. */}
      <div>
        <p className="text-body-sm text-sub">
          HCG&apos;s MNC and immunotherapy products, {m.units ? "in units sold" : "at cost"}
          {list?.source_file ? ` · list: ${list.source_file}${list.items ? `, ${list.items.toLocaleString("en-IN")} items` : ""}${dayLabel(list.built_at) ? `, read ${dayLabel(list.built_at)}` : ""}` : ""}
        </p>
        <p className="mt-0.5 text-meta text-sub lg:hidden">{words}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <Card>
            <Head label={m.units ? "HCG's measures, units" : "HCG's measures"}
              about="IP and OP under each; the share is of the selection's sales. A measure opens its items. The measures are sums of the four groups beside them, in HCG's order: they overlap, so they are never added up." />
            <RankBars ariaLabel={`HCG's MNC measures${m.units ? " in units sold" : ""}, with IP and OP and each one's share of the selection's sales`}
              format={m.short} color={FILL.coral} empty="No sales in this selection."
              rows={data.measures.map((x) => {
                const opens = !stale && drillGroups(x.groups, filters.mnc);
                return {
                  key: x.key, label: x.label, value: x.amount, valueLabel: m.short(x.amount), sub: `IP ${m.short(x.ip)} · OP ${m.short(x.op)}`,
                  aside: `${pct(x.share_pct, 1)} of sales`, onClick: opens ? () => openMeasure(x) : undefined,
                };
              })} />
            <div className="mt-2 flex justify-end"><LinkButton onClick={() => exact.show()}>Exact figures</LinkButton></div>
          </Card>
        </div>
        <div className="xl:col-span-7">
          <Card>
            <Head label={m.units ? "The four groups, units" : "The four groups"}
              about="HCG's list in its three groups and every other sales line (hatched), as parts of each row's sales, in the legend's order; the figure after a bar is that row's total. The tables below print each measure." />
            <StackBars ariaLabel={`Sales${m.units ? " in units sold" : ""} by MNC group, for the selection and each region`}
              format={m.short} labelWidth={150} asideWidth={84} maxHeight={320}
              segments={data.groups.map((g) => ({ key: g.key, label: g.label, ...groupCol(places[g.key]) }))}
              rows={[
                { key: "__all", label: picked ? "Units picked" : "All units", group: "Selection", aside: m.short(data.total.amount),
                  values: Object.fromEntries(data.groups.map((g) => [g.key, g.amount])) },
                ...data.by_region.map((r) => ({ key: r.region, label: r.region, group: "Region", aside: m.short(r.total), values: regionGroups(data, r) })),
              ]}
              empty="No sales in this selection." />
          </Card>
        </div>
      </div>

      <Card>
        <Head label="Unit-wise"
          note={`${picked ? "Every unit of the regions picked, whatever the Unit filter; the units picked are marked. " : ""}Biggest overall immunotherapy first. A unit opens its items on HCG's list, a measure's heading its items over the selection.`}
          about="Total sales is every sales line of the unit, on the list or not. The exact figures of every row are in the table's CSV." />
        <MncTable caption="HCG's MNC measures by unit" slice="Unit" context={words} d={data} m={m} mnc={filters.mnc} busy={stale} onMeasure={openMeasure}
          onRow={stale ? undefined : openUnit}
          total={picked ? undefined : data}
          rows={data.by_unit.map((u) => ({ key: u.plant, label: u.his_name || u.name, sub: `${u.plant} · ${u.region}`, measures: u.measures, total: u.total, selected: u.selected }))} />
      </Card>

      <Card>
        <Head label="Region-wise"
          about="HCG's regions, so the regions add up to the total. A unit not in HCG's region table is under Not assigned. The exact figures of every row are in the table's CSV." />
        <MncTable caption="HCG's MNC measures by region" slice="Region" context={words} d={data} m={m} mnc={filters.mnc} busy={stale} onMeasure={openMeasure}
          total={picked ? undefined : data}
          rows={data.by_region.map((r) => ({ key: r.region, label: r.region, sub: `${r.units.length} ${r.units.length === 1 ? "unit" : "units"}`, measures: r.measures, total: r.total }))} />
      </Card>

      <Notes notes={data.notes} />

      <DetailDrawer open={exact.open} onClose={exact.close} eyebrow="Formulary compliance · MNC products"
        title={`HCG's MNC measures${m.units ? ", units" : ""}`} source="computed" asOf={data.data_as_of}
        filters={[{ label: "Selection", value: words }]}
        tabs={[{
          key: "figures", label: "Exact figures", render: () => (
            <DrawerSection title={m.units ? "Units sold" : "At cost, exact rupees"} note={m.source}>
              <DataTable rows={data.measures} rowKey={(x) => x.key} caption="HCG's MNC measures" context={words} page={FORMULARY_PAGE} minWidth={520} cols={[
                { label: "Measure", render: (x) => x.label, align: "left" },
                { label: "IP", render: (x) => m.exact(x.ip), raw: (x) => x.ip, unit: m.unit },
                { label: "OP", render: (x) => m.exact(x.op), raw: (x) => x.op, unit: m.unit },
                { label: "IP + OP", render: (x) => m.exact(x.amount), raw: (x) => x.amount, unit: m.unit },
                { label: "Share of sales", render: (x) => pct(x.share_pct, 2), raw: (x) => x.share_pct, unit: "%" },
              ]} />
            </DrawerSection>
          ),
        }]} />

      <SlideOver open={open} onClose={close} eyebrow={drill?.eyebrow ?? "MNC products"} title={drill?.title ?? ""}
        sub={drill ? `${drill.groups.map((g) => data.groups.find((x) => x.key === g)?.label ?? g).join(" + ")} · ${liveWords}` : undefined}>
        {drill && (
          <KpiTable key={`${drill.groups.join(LIST_SEP)}|${drill.plant}|${m.basis}`} kpiKey="formulary-mnc-items"
            endpoint="/formulary/mnc/items" plant={drill.plant} columns={ITEM_COLS[m.basis]}
            extraParams={{ ...filterParams(filters), Mnc: drill.groups.join(LIST_SEP) }} />
        )}
      </SlideOver>
    </div>
  );
}

type MncRow = { key: string; label: string; sub?: string; measures: Record<string, number>; total: number; selected?: boolean };

/** The five measures and the total per row (a unit, a region), in lakhs with the unit in each
 *  heading; the Total row (the answer's own figures, first) is absent when the rows are not the
 *  selection's (units picked). The exact figures are in the table's CSV. */
function MncTable({ caption, slice, context, d, m, mnc, busy = false, rows, total, onMeasure, onRow }: {
  caption: string; slice: string;
  /** The selection the rows are of, for the CSV's file name. */
  context: string;
  d: MncAnswer; m: Measure;
  /** The page's MNC filter: a measure it leaves no group of has nothing to open. */
  mnc: string[];
  /** A new answer is loading: the headings open nothing until it arrives. */
  busy?: boolean;
  rows: MncRow[]; total?: MncAnswer; onMeasure: (x: MncMeasure) => void; onRow?: (key: string) => void;
}) {
  if (!rows.length) return <p className="text-meta text-sub">Nothing in this selection.</p>;
  const th = `px-2.5 py-1.5 ${TABLE_HEAD} text-right align-bottom`;
  const td = "px-2.5 py-2 text-body-sm tnum text-right whitespace-nowrap";
  const sticky: React.CSSProperties = { position: "sticky", left: 0, zIndex: 1 };
  const cell = (v: number, strong = false) => <td className={td} style={{ color: INK, fontWeight: strong ? 600 : 400 }}>{m.cell(v)}</td>;
  const totalRow: MncRow | null = total
    ? { key: "total", label: "Total", measures: Object.fromEntries(total.measures.map((x) => [x.key, x.amount])), total: total.total.amount }
    : null;
  const csv: CsvColumn<MncRow>[] = [
    { label: slice, value: (r) => r.label, text: true },
    ...d.measures.map((x) => ({ label: x.label, value: (r: MncRow) => m.exact(Number(r.measures[x.key]) || 0), raw: (r: MncRow) => Number(r.measures[x.key]) || 0, unit: m.unit })),
    { label: "Total sales", value: (r) => m.exact(r.total), raw: (r) => r.total, unit: m.unit },
  ];
  return (
    <>
      <DownloadCsv rows={totalRow ? [totalRow, ...rows] : rows} columns={csv} page={FORMULARY_PAGE} caption={`${caption}, ${context}`} />
      <div className="overflow-x-auto -mx-1">
        <table className="min-w-full border-collapse">
          <caption className="sr-only">{caption}. The exact figures are in the table&apos;s CSV.</caption>
          <thead>
            <tr style={{ borderBottom: `1px solid ${RULE}` }}>
              <th scope="col" className={`px-2.5 py-1.5 ${TABLE_HEAD} text-left align-bottom`} style={{ ...sticky, background: CARD }}>{slice}</th>
              {d.measures.map((x) => {
                const can = !busy && !!drillGroups(x.groups, mnc);
                return (
                  <th key={x.key} scope="col" className={th} style={{ minWidth: 112 }}>
                    <button type="button" disabled={!can} onClick={() => onMeasure(x)} aria-label={`${m.head(x.label)}. Opens its items`}
                      className="text-right font-semibold rounded-control hover:underline focus-visible:outline focus-visible:outline-2 disabled:hover:no-underline">
                      {m.head(x.label)}
                    </button>
                  </th>
                );
              })}
              <th scope="col" className={th} style={{ borderLeft: `1px solid ${RULE}` }}>{m.head("Total sales")}</th>
            </tr>
          </thead>
          <tbody>
            {total && totalRow && (
              <tr style={{ background: SEL_BG, borderBottom: `1px solid ${LINE}` }}>
                <th scope="row" className="px-2.5 py-2 text-body-sm text-left font-semibold" style={{ ...sticky, background: SEL_BG, color: INK }}>Total</th>
                {total.measures.map((x) => <React.Fragment key={x.key}>{cell(x.amount, true)}</React.Fragment>)}
                <td className={td} style={{ color: INK, fontWeight: 600, borderLeft: `1px solid ${RULE}` }}>{m.cell(total.total.amount)}</td>
              </tr>
            )}
            {rows.map((r) => {
              const label = (
                <>
                  <span className="block truncate max-w-[220px]" style={{ fontWeight: 600 }}>{r.label}</span>
                  {r.sub && <span className="block whitespace-nowrap text-meta font-normal text-sub">{r.sub}</span>}
                </>
              );
              return (
                <tr key={r.key} className={onRow ? "hcg-row" : undefined} style={{ borderBottom: `1px solid ${LINE}`, background: r.selected ? SEL_BG : undefined }}>
                  <th scope="row" className="px-2.5 py-1.5 text-body-sm text-left" style={{ ...sticky, background: r.selected ? SEL_BG : CARD, color: INK }}>
                    {onRow ? (
                      <button type="button" onClick={() => onRow(r.key)} aria-label={`${r.label}. Opens its items on HCG's MNC list`}
                        className="text-left rounded-control focus-visible:outline focus-visible:outline-2" style={{ color: INK }}>{label}</button>
                    ) : label}
                  </th>
                  {d.measures.map((x) => <React.Fragment key={x.key}>{cell(Number(r.measures[x.key]) || 0)}</React.Fragment>)}
                  <td className={`${td} text-sub`} style={{ borderLeft: `1px solid ${RULE}` }}>{m.cell(r.total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
