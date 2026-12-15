"use client";
// Revenue per Location: how much each hospital bills, and how well (KpiPage, v10 slice 4d).
//   band 1  billed revenue and the network's book margin (hero) · each hospital by revenue against
//           its margin rate, with the book rate as the reference line
//   band 2  how concentrated the network is (largest first, with the running share) · each
//           hospital's margin rate against the book rate, in points
// then every hospital × material. Answer: GET /kpi/revenue-per-location grouped by hospital, for
// the material type chosen. The billing table has no month and is cut by hospital already, so the
// page has no hospital chip. "At stake" is revenue × (the hospital's margin % − the book rate): a
// large hospital two points light costs more than a small one twenty points rich.
import React, { useMemo } from "react";
import { TbReceipt } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { GOOD, LOSS, MEASURE } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useDrillDrawer, useKpiAnswer, usePlantNames } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { Scatter } from "@/components/portfolio/ledger/scatter";
import { useMaterialType } from "@/hooks/useMaterialType";
import { byKey } from "@/lib/kpiRegistry";
import { inr, num } from "@/lib/kpiFormat";
import { BILLING, pct1, signedPts } from "@/components/portfolio/procurement/consumption";
import { sitesOf, type Site, type SiteRow } from "./billing";


/** The sites whose dots carry their name. */
const TAGGED = 3;
/** The sites the concentration chart's caption sums. */
const TOP_N = 5;

