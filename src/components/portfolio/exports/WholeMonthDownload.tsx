"use client";
// The whole-month download of an export tab (wholeMonth.ts): one button naming the month and its
// rows ("Whole Aug-26 · 71,179 rows"), every hospital and no filter, written by the same CSV
// export as the table's own button (table/exportCsv), under the dataset's note line. The button
// states the rows before the click, so it does not ask again as the table's Export does above
// CONFIRM_ROWS. While it runs it shows its progress and a Cancel; a failure is said beside it. The
// app's own buttons (hcg/Button): the download a secondary one, Cancel a ghost.
import React, { useEffect, useRef, useState } from "react";
import { TbAlertTriangle, TbDownload } from "react-icons/tb";
import Button from "@/components/hcg/Button";
import type { Col } from "@/lib/kpiRegistry";
import { num } from "@/components/portfolio/ledger/kit";
import { ExportError, exportAll } from "../table/exportCsv";
import { isAbort, localDate, TableError } from "../table/query";
import { monthLabel, type ExportDataset } from "./api";
import { wholeMonth } from "./wholeMonth";

export default function WholeMonthDownload({ ds, month, columns }: {
  ds: ExportDataset;
  /** The month shown ('YYYY-MM'), or 'ALL' (then there is no whole-month file to offer). */
  month: string;
  /** The table's columns, so both files have the same columns in the same order. */
  columns: Col[];
}) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const file = wholeMonth(ds.key, ds.rows_by_month, month, localDate());
  if (!file) return <span>Pick one month to download it whole.</span>;

  const run = async () => {
    const c = new AbortController();
    ctrl.current = c;
    setFailed(null);
    setProgress({ done: 0, total: file.rows });
    try {
      await exportAll({
        base: ds.endpoint, params: file.params, columns, note: ds.csv_note, fileName: file.fileName,
        onProgress: (done, total) => setProgress({ done, total }), signal: c.signal,
      });
    } catch (e: unknown) {
      if (!isAbort(e)) {
        setFailed(e instanceof ExportError ? e.message
          : e instanceof TableError && e.status < 500 ? `The download failed: ${e.message}`
          : "The download failed, try again.");
      }
    } finally {
      ctrl.current = null;
      setProgress(null);
    }
  };

  if (progress) {
    return (
      <span role="status" className="inline-flex items-center gap-1 tabular-nums">
        Downloading {num(progress.done)} / {num(progress.total)}
        <Button variant="ghost" onClick={() => ctrl.current?.abort()}>Cancel</Button>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => void run()} disabled={file.rows === 0}
        icon={<TbDownload size={16} aria-hidden="true" />}>
        Whole {monthLabel(ds, file.month)} · {num(file.rows)} {file.rows === 1 ? "row" : "rows"}
      </Button>
      <span>every hospital, no filters. The table&apos;s Export button writes the rows it shows.</span>
      {failed && (
        <span role="alert" className="inline-flex items-center gap-1 font-semibold text-bad-ink">
          <TbAlertTriangle size={14} aria-hidden="true" />{failed}
        </span>
      )}
    </span>
  );
}
