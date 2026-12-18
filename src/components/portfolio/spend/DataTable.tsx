"use client";
// The exact-rupee table a dashboard drawer carries (Spend's hospital rankings, splits and top
// lists; Brand rules' measures, months and hospitals): words left, figures right, a row printed
// bold on a wash for a total or the selected hospital. The faces of the tiles are the ledger's
// charts; the drawers print these. Each downloads as CSV (table/DownloadCsv): exactly its rows
// and columns, each figure raw, in a file named after its page.
import React from "react";
import { INK, LINE, RULE, SEL_BG, TABLE_HEAD } from "@/components/portfolio/ledger/kit";
import { DownloadCsv, type CsvColumn } from "@/components/portfolio/table/DownloadCsv";

/** The page's name on a downloaded table. */
export const SPEND_PAGE = "Spend analysis";

export type Col<R> = {
  label: string;
  render: (r: R) => React.ReactNode;
  /** The cell in the CSV: the figure itself (exact rupees, a % as a number), never the printed
   *  text. Without it the column writes its printed text when that is plain text (a name), else
   *  leaves the cell blank, so a column that renders a figure through markup must give it. */
  raw?: (r: R) => string | number | boolean | null | undefined;
  /** What `raw` is counted in, added to its CSV heading ("Margin missed, ₹"). */
  unit?: CsvColumn<R>["unit"];
  /** Text columns read left; figures right. */
  align?: "left" | "right";
  /** Long names wrap instead of widening the table. */
  wrap?: boolean;
};

export function DataTable<R>({ rows, rowKey, cols, caption, context, strong, minWidth = 560, page = SPEND_PAGE, download = true, empty = "Nothing in this selection." }: {
  rows: R[];
  rowKey: (r: R) => string;
  cols: Col<R>[];
  /** What the table lists, for screen readers and the CSV's file name. */
  caption: string;
  /** The selection the rows are of ("HCG KR, Bangalore · Aug-26"), added to the file name. */
  context?: string;
  /** A row printed bold on a wash: a total, or the selected hospital. */
  strong?: (r: R) => boolean;
  minWidth?: number;
  /** The page's name on the downloaded file. */
  page?: string;
  /** Offers the CSV; a list that is not figures (Admin's accounts) has none. */
  download?: boolean;
  empty?: string;
}) {
  if (!rows.length) return <p className="text-meta text-sub">{empty}</p>;
  const csv: CsvColumn<R>[] = cols.map((c) => {
    const raw = c.raw;
    return { label: c.label, value: c.render, raw: raw && ((r: R) => csvValue(raw(r))), unit: c.unit, text: c.align === "left" };
  });
  return (
    <>
      {download && <DownloadCsv rows={rows} columns={csv} page={page} caption={context ? `${caption}, ${context}` : caption} />}
      <div className="overflow-x-auto -mx-1">
        <table className="w-full text-body-sm tnum" style={{ borderCollapse: "separate", borderSpacing: 0, minWidth }}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.label} scope="col" className={`px-2 py-2 ${TABLE_HEAD} whitespace-nowrap ${c.align === "left" ? "text-left" : "text-right"}`}
                  style={{ borderBottom: `1px solid ${RULE}` }}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const s = strong?.(r) ?? false;
              return (
                <tr key={rowKey(r)} style={{ background: s ? SEL_BG : undefined }}>
                  {cols.map((c) => (
                    <td key={c.label} className={`px-2 py-[7px] align-top ${c.align === "left" ? "text-left" : "text-right"} ${c.wrap ? "min-w-[180px]" : "whitespace-nowrap"}`}
                      style={{ color: INK, fontWeight: s ? 600 : undefined, borderBottom: `1px solid ${LINE}` }}>{c.render(r)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** A yes / no figure in the CSV as the app's exports write it. */
const csvValue = (v: string | number | boolean | null | undefined) => (typeof v === "boolean" ? (v ? "Yes" : "No") : v);
