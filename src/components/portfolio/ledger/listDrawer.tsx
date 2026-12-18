"use client";
// A list behind a figure, in a drawer (v10 slice 4d; the successor of the page-local slide-overs on
// Revenue history and Replenishment & Aging Risk): one answer of up to a few hundred rows, a search
// over their names and codes, and the shown rows as an exact table with its CSV. A failure is a
// notice with Try again; while loading, the rows' places in the skeleton colour.
import React, { useMemo, useState } from "react";
import { ErrorState } from "@/components/hcg/Notice";
import { ExactTable, type ExactColumn } from "@/components/portfolio/executive/shared";
import { useFetchState } from "@/hooks/useFetchState";
import { num } from "@/lib/kpiFormat";
import { matching } from "@/lib/listSearch";
import DetailDrawer, { DrawerSection } from "./DetailDrawer";

/** The answer: the rows sent, and how many there are in all. */
export type ListAnswer<T> = { items?: T[]; count?: number; returned?: number };

export function ListDrawer<T>({ url, open, onClose, eyebrow, title, noun, columns, rowKey, text, page }: {
  /** The list's request; null asks nothing (no list chosen yet). */
  url: string | null;
  open: boolean;
  onClose: () => void;
  eyebrow: string;
  title: string;
  /** What the rows are: "items", "billed items". */
  noun: string;
  columns: ExactColumn<T>[];
  rowKey: (r: T) => string;
  /** The words a search looks in: a row's name and code. */
  text: (r: T) => string;
  /** The page's name, for the CSV file. */
  page?: string;
}) {
  const [q, setQ] = useState("");
  const list = useFetchState<ListAnswer<T>>(url);
  const shown = useMemo(() => matching(list.data?.items ?? [], q, text), [list.data, q, text]);
  const d = list.data;
  const all = Number(d?.count ?? d?.items?.length ?? 0), sent = Number(d?.returned ?? d?.items?.length ?? 0);
  return (
    <DetailDrawer open={open} onClose={onClose} eyebrow={eyebrow} title={title} size="wide"
      sub={d ? `${num(all)} ${noun}${all > sent ? ` · the ${num(sent)} largest shown` : ""}` : undefined}
      tabs={[{
        key: "list", label: "List", render: () => list.status === "error" ? (
          <ErrorState what={`the ${noun}`} status={list.error.status} message={list.error.message} onRetry={list.retry} />
        ) : list.status === "loading" ? (
          <div aria-hidden="true" className="space-y-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-9 rounded-control bg-skeleton motion-safe:animate-pulse" />)}</div>
        ) : (
          <DrawerSection title={`${num(shown.length)} of ${num(sent)} ${noun}`}>
            <label className="mb-3 block">
              <span className="text-meta text-sub">Search the {noun}</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or code" autoComplete="off"
                className="mt-1 h-9 w-full rounded-control border border-field-edge bg-surface px-3 text-body-sm text-ink placeholder:text-placeholder focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
            </label>
            <ExactTable rows={shown} rowKey={rowKey} columns={columns} caption={title} page={page}
              empty={q ? `No ${noun} match the search.` : `No ${noun} here.`} />
          </DrawerSection>
        ),
      }]} />
  );
}
