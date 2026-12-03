"use client";
// Formulary Compliance — MNC products tab. HCG's list of MNC and immunotherapy products (received
// 31-10-2026) applied to the IP and OP sales lines of every month, at cost (units sold on the
// quantity view), for HCG's four asks: MNC Immunotherapy, Indian Immunotherapy, Overall
// Immunotherapy, and "Overall MNC Products" served both ways, Overall MNC (incl. MNC
// immunotherapy) and MNC (excl. immunotherapy), because HCG has not said which it means; those
// two cards say so. Every filter on the strip applies, the MNC filter included.
//
// From one /formulary/mnc answer: the five measure cards, a 100% bar of the four disjoint groups
// for the selection and for each region, then unit-wise and region-wise tables of the five
// measures. A card or a measure's column heading opens the items behind that measure; a unit
// row opens that unit's items on the list (/formulary/mnc/items, Mnc = the measure's groups, so
// the rows add up to the measure). Before the list is built (meta.mnc_groups empty) the tab
// says how to build it.
import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import type { Col } from "@/lib/kpiRegistry";
import { Card, Head, Skeleton, RowStyles, INK, SUB, LINE, RULE, SEL_BG, CARD, TEAL, OCHRE_LIGHT, UMBER, STONE_LIGHT } from "@/components/portfolio/ledger/kit";
import { StackBars } from "@/components/portfolio/ledger/charts";
import { dayLabel } from "@/components/portfolio/ledger/format";
import { staleStyle } from "@/components/portfolio/ledger/onescreen";
import { useHeld } from "@/hooks/useHeld";
import { formularyApplies } from "@/lib/filterApplicability";
import { LIST_SEP, selectionWords, type FilterOptions } from "@/lib/dashboardFilters";
import { Notice, SlideOver } from "./parts";
import { measureOf, perBasis, type Measure } from "./measure";
import SplitFigure from "./SplitFigure";
import { Notes } from "./Consumption";
import { drillGroups, listedPlaces, readingNote, regionGroups, type MncAnswer, type MncMeasure } from "./consumption";
import { filterParams, useMnc, type Filters, type Meta } from "./api";

const KpiTable = dynamic(() => import("../KpiTable"), { ssr: false, loading: () => <div className="p-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-gray-50 animate-pulse mb-2" />)}</div> });

/** Each group's hue by its place among the groups on HCG's list (listedPlaces): the kit's series
 *  hues in this order, and the pale stone, hatched, for what is not on the list. The order drawn
 *  (MNC immunotherapy, Indian immunotherapy, MNC non-immunotherapy, Not on MNC list) is validated
 *  in ledger/kit.tsx. */
const LISTED_HUES = [TEAL, OCHRE_LIGHT, UMBER];
const groupCol = (place: number | null) =>
  (place != null && place < LISTED_HUES.length ? { color: LISTED_HUES[place] } : { color: STONE_LIGHT, hatched: true });

