"use client";
// Formulary Compliance — one consumption table (by unit, by region, by payer on the Consumption
// tab): a row per slice, and for each part the answer shows (formulary, non-formulary, out of
// formulary, consumables) an IP and an OP sub-column, then Total IP, Total OP and the total. The
// Total row is the answer's headline, never re-added here; a table whose rows are not the
// headline's (every unit of the regions picked while the Unit filter picks some) has none.
// Figures print in lakhs (units on the quantity view), the unit named once in each part's
// heading ("Formulary (₹ L)"); the exact figures, every row and column, are in the table's CSV.
// The first column stays put while the table scrolls sideways inside its card on a narrow
// screen. Rows with `onRow` are buttons.
import React from "react";
import { INK, SUB, LINE, RULE, SEL_BG, CARD, TABLE_HEAD } from "@/components/portfolio/ledger/kit";
import { pct } from "@/components/portfolio/ledger/format";
import { DownloadCsv, type CsvColumn } from "@/components/portfolio/table/DownloadCsv";
import { FORMULARY_PAGE } from "./parts";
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

export default function ConsumptionTable({ caption, slice, columns, rows, total, m, context, onRow, rowAction }: {
  caption: string;
  /** The first column's heading: "Unit", "Region", "Payer". */
  slice: string;
  columns: ConsumptionColumn[];
  rows: ConsumptionTableRow[];
  /** The headline: the Total row; absent when the rows do not add up to it. */
  total?: ConsumptionSplit;
  m: Measure;
  /** The selection the rows are of, for the CSV's file name. */
  context: string;
  onRow?: (key: string) => void;
  /** What a row click does, for its accessible name ("Adds the unit to the Unit filter"). */
  rowAction?: string;
}) {
  if (!rows.length) return <p className="text-meta text-sub">Nothing in this selection.</p>;
  const cols = tableColumns(columns);
  const groups = columnGroups(cols);
  const th = `px-2.5 py-1.5 ${TABLE_HEAD} whitespace-nowrap text-right`;
  const td = "px-2.5 py-2 text-body-sm tnum text-right whitespace-nowrap";
  const rule = (first?: boolean) => (first ? { borderLeft: `1px solid ${RULE}` } : undefined);
  const sticky: React.CSSProperties = { position: "sticky", left: 0, zIndex: 1 };

  // The download: every row (the Total row first, as on screen), each figure exact.
  const all: ConsumptionTableRow[] = total ? [{ key: "total", label: "Total", split: total, share: 100 }, ...rows] : rows;
  const csv: CsvColumn<ConsumptionTableRow>[] = [
    { label: slice, value: (r) => r.label, text: true },
    ...cols.map((c) => ({ label: `${c.group} ${c.label}`, value: (r: ConsumptionTableRow) => m.exact(c.get(r.split)), raw: (r: ConsumptionTableRow) => c.get(r.split), unit: m.unit })),
    { label: "Share", value: (r) => pct(r.share, 1), raw: (r) => r.share, unit: "%" },
  ];

  const cells = (split: ConsumptionSplit, strong: boolean) => cols.map((c) => (
    <td key={c.key} className={td} style={{ color: INK, fontWeight: strong || c.strong ? 600 : 400, ...rule(c.first) }}>{m.cell(c.get(split))}</td>
  ));

  return (
    <>
      <DownloadCsv rows={all} columns={csv} page={FORMULARY_PAGE} caption={`${caption}, ${context}`} />
      <div className="overflow-x-auto -mx-1">
        <table className="min-w-full border-collapse">
          <caption className="sr-only">{caption}. The exact figures are in the table&apos;s CSV.</caption>
          <thead>
            <tr>
              <th scope="col" rowSpan={2} className={`px-2.5 py-1.5 ${TABLE_HEAD} text-left align-bottom`} style={{ ...sticky, background: CARD, borderBottom: `1px solid ${RULE}` }}>{slice}</th>
              {groups.map((g) => (
                <th key={g.group} scope="colgroup" colSpan={g.span} className={`${th} text-center`} style={{ borderLeft: `1px solid ${RULE}` }}>{m.head(g.group)}</th>
              ))}
              <th scope="col" rowSpan={2} className={`${th} align-bottom`} style={{ borderLeft: `1px solid ${RULE}`, borderBottom: `1px solid ${RULE}` }}>Share</th>
            </tr>
            <tr style={{ borderBottom: `1px solid ${RULE}` }}>
              {cols.map((c) => <th key={c.key} scope="col" className={th} style={rule(c.first)}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {total && (
              <tr style={{ background: SEL_BG, borderBottom: `1px solid ${LINE}` }}>
                <th scope="row" className="px-2.5 py-2 text-body-sm text-left font-semibold" style={{ ...sticky, background: SEL_BG, color: INK }}>Total</th>
                {cells(total, true)}
                <td className={td} style={{ color: SUB, borderLeft: `1px solid ${RULE}` }}>100%</td>
              </tr>
            )}
            {rows.map((r) => {
              const bg = r.selected ? SEL_BG : CARD;
              const label = (
                <>
                  <span className="block truncate max-w-[220px]" style={{ fontWeight: 600 }}>{r.label}</span>
                  {r.sub && <span className="block whitespace-nowrap text-meta font-normal text-sub">{r.sub}</span>}
                </>
              );
              return (
                <tr key={r.key} className={onRow ? "hcg-row" : undefined} style={{ borderBottom: `1px solid ${LINE}`, background: r.selected ? SEL_BG : undefined }}>
                  <th scope="row" className="px-2.5 py-1.5 text-body-sm text-left" style={{ ...sticky, background: bg, color: INK }}>
                    {onRow ? (
                      <button type="button" onClick={() => onRow(r.key)} aria-pressed={!!r.selected}
                        aria-label={`${r.label}${rowAction ? `. ${rowAction}` : ""}`}
                        className="text-left rounded-control focus-visible:outline focus-visible:outline-2" style={{ color: INK }}>
                        {label}
                      </button>
                    ) : label}
                  </th>
                  {cells(r.split, false)}
                  <td className={td} style={{ color: SUB, borderLeft: `1px solid ${RULE}` }}>{pct(r.share, 1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
