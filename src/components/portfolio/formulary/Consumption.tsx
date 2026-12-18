"use client";
// Formulary Compliance — Consumption tab. IP and OP pharmacy sales at cost (units sold on the
// quantity view), split by HCG's formulary status from each month's Item Master: Formulary,
// Non-formulary, Out of formulary (and Not in master, should a drug ever miss it), with
// consumables as a segment of their own and no status split. Shown apart from compliance: there
// is no compliance % on this tab, and the page says so.
//
// Three parts, all from one /formulary/consumption answer for every filter on the strip:
//   1. two charts side by side: the total and each part as bars on one scale, the IP and OP
//      figures under each (a row opens the exact figures), and a 100% bar per material type
//      (Onco, Non-Onco, Consumables) split by status;
//   2. tables by unit, by region and by payer, each part with its IP and OP sub-columns. The unit
//      and region tables list every unit of the regions picked whatever the Unit filter (the
//      units picked are marked, as the other dashboards' rankings do); a unit row adds the unit
//      to the Unit filter or takes it out.
import { ErrorState } from "@/components/hcg/Notice";
import React from "react";
import { Card, Head, Skeleton, RowStyles, TABLE_HEAD, FILL } from "@/components/portfolio/ledger/kit";
import { StackBars } from "@/components/portfolio/ledger/charts";
import { RankBars, type RankRow } from "@/components/portfolio/ledger/bars";
import { staleStyle } from "@/components/portfolio/ledger/onescreen";
import DetailDrawer, { DrawerSection, useDrawer } from "@/components/portfolio/ledger/DetailDrawer";
import { useSelectHospital } from "@/context/RegionContext";
import { useHeld } from "@/hooks/useHeld";
import { formularyApplies } from "@/lib/filterApplicability";
import { selectionWords, type FilterOptions } from "@/lib/dashboardFilters";
import { F_COL, NF_COL, OOF_COL, X_COL } from "./parts";
import { measureOf, type Measure } from "./measure";
import ConsumptionTable from "./ConsumptionTable";
import { CONSUMABLES, headlineCards, segmentBars, type ConsumptionAnswer, type HeadlineCard } from "./consumption";
import { filterParams, useConsumption, type Filters } from "./api";

/** Each part's hue: the Formulary page's colour law (non-formulary hatched, as everywhere on this
 *  page), consumables in lavender (DESIGN.md "Semantic jobs"; the set's colour-blind pairs are pinned
 *  by tests/dashboard/chartPalette, and sage/stone, the weak one, carries the hatch). */
const PART_COL: Record<string, { color: string; hatched?: boolean }> = {
  formulary: { color: F_COL },
  out_of_formulary: { color: OOF_COL },
  non_formulary: { color: NF_COL, hatched: true },
  not_in_master: { color: X_COL },
  [CONSUMABLES]: { color: FILL.lavender },
};
const partCol = (key: string) => PART_COL[key] ?? { color: X_COL };

const NO_COMPLIANCE = "No compliance % on this tab: compliance is on the Overview.";
const UNIT_ROWS = "Every unit of the regions picked, whatever the Unit filter; the units picked are marked and their total is the chart's above. Click a unit to add it to the Unit filter or take it out.";
/** How a table's figures are read, behind its (i). */
const TABLE_ABOUT = "Each part's IP and OP figures, then the totals. Share is each row's total ÷ the sum of the rows. The exact figures of every row are in the table's CSV.";

/** The total and each part as rows of one ranking (the total first, on the selection's wash, a
 *  stone cost bar), its IP and OP figures under each: a second line for a different measure. */
function partRows(cards: HeadlineCard[], m: Measure, open: () => void): RankRow[] {
  return cards
    .map((c) => ({
      key: c.key, label: c.label, value: c.all, valueLabel: m.short(c.all), sub: `IP ${m.short(c.ip)} · OP ${m.short(c.op)}`,
      color: c.total ? FILL.stone : partCol(c.key).color, hatched: c.total ? undefined : partCol(c.key).hatched, selected: c.total, onClick: open,
    }))
    .sort((a, b) => Number(!!b.selected) - Number(!!a.selected));
}

