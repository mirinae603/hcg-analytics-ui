"use client";
// Formulary Compliance — Items tab. Drug items for the selected filters, in the formulary statuses
// the page's Status filter picks (every status when none is picked), each row with its status:
// Formulary, Non-formulary, Out of formulary (and Not in master, should a drug ever miss its
// month's Item Master). The Overview's "All out-of-formulary items" opens this tab on out of
// formulary. Clicking an out-of- or non-formulary item opens the doctors who prescribed it; the
// doctor × item table only holds those two, so a formulary item has no drill.
// Every list keeps both Value and Units; on the quantity view the order and the share of the list
// follow units sold, and the table starts afresh (its own search and filters) in the new unit.
// The header states the compliance of the items listed (Formulary ÷ (Formulary + Out of
// formulary), whatever statuses are listed), so an Item, Manufacturer or Generic pick reads as
// that pick's compliance.
import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import type { Col } from "@/lib/kpiRegistry";
import { Card, Head, SUB } from "@/components/portfolio/ledger/kit";
import { inr } from "@/lib/kpiFormat";
import { SlideOver } from "./parts";
import { pct } from "@/components/portfolio/ledger/format";
import { count, measureFor, perBasis } from "./measure";
import { DOCTOR_STATUSES, filterParams, useTableHead, type Filters, type ItemsCompliance } from "./api";
import { SHARES_NOTE } from "../table/query";

const KpiTable = dynamic(() => import("../KpiTable"), { ssr: false, loading: () => <div className="p-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-gray-50 animate-pulse mb-2" />)}</div> });

const ENDPOINT = "/formulary/items";

// Value and Units both, whatever the switch says; the share follows it (the server's share_pct).
const ITEM_COLS = perBasis((m): Col[] => [
  { field: "material", label: "Material" },
  { field: "material_desc", label: "Item" },
  { field: "generic_name", label: "Generic" },
  { field: "manufacturer", label: "Manufacturer" },
  { field: "category", label: "Category" },
  { field: "formulary_status_label", label: "Status" },
  { field: "formulary_class", label: "Class" },
  { field: "cost", label: "Value", kind: "inr" },
  { field: "qty", label: "Units", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
  { field: "share_pct", label: m.units ? "Share of list's units" : "Share of list", kind: "pct2" },
  { field: "hospitals", label: "Hospitals", kind: "num" },
]);

const ITEM_DOCTOR_COLS: Col[] = [
  { field: "doctor_name", label: "Doctor" },
  { field: "doctor_id", label: "Doctor ID" },
  { field: "hospital_name", label: "Hospital" },
  { field: "formulary_class", label: "Class" },
  { field: "cost", label: "Value", kind: "inr" },
  { field: "qty", label: "Units", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
];

const NOTE = "Out-of-formulary items are the only spend that lowers the compliance ratio; non-formulary items sit outside it and are listed so the spend is visible; formulary items include restricted, preferred and scheme classes. Click an out-of- or non-formulary item to see the doctors who prescribed it.";

type ItemRow = { material: string; material_desc: string; formulary_class?: string; formulary_status?: string; formulary_status_label?: string };

export default function Items({ filters, plant }: { filters: Filters; plant: string }) {
  const basis = filters.basis ?? "value";
  const asked = measureFor(basis);
  // Every drug status unless the Status filter picks some (the API's default is out of formulary
  // alone, for the callers that predate the filter).
  const params = { Status: "ALL", ...filterParams(filters) };
  // The doctor × item table has no patient-type column, so the drill is IP + OP together; the
  // item is the one clicked, so its status, MNC group and search picks are given.
  const drillParams = filterParams({ ...filters, type: "ALL", statuses: [], mnc: [], items: [], manufacturers: [], generics: [] });
  // The list's own total and compliance for the header, for the very same filters, so they stay
  // put while the table is searched; the table's Total row underneath follows the search.
  const head = useTableHead<{ compliance?: ItemsCompliance | null }>(ENDPOINT, { Plant: plant, ...params });
  const sums = head?.sums ?? null;
  const compliance = head?.compliance ?? null;
  const amount = (v: number | null | undefined) => (asked.units ? `${count(v)} units` : inr(v));
  const total = sums ? (asked.units ? sums.qty : sums.cost) : null;
  const [item, setItem] = useState<ItemRow | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const listKey = `${params.Status}|${basis}`;

  return (
    <>
      <Card delay={80}>
        <div className="flex items-center justify-end gap-3 flex-wrap mb-4">
          <span className="text-[11.5px]" style={{ color: SUB }}>drugs only · consumables excluded</span>
        </div>
        <Head label="Items by formulary status"
          note={`${NOTE} ${asked.units
            ? `Ranked by units sold. "Share of list's units" is each item's units ÷ the list's units; Value is the same items' cost, for reference.`
            : `"Share of list" is each item's value ÷ the list's total.`} ${SHARES_NOTE}`}
          badge={total != null ? `List total ${amount(total)}${compliance ? ` · compliance ${pct(compliance.pooled_pct)}` : ""}` : undefined} />
        {compliance?.note && <p className="-mt-2 mb-3 text-[11.5px]" style={{ color: SUB }}>{compliance.note}</p>}
        <KpiTable key={listKey} kpiKey="formulary-items" endpoint={ENDPOINT} plant={plant} columns={ITEM_COLS[basis]}
          extraParams={params}
          onRowClick={(r: ItemRow) => { if (r.formulary_status && DOCTOR_STATUSES.includes(r.formulary_status)) { setItem(r); setOpen(true); } }} />
      </Card>

      <SlideOver open={open} onClose={close} eyebrow={`${item?.formulary_status_label ?? "Formulary"} item`}
        title={item?.material_desc || item?.material || ""}
        sub={item ? `Material ${item.material}${item.formulary_class ? ` · ${item.formulary_class}` : ""} · doctors who prescribed it${filters.type !== "ALL" ? " · IP + OP together" : ""}` : undefined}>
        {item && (
          <KpiTable key={`${item.material}|${plant}|${basis}`} kpiKey="formulary-item-doctors"
            endpoint="/formulary/doctors" plant={plant} columns={ITEM_DOCTOR_COLS}
            extraParams={{ ...drillParams, Material: item.material }} />
        )}
      </SlideOver>
    </>
  );
}