export default function RevenuePerLocationDetail() {
  const type = useMaterialType("billing");
  const answer = useKpiAnswer<SiteRow[]>("/kpi/revenue-per-location", { group_by: "hospital", measures: "revenue,cost,qty", top: "40", ...type.params }, { byHospital: false });
  const names = usePlantNames();
  const kpi = byKey("revenue-per-location");
  const drill = useDrillDrawer({ kpi: "revenue-per-location", dim: "hospital", measure: "revenue", noun: "items", dimLabel: "Hospital · billed revenue", format: inr, type: type.type });
  const view = useMemo(() => sitesOf(Array.isArray(answer.data) ? answer.data : [], names), [answer.data, names]);

  const about = (
    <>
      <p>Billed patient revenue by hospital, against its margin rate: (revenue − cost) ÷ revenue. The book rate is the network&apos;s own: all margin ÷ all revenue.</p>
      <p className="mt-2">At stake is revenue × (the hospital&apos;s rate − the book rate), in rupees. The billing table has no month or patient-type cut.</p>
    </>
  );
  const siteTable = (rows: Site[], title: string) => (
    <DrawerTable title={title} rows={rows} rowKey={(s) => s.code} caption="Billed revenue and margin by hospital"
      columns={[
        { label: "Hospital", value: (s) => s.name, text: true },
        { label: "Billed revenue", value: (s) => rupeesExact(s.rev), raw: (s) => s.rev, unit: "₹" },
        { label: "Margin", value: (s) => rupeesExact(s.margin), raw: (s) => s.margin, unit: "₹" },
        { label: "Margin rate", value: (s) => pct1(s.rate), raw: (s) => s.rate, unit: "%" },
        { label: "Against the book rate", value: (s) => rupeesExact(s.stake), raw: (s) => s.stake, unit: "₹" },
        { label: "Units", value: (s) => num(s.qty), raw: (s) => s.qty },
      ]} />
  );

  return (
    <KpiPage kpiKey="revenue-per-location" source={BILLING} type={type} hospital={false} about={about}>
      <KpiBand answer={answer} what="the revenue by hospital" ariaLabel="Billed revenue, and each hospital's scale against its margin" height={400}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {() => {
          const { sites, rev, margin, rate } = view;
          return (
            <>
              <KpiPanel id="revenue" hero icon={TbReceipt} title="Billed revenue" context={`${sites.length} hospitals`} place={{ col: 1, span: 4, row: 1 }}
                label={`Billed revenue ${inr(rev)} across ${sites.length} hospitals; network margin ${pct1(rate)}, ${inr(margin)}`}
                drawer={{ figures: [
                  { label: "Billed revenue", value: rupeesExact(rev) },
                  { label: "Margin", value: rupeesExact(margin) },
                  { label: "Network book rate", value: pct1(rate) },
                  { label: "Hospitals billing", value: num(sites.length) },
                ], about }}>
                <FigureBody value={inr(rev)} lines={[`network margin ${pct1(rate)} · ${inr(margin)}`, `${sites.length} hospitals`,
                  `rates run ${sites.length ? `${pct1(Math.min(...sites.map((s) => s.rate)))}–${pct1(Math.max(...sites.map((s) => s.rate)))}` : "—"}`]} />
              </KpiPanel>
              <KpiPanel id="plane" interactive title="Scale against quality" context={`book rate ${pct1(rate)}`} place={{ col: 5, span: 8, row: 1 }}
                label="Each hospital by billed revenue against its margin rate, with the network's book rate; open a hospital for its items"
                drawer={{ table: siteTable(sites, "Every hospital"), about }}>
                <Scatter ariaLabel="Hospitals by billed revenue against margin rate" noun="hospitals"
                  series={[{ key: "above", label: "At or above the book rate", color: GOOD }, { key: "below", label: "Below the book rate", color: LOSS }]}
                  x={{ kind: "linear", label: "Billed revenue", tick: inr, floor: 0 }}
                  y={{ kind: "linear", label: "Margin rate", tick: (v) => `${v.toFixed(0)}%`, refs: [{ value: rate, label: `Book ${pct1(rate)}` }] }}
                  points={sites.map((s, i) => ({ key: s.code, x: s.rev, y: s.rate, series: s.rate >= rate ? "above" : "below", label: s.name, tag: i < TAGGED,
                    detail: `${inr(s.rev)} billed · margin ${pct1(s.rate)} (${inr(s.margin)}) · ${s.stake >= 0 ? "+" : "−"}${inr(Math.abs(s.stake))} against the book rate`,
                    onClick: () => drill.open(s.code, s.name) }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>

      <KpiBand answer={answer} what="the concentration and spread" ariaLabel="Concentration and margin spread" height={360}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {() => {
          const { sites, rate } = view;
          const topShare = sites[Math.min(TOP_N, sites.length) - 1]?.cum ?? 0;
          const spread = [...sites].sort((a, b) => b.rate - a.rate);
          return (
            <>
              <KpiPanel id="concentration" interactive title="How concentrated" context={`top ${Math.min(TOP_N, sites.length)} = ${pct1(topShare)} of revenue`} place={{ col: 1, span: 7, row: 1 }}
                label={`Hospitals by billed revenue, largest first; the top ${TOP_N} bill ${pct1(topShare)} of the network`}
                drawer={{ table: siteTable(sites, "Largest first, with the running share") }}>
                <RankBars ariaLabel="Billed revenue by hospital, largest first" color={MEASURE} format={inr}
                  rows={sites.map((s) => ({ key: s.code, label: s.name, value: s.rev, valueLabel: inr(s.rev),
                    aside: `${pct1(s.rev / (view.rev || 1) * 100)} · running ${pct1(s.cum)}`, onClick: () => drill.open(s.code, s.name) }))} />
              </KpiPanel>
              <KpiPanel id="spread" title="Margin spread" context="points from the book rate" place={{ col: 8, span: 5, row: 1 }}
                label={`Each hospital's margin rate against the book rate of ${pct1(rate)}, in points`}
                drawer={{ table: siteTable(spread, "Highest rate first") }}>
                <RankBars signed negativeColor={LOSS} ariaLabel="Margin rate against the book rate, in points" color={GOOD} format={(v) => `${v.toFixed(0)} pts`}
                  rows={spread.map((s) => ({ key: s.code, label: s.name, value: s.rate - rate, valueLabel: signedPts(s.rate - rate), aside: `${pct1(s.rate)} on ${inr(s.rev)}` }))} />
              </KpiPanel>
            </>
          );
        }}
      </KpiBand>
      {drill.drawer}

      {kpi && <TableCard title="Every hospital and material" note="Sort, search and export below." kpiKey="revenue-per-location" columns={kpi.columns} type={type.type} byHospital={false} />}
    </KpiPage>
  );
}
