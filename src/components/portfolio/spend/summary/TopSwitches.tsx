"use client";
// Spend Summary — the brand switches worth the most, across sections: each section's top ten
// (HCG's "Top 10 materials list contribution in margin missed") in one list, most rupees lost
// first. The lists are ranked together, never added: a cash & TPA loss is margin, a scheme
// loss is spend, each for different patients.
//   SwitchesTile   — the panel: as many switches as fit, bars from zero on one scale in lakhs,
//                    each in its section's colour (hatched where the suggestion is the app's own
//                    estimate: an out-of-formulary brand HCG's sheets and list do not cover).
//   SwitchesDrawer — every switch with exact rupees, ranked together and section by section.
import React from "react";
import { INK, SUB, LINE, RULE } from "@/components/portfolio/ledger/kit";
import { Swatch, type LegendItem } from "@/components/portfolio/ledger/legend";
import { ChartPanel } from "@/components/portfolio/ledger/panel";
import { RankBars } from "@/components/portfolio/ledger/bars";
import type { Place } from "@/components/portfolio/ledger/onescreen";
import DetailDrawer, { DrawerSection, type DrawerTab } from "@/components/portfolio/ledger/DetailDrawer";
import { lakhs, pct, rupeesExact } from "@/components/portfolio/ledger/format";
import type { SourceOf } from "@/components/portfolio/ledger/status";
import { num } from "@/lib/kpiFormat";
import type { CashOverview, Filters, Meta, OofOverview, Overview, ScopeEcho } from "../api";
import { BRAND_COL, salesAndPurchasesSource } from "../shared";
import { KIND, filterChips, whereOf, type LossKind } from "./model";
import { GoLinks, MethodText, type Go } from "./pieces";
import { SPEND_PAGE } from "../DataTable";
import { DownloadCsv, type CsvColumn } from "@/components/portfolio/table/DownloadCsv";

/** How many switches the panel's accessible name reads out; the drawer lists every one. */
const SAID = 5;

export type BrandSwitch = {
  key: string;
  kind: LossKind;
  used: string;
  suggested: string;
  qty: number;
  actual: number | null;
  proposed: number | null;
  loss: number;
  pct: number | null;
  /** The brand's part of its own section's loss. */
  share: number | null;
  /** The suggested brand is the app's own match, not HCG's (out of formulary's Estimated). */
  estimated: boolean;
};

const brand = (desc: string | null | undefined, code: string) => desc || code;

export function schemeSwitches(d: Overview): BrandSwitch[] {
  return (d.top_items || []).map((r) => ({
    key: `scheme-${r.material}-${r.suggested_material}`, kind: "scheme",
    used: brand(r.material_desc, r.material), suggested: brand(r.suggested_desc, r.suggested_material), qty: r.qty,
    actual: r.used_value ?? null, proposed: r.suggested_value ?? null, loss: r.saving_missed, pct: r.saving_pct, share: r.share_of_total_pct ?? null,
    estimated: false,
  }));
}

export function cashSwitches(d: CashOverview): BrandSwitch[] {
  return (d.top_items || []).map((r) => ({
    key: `cash-${r.material}-${r.suggested_material}`, kind: "cash",
    used: brand(r.material_desc, r.material), suggested: brand(r.suggested_desc, r.suggested_material), qty: r.qty,
    actual: r.actual_margin ?? null, proposed: r.potential_margin ?? null, loss: r.margin_loss, pct: r.loss_pct, share: r.share_of_total_pct ?? null,
    estimated: false,
  }));
}

/** The brands bought out of formulary with the most margin missed: HCG's suggestions, or the
 *  app's own (Estimated) where HCG's sheets and list do not cover a brand. */
export function oofSwitches(d: OofOverview): BrandSwitch[] {
  return (d.top_items || []).map((r) => ({
    key: `oof-${r.material}-${r.suggested_by}-${r.suggested_material}`, kind: "oof",
    used: brand(r.material_desc, r.material), suggested: brand(r.suggested_desc, r.suggested_material ?? ""), qty: r.qty,
    actual: r.actual_margin, proposed: r.potential_margin, loss: r.margin_loss, pct: r.loss_pct, share: r.share_of_total_pct,
    estimated: r.estimated,
  }));
}

/** Every section's list in one, most rupees lost first. */
export const rankSwitches = (lists: BrandSwitch[][]) => lists.flat().sort((a, b) => b.loss - a.loss);

/** A list of switches is an estimate as soon as one of them is; with out-of-formulary rows its
 *  badge says those come from purchases, not sales lines. */
const sourceOf = (rows: BrandSwitch[]): SourceOf =>
  rows.some((r) => r.kind === "oof") ? salesAndPurchasesSource("Scheme and cash & TPA", rows.some((r) => r.estimated)) : "computed";

const ORDER: LossKind[] = ["scheme", "cash", "oof"];

