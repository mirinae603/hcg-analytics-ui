"use client";
// Formulary Compliance — one consumption table (by unit, by region, by payer on the Consumption
// tab): a row per slice, and for each part the answer shows (formulary, non-formulary, out of
// formulary, consumables) an IP and an OP sub-column, then Total IP, Total OP and the total. The
// Total row is the answer's headline, never re-added here; a table whose rows are not the
// headline's (every unit of the regions picked while the Unit filter picks some) has none. Figures print in lakhs (units on the
// quantity view), each cell's exact figure in its title. The first column stays put while the
// table scrolls sideways inside its card on a narrow screen. Rows with `onRow` are buttons.
import React from "react";
import { INK, SUB, LINE, RULE, SEL_BG, CARD } from "@/components/portfolio/ledger/kit";
import { pct } from "@/components/portfolio/ledger/format";
import type { Measure } from "./measure";
import { columnGroups, tableColumns, type ConsumptionColumn, type ConsumptionSplit } from "./consumption";

export type ConsumptionTableRow = {
  key: string;
  label: string;
  /** A second line under the label (a unit's region, a region's unit count). */
  sub?: string;
  split: ConsumptionSplit;
  share?: number | null;
  selected?: boolean;
};

export default function ConsumptionTable({ caption, slice, columns, rows, total, m, onRow, rowAction }: {
  caption: string;
  /** The first column's heading: "Unit", "Region", "Payer". */
  slice: string;
  columns: ConsumptionColumn[];
  rows: ConsumptionTableRow[];
  /** The headline: the Total row; absent when the rows do not add up to it. */
  total?: ConsumptionSplit;
  m: Measure;
  onRow?: (key: string) => void;
  /** What a row click does, for its accessible name ("Adds the unit to the Unit filter"). */
  rowAction?: string;
}) {
  if (!rows.length) return <p className="text-[12px]" style={{ color: SUB }}>Nothing in this selection.</p>;
  const cols = tableColumns(columns);
  const groups = columnGroups(cols);
  const th = "px-2.5 py-1.5 text-[10.5px] font-semibold uppercase whitespace-nowrap text-right";
  const td = "px-2.5 py-2 text-[12px] tabular-nums text-right whitespace-nowrap";
  const rule = (first?: boolean) => (first ? { borderLeft: `1px solid ${RULE}` } : undefined);
  const sticky: React.CSSProperties = { position: "sticky", left: 0, zIndex: 1 };

  const cells = (split: ConsumptionSplit, strong: boolean) => cols.map((c) => {
    const v = c.get(split);
    return (
      <td key={c.key} className={td} title={m.exact(v)} style={{ color: INK, fontWeight: strong || c.strong ? 700 : 400, ...rule(c.first) }}>{m.short(v)}</td>
    );
  });

  return (
    <div className="overflow-x-auto -mx-1">
      <table className="min-w-full border-collapse">
        <caption className="sr-only">{caption}. Each cell&apos;s exact figure is in its title.</caption>
        <thead>
          <tr style={{ color: SUB }}>
            <th scope="col" rowSpan={2} className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase text-left align-bottom" style={{ ...sticky, background: CARD, letterSpacing: ".08em", borderBottom: `1px solid ${RULE}` }}>{slice}</th>
            {groups.map((g) => (
              <th key={g.group} scope="colgroup" colSpan={g.span} className={`${th} text-center`} style={{ letterSpacing: ".08em", borderLeft: `1px solid ${RULE}` }}>{g.group}</th>
            ))}
            <th scope="col" rowSpan={2} className={`${th} align-bottom`} title="Each row's total ÷ the sum of the rows" style={{ letterSpacing: ".08em", borderLeft: `1px solid ${RULE}`, borderBottom: `1px solid ${RULE}` }}>Share</th>
          </tr>
          <tr style={{ color: SUB, borderBottom: `1px solid ${RULE}` }}>
            {cols.map((c) => <th key={c.key} scope="col" className={th} style={{ letterSpacing: ".08em", ...rule(c.first) }}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const bg = r.selected ? SEL_BG : CARD;
            const label = (
              <>
                <span className="block truncate max-w-[220px]" style={{ fontWeight: r.selected ? 700 : 600 }}>{r.label}</span>
                {r.sub && <span className="block text-[11px] font-normal" style={{ color: SUB }}>{r.sub}</span>}
              </>
            );
            return (
              <tr key={r.key} className={onRow ? "hcg-row" : undefined} style={{ borderBottom: `1px solid ${LINE}`, background: r.selected ? SEL_BG : undefined }}>
                <th scope="row" className="px-2.5 py-1.5 text-[12px] text-left" style={{ ...sticky, background: bg, color: INK }}>
                  {onRow ? (
                    <button type="button" onClick={() => onRow(r.key)} aria-pressed={!!r.selected}
                      aria-label={`${r.label}${rowAction ? `. ${rowAction}` : ""}`}
                      className="text-left rounded-[6px] focus-visible:outline focus-visible:outline-2" style={{ color: INK }}>
                      {label}
                    </button>
                  ) : label}
                </th>
                {cells(r.split, false)}
                <td className={td} style={{ color: SUB, borderLeft: `1px solid ${RULE}` }}>{pct(r.share, 1)}</td>
              </tr>
            );
          })}
          {total && (
            <tr style={{ background: SEL_BG }}>
              <th scope="row" className="px-2.5 py-2 text-[12px] text-left font-bold" style={{ ...sticky, background: SEL_BG, color: INK }}>Total</th>
              {cells(total, true)}
              <td className={td} style={{ color: SUB, borderLeft: `1px solid ${RULE}` }}>100%</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
