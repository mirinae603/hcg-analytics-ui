// The text of the app's CSV files, by one set of rules (the Export button's, table/exportCsv, the
// executive tables' and the AI Analyst's files):
//   UTF-8 with a BOM (Excel otherwise misreads ₹ and accented names), CRLF line ends, RFC 4180
//   quoting; numbers raw (exact rupees, no lakhs, no digit grouping), dates ISO, booleans Yes/No;
//   text that a spreadsheet would run as a formula (= + - @, tab, CR) gets a leading apostrophe
//   (OWASP CSV injection).
// Pure text, no browser or network: the Node tests load it as it is.
import type { Col } from "@/lib/kpiRegistry";

const BOM = "﻿";
const NEEDS_QUOTES = /[",\r\n]/;
const FORMULA = /^[=+\-@\t\r]/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}[T ]/;

/** One CSV cell by the rules above. */
export function csvCell(v: unknown, kind?: Col["kind"]): string {
  if (v == null || v === "") return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  let s = String(v);
  if (kind === "bool" && (s === "true" || s === "false")) return s === "true" ? "Yes" : "No";
  if (kind === "date" && ISO_DATETIME.test(s)) s = s.slice(0, 10);
  if (FORMULA.test(s)) s = `'${s}`;
  return NEEDS_QUOTES.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV lines (each ending CRLF) for `rows`, one cell per column in column order. */
export function csvLines(rows: Record<string, unknown>[], columns: Col[]): string {
  let out = "";
  for (const r of rows) out += `${columns.map((c) => csvCell(r[c.field], c.kind)).join(",")}\r\n`;
  return out;
}

/** The top of a file: the BOM, then `note` on a line of its own when there is one (what one row
 *  is, e.g. "a monthly summary per item, not bill by bill"), then the columns' labels. */
export function csvHead(columns: Col[], note?: string | null): string {
  const lead = note ? `${csvCell(note)}\r\n` : "";
  return `${BOM}${lead}${columns.map((c) => csvCell(c.label)).join(",")}\r\n`;
}