export default function Consumption({ filters, plant, options }: { filters: Filters; plant: string; options: FilterOptions }) {
  const { data, error, stale, retry } = useConsumption({ Plant: plant, ...filterParams(filters) });
  const select = useSelectHospital();
  const drawer = useDrawer();
  // While a new answer loads the last one stays, dimmed, with the words of its own selection;
  // a unit row (which reads the answer's marks) waits for the new one.
  const words = useHeld(selectionWords(filters, options, formularyApplies("consumption")), stale);

  if (error) return <ErrorState what="consumption" status={error.status} message={error.message} onRetry={retry} />;
  if (!data) return <Skeleton />;
  const m = measureOf(data);
  const cards = headlineCards(data);
  // With units picked the unit and region tables still list every unit, so their rows are not
  // the headline's and they carry no Total row.
  const picked = !!data.scope.plants?.length;

  return (
    <div className="grid grid-cols-1 gap-5 md:gap-6" aria-busy={stale || undefined} style={staleStyle(stale)}>
      <RowStyles />
      {/* What the tab is not, said once; the selection in words only where the chips are behind
          the Filters button (below 1024px), as the strip does. */}
      <div>
        <p className="text-body-sm text-sub">{NO_COMPLIANCE}</p>
        <p className="mt-0.5 text-meta text-sub lg:hidden">{words}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <Card>
            <Head label={m.units ? "Consumption by formulary status, units" : "Consumption by formulary status"}
              about="The total, then each part on one scale, with its IP and OP figures under it. A row opens the exact figures." />
            <RankBars ariaLabel={`Consumption${m.units ? " in units sold" : ""}: the total and each formulary status, with IP and OP`}
              rows={partRows(cards, m, () => drawer.show())} format={m.short} color={FILL.stone} empty="No consumption in this selection." />
          </Card>
        </div>
        <div className="xl:col-span-7">
          <Card>
            <Head label={m.units ? "Material type by formulary status, units" : "Material type by formulary status"}
              about="Each bar is the material type's whole consumption split into its parts; the figure after it is that total. Consumables have no formulary status, so their bar is one part." />
            <StackBars ariaLabel={`Consumption${m.units ? " in units sold" : ""} by material type and formulary status`}
              format={m.short} labelWidth={120} asideWidth={84} maxHeight={260}
              segments={data.columns.map((c) => ({ key: c.key, label: c.label, ...partCol(c.key) }))}
              rows={segmentBars(data).map((s) => ({ key: s.key, label: s.label, values: s.values, aside: m.short(s.total) }))}
              empty="No consumption in this selection." />
          </Card>
        </div>
      </div>

      <Card>
        <Head label="By unit" note={picked ? UNIT_ROWS : "Every unit of the regions picked, biggest first. Click a unit to pick it in the Unit filter."} about={TABLE_ABOUT} />
        <ConsumptionTable caption="Consumption by unit, each part split into IP and OP" slice="Unit" columns={data.columns} m={m} context={words}
          total={picked ? undefined : data.headline} rowAction="Adds the unit to the Unit filter, or takes it out"
          onRow={stale ? undefined : (p) => { const u = data.by_unit.find((x) => x.plant === p); if (u) select({ plant: u.plant, name: u.his_name || u.name, selected: u.selected }); }}
          rows={data.by_unit.map((u) => ({ key: u.plant, label: u.his_name || u.name, sub: `${u.plant} · ${u.region}`, split: u, share: u.share_pct, selected: u.selected }))} />
      </Card>

      <Card>
        <Head label="By region"
          about={`${picked ? "Every region of the units listed above, whatever the Unit filter." : "HCG's regions, so the regions add up to the total."} A unit not in HCG's region table is under Not assigned. ${TABLE_ABOUT}`} />
        <ConsumptionTable caption="Consumption by region, each part split into IP and OP" slice="Region" columns={data.columns} m={m} context={words}
          total={picked ? undefined : data.headline}
          rows={data.by_region.map((r) => ({ key: r.region, label: r.region, sub: `${r.units.length} ${r.units.length === 1 ? "unit" : "units"}`, split: r, share: r.share_pct }))} />
      </Card>

      <Card>
        <Head label="By payer" about={`Payers bucketed with HCG's Payer Master: cash, insurance (TPA) and GOV schemes. ${TABLE_ABOUT}`} />
        <ConsumptionTable caption="Consumption by payer, each part split into IP and OP" slice="Payer" columns={data.columns} m={m} context={words}
          total={data.headline}
          rows={data.by_payer.map((p) => ({ key: p.payer, label: p.label, split: p, share: p.share_pct }))} />
      </Card>

      <Notes notes={data.notes} />

      <ExactDrawer d={data} cards={cards} m={m} words={words} open={drawer.open} onClose={drawer.close} />
    </div>
  );
}

/** The answer's notes: what the figures are and which filters shape them. */
export function Notes({ notes }: { notes?: string[] }) {
  if (!notes?.length) return null;
  return (
    <ul className="max-w-4xl list-disc pl-5 text-meta text-sub">
      {notes.map((n) => <li key={n}>{n}</li>)}
    </ul>
  );
}

/** The ranking's exact figures (rupees with paise, or every unit), each part's IP, OP and total. */
function ExactDrawer({ d, cards, m, words, open, onClose }: {
  d: ConsumptionAnswer; cards: HeadlineCard[]; m: Measure; words: string; open: boolean; onClose: () => void;
}) {
  const th = `px-3 py-2 ${TABLE_HEAD} whitespace-nowrap text-right`;
  const td = "px-3 py-2 text-body-sm tnum text-right whitespace-nowrap text-ink";
  return (
    <DetailDrawer open={open} onClose={onClose} eyebrow="Formulary compliance · Consumption"
      title={`Consumption by formulary status${m.units ? ", units" : ""}`} source="computed" asOf={d.data_as_of}
      filters={[{ label: "Selection", value: words }]}
      tabs={[
        {
          key: "figures", label: "Exact figures", render: () => (
            <DrawerSection title={m.units ? "Units sold" : "At cost, exact rupees"} note={m.source}>
              <table className="min-w-full border-collapse">
                <caption className="sr-only">Each part&apos;s IP, OP and total</caption>
                <thead><tr>
                  <th scope="col"><span className="sr-only">Part</span></th>
                  {["IP", "OP", "IP + OP"].map((h) => <th key={h} scope="col" className={th}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {[...cards].sort((a, b) => Number(!!b.total) - Number(!!a.total)).map((c) => (
                    <tr key={c.key} style={{ fontWeight: c.total ? 600 : 400 }}>
                      <th scope="row" className="px-3 py-2 text-body-sm text-left text-ink">{c.label}</th>
                      <td className={td}>{m.exact(c.ip)}</td>
                      <td className={td}>{m.exact(c.op)}</td>
                      <td className={`${td} font-semibold`}>{m.exact(c.all)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DrawerSection>
          ),
        },
        { key: "method", label: "Method", render: () => <DrawerSection title="How these figures are built"><Notes notes={d.notes} /></DrawerSection> },
      ]} />
  );
}