/** "Cash & TPA", or "Out of formulary · estimated" for the app's own suggestion. */
const sectionOf = (r: BrandSwitch) => `${KIND[r.kind].short}${r.estimated ? " · estimated" : ""}`;

function Tag({ r }: { r: BrandSwitch }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-meta" style={{ color: SUB }}>
      <Swatch color={KIND[r.kind].accent} hatched={r.estimated} />{sectionOf(r)}
    </span>
  );
}

export function SwitchesTile({ rows, place, missing, onOpen, onInfo }: {
  /** Already ranked: most rupees lost first, never added across sections (the (i) says so). */
  rows: BrandSwitch[];
  place: Place;
  /** Why a section's list is not in the ranking yet (still loading, or failed), if one is not: in
   *  the accessible name in full, on the face as a short context (a panel context is ≤ 28 chars). */
  missing?: string | null;
  onOpen: () => void;
  onInfo: () => void;
}) {
  const title = "Top brand switches";
  // Colour says which section a switch belongs to, which no bar prints: the panel's legend does.
  const legend: LegendItem[] = ORDER.filter((k) => rows.some((r) => r.kind === k))
    .map((k) => ({ key: k, label: KIND[k].short, color: KIND[k].accent }));
  const label = [
    `${title}, ranked by rupees lost, never added`,
    ...rows.slice(0, SAID).map((r, i) => `${i + 1}. ${r.used} to ${r.suggested}, ${KIND[r.kind].short}, ${lakhs(r.loss)}${r.share == null ? "" : `, ${pct(r.share, 1)} of its section's loss`}`),
    ...(missing ? [missing] : []),
  ].join(". ");
  return (
    <ChartPanel id="switches" title={title} context={missing ? "out of formulary left out" : undefined} accent={BRAND_COL} place={place}
      source={sourceOf(rows)} legend={legend} label={label} onOpen={onOpen} onInfo={onInfo}>
      <RankBars ariaLabel="Brand switches, most rupees lost first" format={lakhs} color={BRAND_COL}
        empty="No brand switch has a loss in this selection."
        rows={rows.map((r) => ({
          key: r.key,
          label: `${r.used} → ${r.suggested}`,
          sub: sectionOf(r),
          value: r.loss,
          valueLabel: lakhs(r.loss),
          // The % is the switch's share of its own section's loss: the bar's colour, the legend and
          // the row's sub-line name the section, the (i) says what the % is of (Say It Once).
          aside: r.share == null ? undefined : pct(r.share, 1),
          color: KIND[r.kind].accent,
          hatched: r.estimated,
        }))} />
    </ChartPanel>
  );
}

/** A brand switch table. `kind` set: one section's list, in its own words and columns;
 *  unset: every section ranked together, with only the figures that mean the same in each.
 *  `caption` names it for screen readers and its CSV. */
function SwitchTable({ rows, kind, caption }: { rows: BrandSwitch[]; kind?: LossKind; caption: string }) {
  if (!rows.length) return <p className="text-[12px]" style={{ color: SUB }}>Nothing in this selection.</p>;
  const w = kind ? KIND[kind] : null;
  const head = ["#", "Brand used → suggested", ...(w ? ["Qty", w.actual, w.proposed] : ["Section"]), "Loss", "% missed", "Share of its section"];
  const td = "px-2 py-[7px] text-right whitespace-nowrap align-top";
  const ranked = rows.map((r, i) => ({ n: i + 1, r }));
  const csv: CsvColumn<{ n: number; r: BrandSwitch }>[] = [
    { label: "#", value: ({ n }) => n },
    { label: "Brand used", value: ({ r }) => r.used, text: true },
    { label: "Suggested brand", value: ({ r }) => r.suggested, text: true },
    ...(w ? [
      { label: "Qty", value: ({ r }: { r: BrandSwitch }) => num(r.qty, 3), raw: ({ r }: { r: BrandSwitch }) => r.qty },
      { label: w.actual, value: ({ r }: { r: BrandSwitch }) => rupeesExact(r.actual), raw: ({ r }: { r: BrandSwitch }) => r.actual, unit: "₹" as const },
      { label: w.proposed, value: ({ r }: { r: BrandSwitch }) => rupeesExact(r.proposed), raw: ({ r }: { r: BrandSwitch }) => r.proposed, unit: "₹" as const },
    ] : [{ label: "Section", value: ({ r }: { r: BrandSwitch }) => sectionOf(r), text: true }]),
    { label: "Loss", value: ({ r }) => rupeesExact(r.loss), raw: ({ r }) => r.loss, unit: "₹" },
    { label: "% missed", value: ({ r }) => pct(r.pct, 2), raw: ({ r }) => r.pct, unit: "%" },
    { label: "Share of its section", value: ({ r }) => pct(r.share, 1), raw: ({ r }) => r.share, unit: "%" },
  ];
  return (
    <div className="overflow-x-auto -mx-1">
      <DownloadCsv rows={ranked} columns={csv} page={SPEND_PAGE} caption={caption} />
      <table className="w-full text-[12px] tabular-nums" style={{ borderCollapse: "separate", borderSpacing: 0, minWidth: 640 }}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={`px-2 py-2 text-meta font-semibold whitespace-nowrap ${i < 2 || (!w && i === 2) ? "text-left" : "text-right"}`}
                style={{ color: SUB, borderBottom: `1px solid ${RULE}` }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key} style={{ color: INK }}>
              <td className="px-2 py-[7px] align-top text-meta" style={{ color: SUB, borderBottom: `1px solid ${LINE}` }}>{i + 1}</td>
              <td className="px-2 py-[7px] align-top" style={{ borderBottom: `1px solid ${LINE}`, maxWidth: 320 }}>
                <span className="block font-semibold truncate" title={r.used}>{r.used}</span>
                <span className="block truncate text-meta" style={{ color: SUB }} title={r.suggested}>→ {r.suggested}</span>
              </td>
              {w ? (
                <>
                  <td className={td} style={{ borderBottom: `1px solid ${LINE}` }}>{num(r.qty, 3)}</td>
                  <td className={td} style={{ borderBottom: `1px solid ${LINE}` }}>{rupeesExact(r.actual)}</td>
                  <td className={td} style={{ borderBottom: `1px solid ${LINE}` }}>{rupeesExact(r.proposed)}</td>
                </>
              ) : (
                <td className="px-2 py-[7px] align-top" style={{ borderBottom: `1px solid ${LINE}` }}><Tag r={r} /></td>
              )}
              <td className={`${td} font-semibold`} style={{ borderBottom: `1px solid ${LINE}` }}>{rupeesExact(r.loss)}</td>
              <td className={td} style={{ borderBottom: `1px solid ${LINE}` }}>{pct(r.pct, 2)}</td>
              <td className={td} style={{ borderBottom: `1px solid ${LINE}` }}>{pct(r.share, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SwitchesDrawer({ lists, ranked, meta, filters, scope, asOf, open, initialTab, onClose, onGo }: {
  /** Each section's own top ten, as the API ranks it; a section still loading is absent. */
  lists: Partial<Record<LossKind, BrandSwitch[]>>;
  ranked: BrandSwitch[];
  meta: Meta; filters: Filters; scope: ScopeEcho; asOf: string | null;
  open: boolean; initialTab?: string; onClose: () => void; onGo: Go;
}) {
  const sectionTabs: DrawerTab[] = ORDER.flatMap((k) => {
    const rows = lists[k];
    if (!rows) return [];
    const w = KIND[k];
    return [{
      key: k, label: w.short, render: () => (
        <DrawerSection title={`${w.short}: top ${rows.length} brands`}
          note={`${w.actual} and ${w.proposed.toLowerCase()} for the units used; % missed is ${w.pctOf}; share is the brand's part of ${k === "oof" ? "what switching would gain in the section (its net loss can be near zero)" : "the section's whole loss"}.`}>
          <SwitchTable rows={rows} kind={k} caption={`${w.short}: top brand switches, ${whereOf(scope)}`} />
          <div className="mt-4"><GoLinks onGo={onGo} links={[{ label: `Every ${w.short} brand`, section: w.section, view: "items" }]} /></div>
        </DrawerSection>
      ),
    }];
  });
  return (
    <DetailDrawer open={open} onClose={onClose} initialTab={initialTab} size="wide"
      eyebrow="Spend summary · across sections" title={`Top brand switches · ${whereOf(scope)}`}
      kpi={ranked[0] ? { value: rupeesExact(ranked[0].loss), comparator: `the largest: ${ranked[0].used} → ${ranked[0].suggested} (${KIND[ranked[0].kind].short})` } : undefined}
      source={sourceOf(ranked)} asOf={asOf} filters={filterChips(meta, filters, scope, "Each section's own")}
      tabs={[
        {
          key: "ranked", label: "All sections", render: () => (
            <DrawerSection title="Ranked together" note="Each section's top ten in one list, most rupees lost first. The losses are each section's own measure, so the list ranks them and never adds them.">
              <SwitchTable rows={ranked} caption={`Top brand switches, every section ranked together, ${whereOf(scope)}`} />
            </DrawerSection>
          ),
        },
        ...sectionTabs,
        {
          key: "method", label: "Method", render: () => (
            <MethodText lines={[
              "Each section's top ten brands by loss, as its overview ranks them (HCG's 'Top 10 materials list contribution in margin missed'), put in one list by rupees lost.",
              "Scheme: the loss is the spend above the suggested brand's for scheme (GOV) patients. Cash & TPA: the margin the suggested brand would have added for cash and TPA patients. Out of formulary: the margin the brand HCG suggests would have added on the units bought (HCG's purchase method); marked estimated where the suggestion is the app's own match.",
              "The lists measure different things for different patients, so they are ranked together and never added.",
              "The % beside each switch is its share of its own section's loss (the bar's colour names the section).",
            ]} />
          ),
        },
      ]} />
  );
}
