"use client";
// Formulary Compliance — the payer drill-down, in the Overview's "Consumption by payer" drawer.
// HCG's two payer layers: the payer (Cash, Insurance (TPA), GOV, and "Not in payer master" — credit
// bills whose payer id HCG's payer master does not hold at that unit, kept visible so HCG can
// check them with the units), then within each the payer group (HCG's 'Payer Group Mapping':
// CGHS, ECHS, Insurance(Tpa) …; a group HCG lists under two payers appears under each), then the
// payers themselves.
//
//   PayerGroupsTable — each payer as a row that opens to its groups (the overview answer's
//                      by_payer rows and their `groups`); a payer with one group has nothing to
//                      open. Its CSV holds every payer and every group, open or not.
//   PayerList        — the payers, or the groups, as a paged table (/formulary/payers, KpiTable:
//                      its search box searches payer names and ids on the server, and it exports
//                      CSV), for one payer or all; "Not in payer master" lists unit, payer id and
//                      the HIS name: HCG's follow-up list for the units.
// Both show every payer whatever the Payer filter says, like the panel they open from; the other
// filters apply. Amounts follow the Value ↔ Quantity switch; compliance is on drugs.
import React, { useState } from "react";
import dynamic from "next/dynamic";
import type { Col } from "@/lib/kpiRegistry";
import { INK, SUB, LINE, RULE, SEL_BG, RowStyles } from "@/components/portfolio/ledger/kit";
import { pct } from "@/components/portfolio/ledger/format";
import { DownloadCsv, type CsvColumn } from "@/components/portfolio/table/DownloadCsv";
import { FORMULARY_PAGE, Pills } from "./parts";
import { perBasis, type Measure } from "./measure";
import { filterParams, payerLabel, useTableHead, type Filters, type PayerRow } from "./api";

const KpiTable = dynamic(() => import("../KpiTable"), { ssr: false, loading: () => <div className="p-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-gray-50 animate-pulse mb-2" />)}</div> });

const ENDPOINT = "/formulary/payers";
/** The list's rows: each payer, or each payer group. */
type Level = "payer" | "group";
const LEVELS: { key: Level; label: string }[] = [{ key: "payer", label: "Payers" }, { key: "group", label: "Payer groups" }];
/** Every payer at once, in the payer pick. */
const ALL = "ALL";

/** The amount columns both levels carry, on the basis. */
const amountCols = (m: Measure): Col[] => {
  const u = m.units ? " units" : "";
  return [
    { field: "amount", label: m.units ? "Total units sold" : "Total consumption", kind: m.kind },
    { field: "drugs", label: `Drugs${u}`, kind: m.kind },
    { field: "consumables", label: `Consumables${u}`, kind: m.kind },
    { field: "formulary", label: `Formulary${u}`, kind: m.kind },
    { field: "out_of_formulary", label: `Out of formulary${u}`, kind: m.kind },
    { field: "non_formulary", label: `Non formulary${u}`, kind: m.kind },
    { field: "pooled_pct", label: "Compliance", kind: "pct2" },
    { field: "share_pct", label: m.units ? "Share of units" : "Share", kind: "pct2" },
    { field: "lines", label: "Lines", kind: "num" },
  ];
};
const COLS: Record<Level, Record<"value" | "qty", Col[]>> = {
  payer: perBasis((m) => [
    { field: "payer_name", label: "Payer" },
    { field: "payer_id", label: "Payer id" },
    { field: "hospital_name", label: "Hospital" },
    { field: "bucket_label", label: "Payer type" },
    { field: "payer_group", label: "Payer group" },
    { field: "match_label", label: "How matched" },
    ...amountCols(m),
  ]),
  group: perBasis((m) => [
    { field: "bucket_label", label: "Payer type" },
    { field: "payer_group", label: "Payer group" },
    { field: "payers", label: "Payers", kind: "num" },
    ...amountCols(m),
  ]),
};

/** A row of the payer-groups download: a payer, or one of its groups under it. */
type PayerCsvRow = { payer: string; group: string; drugs: number; consumables: number; total: number; share_pct: number | null; compliance_pct: number | null };

/** The download's columns, on the basis (raw figures: exact rupees or units). */
const payerCsv = (m: Measure): CsvColumn<PayerCsvRow>[] => [
  { label: "Payer", value: (r) => r.payer, text: true },
  { label: "Payer group", value: (r) => r.group, text: true },
  { label: "Drugs", value: (r) => m.exact(r.drugs), raw: (r) => r.drugs, unit: m.unit },
  { label: "Consumables", value: (r) => m.exact(r.consumables), raw: (r) => r.consumables, unit: m.unit },
  { label: "Total", value: (r) => m.exact(r.total), raw: (r) => r.total, unit: m.unit },
  { label: "Share", value: (r) => pct(r.share_pct, 1), raw: (r) => r.share_pct, unit: "%" },
  { label: "Compliance", value: (r) => pct(r.compliance_pct), raw: (r) => r.compliance_pct, unit: "%" },
];

