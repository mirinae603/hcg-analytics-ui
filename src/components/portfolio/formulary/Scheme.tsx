"use client";
// Formulary Compliance — Scheme brands tab. Drugs billed to GOV schemes in the classes HCG
// tracks for scheme patients: RESTRICTED for scheme (FORMULARYR + FORMULARYR-OPD) and
// PREFERRED for scheme (FORMULARYP). GOV only, so the Payer filter is shown locked. Shares
// use drug spend of ALL payers in the same scope as the denominator, matching HCG's report.
// On the quantity view the totals and shares count units sold; the brand list keeps both Value and
// Units and is ranked by units.
import { ErrorState } from "@/components/hcg/Notice";
import React, { useState } from "react";
import KpiTable from "@/components/portfolio/LazyKpiTable";
import type { Col } from "@/lib/kpiRegistry";
import { Card, Head, Skeleton } from "@/components/portfolio/ledger/kit";
import { num } from "@/lib/kpiFormat";
import { lakhs, pct } from "@/components/portfolio/ledger/format";
import { Pills } from "./parts";
import { count, measureFor, measureOf, type Measure } from "./measure";
import { filterParams, useOverview, type Filters, type SchemeBlock, type SchemeKind } from "./api";


const SCHEME_COLS: Col[] = [
  { field: "material", label: "Material" },
  { field: "material_desc", label: "Item" },
  { field: "generic_name", label: "Generic" },
  { field: "manufacturer", label: "Manufacturer" },
  { field: "category", label: "Category" },
  { field: "formulary_class", label: "Class" },
  { field: "cost", label: "Value", kind: "lakhs" },
  { field: "qty", label: "Units", kind: "num" },
  { field: "lines", label: "Lines", kind: "num" },
  { field: "hospitals", label: "Hospitals", kind: "num" },
];

/** A scheme total as its figure prints it: rupees in lakhs, or a count of units. */
const amountOf = (m: Measure) => (v: number | null | undefined) => (m.units ? `${count(v)} units` : lakhs(v));

const KINDS: { key: SchemeKind; label: string }[] = [
  { key: "restricted", label: "Restricted for scheme" },
  { key: "preferred", label: "Preferred for scheme" },
];

export default function Scheme({ filters, plant }: { filters: Filters; plant: string }) {
  // Same query as the Overview tab (cached), whose `scheme` block ignores the Payer filter.
  const { data, error, retry } = useOverview({ Plant: plant, ...filterParams(filters, { method: true }) });
  const [kind, setKind] = useState<SchemeKind>("restricted");
  const s = data?.scheme;
  const basis = filters.basis ?? "value";
  // The hero prints in its answer's unit; the list below is asked in the switch's.
  const m = measureOf(data);
  const amount = amountOf(m);
  const asked = measureFor(basis);

  return (
    <div className="grid grid-cols-1 gap-5 md:gap-6">
      {error ? <ErrorState what="the scheme totals" status={error.status} message={error.message} onRetry={retry} /> : !s ? <Skeleton /> : (
        <Card>
          <Head label="Brands HCG tracks for scheme patients"
            badge={`GOV-billed drug ${m.noun} ${amount(s.gov_total)}${s.base ? ` · all-payer drug ${m.noun} ${amount(s.base.all)}` : ""}`}
            note={`Drug lines billed to GOV schemes, whatever the Payer filter; each share is of the drug ${m.noun} of all payers.`}
            about={<>
              Only drug lines billed to GOV schemes count in the first two, whatever the Payer filter says. Each share is the {m.units ? "units" : "value"} ÷ the drug
              {" "}{m.noun} of all payers in the same selection{s.base ? <> ({amount(s.base.all)}: onco {amount(s.base.onco)} · non-onco {amount(s.base.non_onco)})</> : null};
              the onco and non-onco shares use that segment&apos;s own drug {m.noun}. Restricted brands for cash &amp; TPA patients are the third brand figure in
              HCG&apos;s report: a figure HCG watches, not counted as a breach; details in the Brand rules tab.
              {m.units && <> Quantity adds tablets, vials and bottles together.</>}
            </>} />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Total title="Restricted for scheme" classes="FORMULARYR + FORMULARYR-OPD · GOV" b={s.restricted} base={s.base} m={m} />
            <Total title="Preferred for scheme" classes="FORMULARYP · GOV" b={s.preferred} base={s.base} m={m} />
            {s.restricted_cash_tpa && <Total title="Restricted for cash & TPA" classes="FORMULARYR + FORMULARYR-OPD · cash + TPA, a figure HCG watches" b={s.restricted_cash_tpa} base={s.base} m={m} />}
          </div>
        </Card>
      )}

      <Card>
        <Head label={kind === "restricted" ? "Restricted-for-scheme brands billed to GOV" : "Preferred-for-scheme brands billed to GOV"}
          badge={["GOV-billed · drugs only", s ? `class total ${amount(kind === "restricted" ? s.restricted?.cost : s.preferred?.cost)}` : null].filter(Boolean).join(" · ")}
          note={`Items in the class, most ${asked.units ? "units sold" : "value"} first. The Total row adds every matching item.`} />
        <div className="mb-3"><Pills value={kind} options={KINDS} onChange={setKind} title="Brands listed" /></div>
        <KpiTable key={`${kind}|${basis}`} kpiKey="formulary-scheme-items" endpoint="/formulary/scheme/items" plant={plant} columns={SCHEME_COLS}
          extraParams={{ ...filterParams(filters, { payer: false }), Kind: kind }} />
      </Card>
    </div>
  );
}

type Base = { all: number; onco: number; non_onco: number } | undefined;

/** One scheme figure, by the headline-figure rule (DESIGN.md "KPI tile"): its name, the classes it
 *  counts, the figure, its share, then the onco and non-onco parts; with `base` (newer API) each %
 *  carries the drug spend it divides by. */
function Total({ title, classes, b, base, m }: { title: string; classes: string; b: SchemeBlock; base?: Base; m: Measure }) {
  const amount = amountOf(m);
  const of = (v: number | undefined, words: string) => `of ${base && v != null ? `${amount(v)} ` : ""}${words}`;
  return (
    <section aria-label={title} className="min-w-0">
      <h3 className="text-body-sm font-semibold text-ink">{title}</h3>
      <p className="text-meta text-sub">{classes}</p>
      <p className="mt-2 text-figure text-ink tnum">{amount(b?.cost)}</p>
      <p className="text-meta font-semibold text-ink tnum">{pct(b?.share_pct, 2)} {of(base?.all, `drug ${m.noun}`)}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-meta tnum">
        <div>
          <dt className="text-sub">Onco</dt>
          <dd className="font-semibold text-ink">{amount(b?.onco?.cost)}</dd>
          <dd className="text-sub">{pct(b?.onco?.share_pct, 2)} {of(base?.onco, "onco")}</dd>
        </div>
        <div>
          <dt className="text-sub">Non-onco</dt>
          <dd className="font-semibold text-ink">{amount(b?.non_onco?.cost)}</dd>
          <dd className="text-sub">{pct(b?.non_onco?.share_pct, 2)} {of(base?.non_onco, "non-onco")}</dd>
        </div>
      </dl>
      <p className="mt-2 text-meta text-sub tnum">{num(b?.lines)} lines</p>
    </section>
  );
}
