// The whole-month file on an export tab: every row one month holds, every hospital, none of the
// page's or the table's filters — HCG's "give me the month" beside the table's own Export (which
// writes the current filtered view). Both files carry the dataset's note line above the header
// (meta's csv_note: "a monthly summary per item, not bill by bill").
// Pure: the Node tests load it as it is.
import type { Params } from "../table/query";

export type WholeMonth = {
  /** 'YYYY-MM'. */
  month: string;
  /** Rows the file will hold: meta's count for the month, every hospital, before any filter. */
  rows: number;
  /** The request: the month alone (no Plant = every hospital). */
  params: Params;
  fileName: string;
};

/** The whole-month file of `month` for the dataset `key` with meta's `rowsByMonth`; null for
 *  'ALL', a month not picked yet, or one the table does not hold. `today` is 'YYYY-MM-DD'. */
export function wholeMonth(key: string, rowsByMonth: Record<string, number> | undefined, month: string, today: string): WholeMonth | null {
  const rows = rowsByMonth?.[month];
  if (!month || month === "ALL" || rows == null) return null;
  return { month, rows, params: [["Month", month]], fileName: `export-${key}_${month}_all-hospitals_whole-month_${today}.csv` };
}