/** Each payer as a row, opening to its payer groups. */
export function PayerGroupsTable({ rows, m }: { rows: PayerRow[]; m: Measure }) {
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (k: string) => setOpen((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  const th = "px-2.5 py-1.5 text-[10.5px] font-semibold uppercase text-right";
  const td = "px-2.5 py-1.5 text-[12px] tabular-nums text-right whitespace-nowrap";
  const cells = (r: { drugs: number; consumables: number; total: number; share_pct: number | null; compliance_pct: number | null }, strong: boolean) => (
    <>
      <td className={td} title={m.exact(r.drugs)} style={{ color: INK, fontWeight: strong ? 600 : 400 }}>{m.short(r.drugs)}</td>
      <td className={td} title={m.exact(r.consumables)} style={{ color: INK }}>{m.short(r.consumables)}</td>
      <td className={td} title={m.exact(r.total)} style={{ color: INK, fontWeight: strong ? 600 : 400 }}>{m.short(r.total)}</td>
      <td className={td} style={{ color: SUB }}>{pct(r.share_pct, 1)}</td>
      <td className={td} style={{ color: INK }}>{pct(r.compliance_pct)}</td>
    </>
  );
  // Every payer ("All groups") then each of its groups, whatever is open on screen.
  const csvRows: PayerCsvRow[] = rows.flatMap((r) => {
    const payer = payerLabel(r.payer, r.label);
    return [{ ...r, payer, group: "All groups" }, ...(r.groups ?? []).map((g) => ({ ...g, payer, group: g.label }))];
  });
  return (
    <div className="overflow-x-auto -mx-1">
      <DownloadCsv rows={csvRows} columns={payerCsv(m)} page={FORMULARY_PAGE}
        caption={`Consumption and compliance by payer and payer group${m.units ? ", units sold" : ""}`} />
      <RowStyles />
      <table className="min-w-full border-collapse">
        <caption className="sr-only">Consumption and compliance by payer and payer group. Each cell&apos;s exact figure is in its title.</caption>
        <thead>
          <tr style={{ color: SUB, borderBottom: `1px solid ${RULE}`, letterSpacing: ".06em" }}>
            <th scope="col" className={`${th} text-left`}>Payer · group</th>
            <th scope="col" className={th}>Drugs</th>
            <th scope="col" className={th}>Consumables</th>
            <th scope="col" className={th}>Total</th>
            <th scope="col" className={th}>Share</th>
            <th scope="col" className={th}>Compliance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const groups = r.groups ?? [];
            const isOpen = open.includes(r.payer);
            const name = payerLabel(r.payer, r.label);
            return (
              <React.Fragment key={r.payer}>
                <tr className={groups.length ? "hcg-row" : undefined} style={{ borderBottom: `1px solid ${LINE}`, background: isOpen ? SEL_BG : undefined }}>
                  <th scope="row" className="px-2.5 py-1.5 text-[12px] text-left font-semibold" style={{ color: INK }}>
                    {groups.length ? (
                      <button type="button" onClick={() => toggle(r.payer)} aria-expanded={isOpen}
                        aria-label={`${name}: ${isOpen ? "hide" : "show"} its ${groups.length} payer groups`}
                        className="text-left rounded-[6px] focus-visible:outline focus-visible:outline-2" style={{ color: INK }}>
                        <span aria-hidden="true" className="inline-block w-3">{isOpen ? "▾" : "▸"}</span> {name}
                        <span className="pl-1.5 text-[11px] font-normal" style={{ color: SUB }}>{groups.length} groups</span>
                      </button>
                    ) : <span className="pl-3">{name}</span>}
                  </th>
                  {cells(r, true)}
                </tr>
                {isOpen && groups.map((g) => (
                  <tr key={g.key} style={{ borderBottom: `1px solid ${LINE}` }}>
                    <th scope="row" className="pl-8 pr-2.5 py-1.5 text-[12px] text-left font-normal" style={{ color: INK }}>{g.label}</th>
                    {cells(g, false)}
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="text-[11px] mt-2" style={{ color: SUB }}>
        Share = of every payer&apos;s consumption. Compliance = Formulary ÷ (Formulary + Out of formulary) on that row&apos;s drugs.
      </p>
    </div>
  );
}

/** The payers (or payer groups) as a paged table, for one payer or all. */
export function PayerList({ filters, plant, rows, m, first = ALL }: {
  /** The page's filters as the Overview applies them, with the basis. */
  filters: Filters;
  plant: string;
  /** The payers present (the overview's by_payer rows), for the payer pick. */
  rows: PayerRow[];
  m: Measure;
  /** The payer picked to start with. */
  first?: string;
}) {
  const [bucket, setBucket] = useState(first);
  const [level, setLevel] = useState<Level>("payer");
  // Every payer, as the panel shows them; the drill's own payer pick narrows it.
  const params = {
    ...filterParams({ ...filters, payers: [], payerGroups: [] }), Level: level, ...(bucket === ALL ? {} : { Bucket: bucket }),
  };
  const notes = useTableHead<{ notes?: string[] }>(ENDPOINT, { Plant: plant, ...params })?.notes ?? [];
  return (
    <>
      <div className="flex items-center gap-2 flex-wrap mb-3">
        <Pills value={bucket} onChange={setBucket} title="Which payer"
          options={[{ key: ALL, label: "Every payer" }, ...rows.map((r) => ({ key: r.payer, label: payerLabel(r.payer, r.label) }))]} />
        <Pills value={level} onChange={setLevel} options={LEVELS} title="One row per payer, or per payer group" />
      </div>
      <KpiTable key={`${bucket}|${level}|${m.basis}`} kpiKey={`formulary-payers-${level}`} endpoint={ENDPOINT} plant={plant}
        columns={COLS[level][m.basis]} extraParams={params} />
      {notes.map((n) => <p key={n} className="text-[11px] mt-2" style={{ color: SUB }}>{n}</p>)}
    </>
  );
}