const ITEM_COLS = perBasis((m): Col[] => [
  { field: "material", label: "Material" },
  { field: "material_desc", label: "Item" },
  { field: "generic_name", label: "Generic" },
  { field: "manufacturer", label: "Manufacturer" },
  { field: "category", label: "Category" },
  { field: "mnc_label", label: "MNC group" },
  { field: "formulary_status_label", label: "Status" },
  { field: "cost", label: "Value", kind: "inr" },
  { field: "qty", label: "Units", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
  { field: "share_pct", label: m.units ? "Share of list's units" : "Share of list", kind: "pct2" },
  { field: "hospitals", label: "Hospitals", kind: "num" },
]);

const BUILD_COMMAND = "python -m app.etl.formulary.mnc";

/** What the drill shows: a measure's items over the selection, or one unit's items on the list. */
type Drill = { title: string; eyebrow: string; groups: string[]; plant: string };

export default function Mnc({ meta, filters, plant, options }: { meta: Meta; filters: Filters; plant: string; options: FilterOptions }) {
  const built = !!meta.mnc_groups?.length;
  const params = { Plant: plant, ...filterParams(filters) };
  const { data, error, stale } = useMnc(params, built);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // The selection in words: the drill lists items for the filters as they are now; the cards and
  // tables, while a new answer loads, keep their own answer's words (and open no drill: the drill
  // would list the new selection's items beside the old figures).
  const liveWords = selectionWords(filters, options, formularyApplies("mnc"));
  const words = useHeld(liveWords, stale);

  if (!built) {
    return (
      <Notice title="The MNC list hasn't been built yet">
        Put HCG&apos;s &lsquo;LIST OF MNC AND IMMUNOTHERAPHY PRODUCTS.xlsx&rsquo; under the formulary raw folder and run{" "}
        <code>{BUILD_COMMAND}</code> on the server; this tab then shows HCG&apos;s MNC and immunotherapy figures.
      </Notice>
    );
  }
  if (error) return <Notice title="Couldn't load the MNC figures">{error}</Notice>;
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
      <div>
        <p className="text-[12.5px] font-semibold" style={{ color: INK }}>HCG&apos;s MNC and immunotherapy products, {m.units ? "in units sold" : "at cost"}</p>
        <p className="text-[12px] mt-0.5" style={{ color: SUB }}>
          {words}
          {list?.source_file ? ` · list: ${list.source_file}${list.items ? `, ${list.items.toLocaleString("en-IN")} items` : ""}${dayLabel(list.built_at) ? `, read ${dayLabel(list.built_at)}` : ""}` : ""}
        </p>
      </div>

      <section aria-label="HCG's MNC measures" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {data.measures.map((x) => (
          <SplitFigure key={x.key} label={x.label} all={x.amount} ip={x.ip} op={x.op} m={m} note={readingNote(x)}
            share={{ pct: x.share_pct, of: "the selection's sales" }}
            onOpen={!stale && drillGroups(x.groups, filters.mnc) ? () => openMeasure(x) : undefined} opens="its items" />
        ))}
      </section>

      <Card delay={60}>
        <Head label={m.units ? "The four groups, units" : "The four groups"}
          note="HCG's list in its three groups, and every other sales line (not on the list), as parts of each row's sales; the figure after it is that total. The measures above are sums of these groups." />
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

      <Card delay={100}>
        <Head label="Unit-wise"
          note={`${picked ? "Every unit of the regions picked, whatever the Unit filter; the units picked are marked. " : ""}Biggest overall immunotherapy first. Click a unit for its items on HCG's list, or a measure's heading for its items over the selection. Total is every sales line of the unit, on the list or not.`} />
        <MncTable caption="HCG's MNC measures by unit" slice="Unit" d={data} m={m} mnc={filters.mnc} busy={stale} onMeasure={openMeasure}
          onRow={stale ? undefined : openUnit}
          total={picked ? undefined : data}
          rows={data.by_unit.map((u) => ({ key: u.plant, label: u.his_name || u.name, sub: `${u.plant} · ${u.region}`, measures: u.measures, total: u.total, selected: u.selected }))} />
      </Card>

      <Card delay={140}>
        <Head label="Region-wise" note="HCG's regions; a unit not in HCG's region table is under Not assigned, so the regions add up to the total." />
        <MncTable caption="HCG's MNC measures by region" slice="Region" d={data} m={m} mnc={filters.mnc} busy={stale} onMeasure={openMeasure}
          total={picked ? undefined : data}
          rows={data.by_region.map((r) => ({ key: r.region, label: r.region, sub: `${r.units.length} ${r.units.length === 1 ? "unit" : "units"}`, measures: r.measures, total: r.total }))} />
      </Card>

      <Notes notes={data.notes} />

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

/** The five measures and the total per row (a unit, a region); the Total row is the answer's own
 *  figures, absent when the rows are not the selection's (units picked). */
function MncTable({ caption, slice, d, m, mnc, busy = false, rows, total, onMeasure, onRow }: {
  caption: string; slice: string; d: MncAnswer; m: Measure;
  /** The page's MNC filter: a measure it leaves no group of has nothing to open. */
  mnc: string[];
  /** A new answer is loading: the headings open nothing until it arrives. */
  busy?: boolean;
  rows: MncRow[]; total?: MncAnswer; onMeasure: (x: MncMeasure) => void; onRow?: (key: string) => void;
}) {
  if (!rows.length) return <p className="text-[12px]" style={{ color: SUB }}>Nothing in this selection.</p>;
  const th = "px-2.5 py-1.5 text-[10.5px] font-semibold uppercase text-right align-bottom";
  const td = "px-2.5 py-2 text-[12px] tabular-nums text-right whitespace-nowrap";
  const sticky: React.CSSProperties = { position: "sticky", left: 0, zIndex: 1 };
  const cell = (v: number, strong = false) => <td className={td} title={m.exact(v)} style={{ color: INK, fontWeight: strong ? 700 : 400 }}>{m.short(v)}</td>;
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="min-w-full border-collapse">
        <caption className="sr-only">{caption}. Each cell&apos;s exact figure is in its title.</caption>
        <thead>
          <tr style={{ color: SUB, borderBottom: `1px solid ${RULE}` }}>
            <th scope="col" className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase text-left align-bottom" style={{ ...sticky, background: CARD, letterSpacing: ".08em" }}>{slice}</th>
            {d.measures.map((x) => {
              const can = !busy && !!drillGroups(x.groups, mnc);
              const note = readingNote(x);
              return (
                <th key={x.key} scope="col" className={th} style={{ letterSpacing: ".06em", minWidth: 112 }}>
                  <button type="button" disabled={!can} onClick={() => onMeasure(x)} title={note ?? undefined}
                    aria-label={`${x.label}${note ? ` (${note})` : ""}. Opens its items`}
                    className="text-right uppercase font-semibold rounded-[6px] hover:underline focus-visible:outline focus-visible:outline-2">
                    {x.label}{note ? " *" : ""}
                  </button>
                </th>
              );
            })}
            <th scope="col" className={th} style={{ letterSpacing: ".06em", borderLeft: `1px solid ${RULE}` }}>Total sales</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const label = (
              <>
                <span className="block truncate max-w-[220px]" style={{ fontWeight: r.selected ? 700 : 600 }}>{r.label}</span>
                {r.sub && <span className="block text-[11px] font-normal" style={{ color: SUB }}>{r.sub}</span>}
              </>
            );
            return (
              <tr key={r.key} className={onRow ? "hcg-row" : undefined} style={{ borderBottom: `1px solid ${LINE}`, background: r.selected ? SEL_BG : undefined }}>
                <th scope="row" className="px-2.5 py-1.5 text-[12px] text-left" style={{ ...sticky, background: r.selected ? SEL_BG : CARD, color: INK }}>
                  {onRow ? (
                    <button type="button" onClick={() => onRow(r.key)} aria-label={`${r.label}. Opens its items on HCG's MNC list`}
                      className="text-left rounded-[6px] focus-visible:outline focus-visible:outline-2" style={{ color: INK }}>{label}</button>
                  ) : label}
                </th>
                {d.measures.map((x) => <React.Fragment key={x.key}>{cell(Number(r.measures[x.key]) || 0)}</React.Fragment>)}
                <td className={td} title={m.exact(r.total)} style={{ color: SUB, borderLeft: `1px solid ${RULE}` }}>{m.short(r.total)}</td>
              </tr>
            );
          })}
          {total && (
            <tr style={{ background: SEL_BG }}>
              <th scope="row" className="px-2.5 py-2 text-[12px] text-left font-bold" style={{ ...sticky, background: SEL_BG, color: INK }}>Total</th>
              {total.measures.map((x) => <React.Fragment key={x.key}>{cell(x.amount, true)}</React.Fragment>)}
              <td className={td} title={m.exact(total.total.amount)} style={{ color: INK, fontWeight: 700, borderLeft: `1px solid ${RULE}` }}>{m.short(total.total.amount)}</td>
            </tr>
          )}
        </tbody>
      </table>
      {d.measures.some((x) => readingNote(x)) && (
        <p className="text-[11px] mt-2" style={{ color: SUB }}>* Two readings of HCG&apos;s &ldquo;Overall MNC Products&rdquo;: HCG to confirm which.</p>
      )}
    </div>
  );
}
