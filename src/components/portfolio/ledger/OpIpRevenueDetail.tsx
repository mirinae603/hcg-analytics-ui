"use client";
// OP / IP Revenue Contribution: inpatient against outpatient (KpiPage, v10 slice 4d). The weight
// is said once (the hero: inpatient bills many times what outpatient does); the rest of the page
// puts both channels on one margin-rate axis, where they are the same size, to ask whether the
// small channel earns as well and whether either drifts.
//   band 1  billed revenue, split by channel (hero) · each month's margin rate by channel, from 0,
//           with the book rate
//   band 2  each month's billed revenue, stacked by channel · the gap between the two rates
// then the patient type × month table. Answer: GET /kpi/op-ip-revenue/table (every row: the
// billing extract's complete patient-type split, network-wide, so no hospital chip). Margin is
// never netted against internal cost.
import React, { useMemo } from "react";
import { TbReceipt } from "react-icons/tb";
import { RankBars } from "@/components/portfolio/ledger/bars";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { IP, OP } from "@/components/portfolio/analyticsColors";
import { DrawerTable, FigureBody, KpiBand, KpiPage, KpiPanel, TableCard, useKpiAnswer } from "@/components/portfolio/ledger/kpipage";
import { rupeesExact } from "@/components/portfolio/ledger/format";
import { IP_COL, OP_COL } from "@/components/portfolio/margin/shared";
import { byKey } from "@/lib/kpiRegistry";
import { inr } from "@/lib/kpiFormat";
import { BILLING, pct1, signedPts } from "@/components/portfolio/procurement/consumption";
import { channelsOf, type ChannelRow } from "./billing";


/** Every row the extract holds is a dozen or so (patient type × month). */
const PAGE_SIZE = "50";

export default function OpIpRevenueDetail() {
  const answer = useKpiAnswer<{ data?: ChannelRow[] }>("/kpi/op-ip-revenue/table", { page: "0", page_size: PAGE_SIZE }, { byHospital: false });
  const kpi = byKey("op-ip-revenue");
  const M = useMemo(() => channelsOf(answer.data?.data ?? []), [answer.data]);

  const about = (
    <>
      <p>Billed revenue by patient type (inpatient, outpatient) and month: the complete split the billing extract carries. The margin rate is (revenue − cost) ÷ revenue; the book rate is both channels together.</p>
      <p className="mt-2">The rate axis starts at 0 and is never zoomed, so a near-flat rate reads as near-flat. The extract has no material, hospital or category cut.</p>
    </>
  );
  const monthTable = (
    <DrawerTable title="Each month, each channel" rows={M.rows} rowKey={(r) => r.month} caption="Billed revenue and margin rate by channel and month"
      columns={[
        { label: "Month", value: (r) => r.label, text: true },
        { label: "Inpatient revenue", value: (r) => rupeesExact(r.ipr), raw: (r) => r.ipr, unit: "₹" },
        { label: "Inpatient rate", value: (r) => (r.ipRate != null ? pct1(r.ipRate) : "—"), raw: (r) => r.ipRate, unit: "%" },
        { label: "Outpatient revenue", value: (r) => rupeesExact(r.opr), raw: (r) => r.opr, unit: "₹" },
        { label: "Outpatient rate", value: (r) => (r.opRate != null ? pct1(r.opRate) : "—"), raw: (r) => r.opRate, unit: "%" },
        { label: "Gap", value: (r) => (r.gap != null ? signedPts(r.gap) : "—"), raw: (r) => r.gap, unit: "pts" },
      ]} />
  );

  return (
    <KpiPage kpiKey="op-ip-revenue" source={BILLING} hospital={false} about={about}>
      <KpiBand answer={answer} what="the inpatient and outpatient revenue" ariaLabel="Billed revenue by channel, and each channel's margin rate" height={320}
        places={[{ col: 1, span: 4, row: 1 }, { col: 5, span: 8, row: 1 }]}>
        {() => (
          <>
            <KpiPanel id="weight" hero icon={TbReceipt} title="Billed revenue" context={`${M.rows.length} months`} place={{ col: 1, span: 4, row: 1 }}
              label={`Billed revenue ${inr(M.tot)}: inpatient ${inr(M.IPR)} (${pct1(M.ipShare)}), outpatient ${inr(M.OPR)} (${pct1(M.opShare)})`}
              drawer={{ figures: [
                { label: "Billed revenue", value: rupeesExact(M.tot) },
                { label: "Inpatient", value: rupeesExact(M.IPR), note: `${pct1(M.ipShare)} · margin rate ${pct1(M.ipRate)}`, color: IP_COL },
                { label: "Outpatient", value: rupeesExact(M.OPR), note: `${pct1(M.opShare)} · margin rate ${pct1(M.opRate)}`, color: OP_COL },
                { label: "Book rate", value: pct1(M.bookRate) },
              ], about }}>
              <FigureBody value={inr(M.tot)} lines={[
                `inpatient ${inr(M.IPR)} · ${pct1(M.ipShare)}`,
                `outpatient ${inr(M.OPR)} · ${pct1(M.opShare)}`,
                `inpatient bills ${(M.IPR / (M.OPR || 1)).toFixed(1)}× outpatient`,
              ]} />
            </KpiPanel>
            <KpiPanel id="rates" title="Margin rate by channel" context={`IP ${pct1(M.ipRate)} · OP ${pct1(M.opRate)}`} place={{ col: 5, span: 8, row: 1 }}
              label={`Each month's margin rate, inpatient and outpatient, against the book rate of ${pct1(M.bookRate)}`}
              drawer={{ size: "wide", table: monthTable, about }}>
              <MonthCombo layout="group" ariaLabel="Margin rate by channel and month" format={(v) => `${v.toFixed(0)}%`}
                series={[{ key: "ip", label: "Inpatient", color: IP_COL }, { key: "op", label: "Outpatient", color: OP_COL }]}
                months={M.rows.map((r) => ({ key: r.month, label: r.label, values: { ip: r.ipRate, op: r.opRate } }))} />
            </KpiPanel>
          </>
        )}
      </KpiBand>

      <KpiBand answer={answer} what="the monthly revenue" ariaLabel="Monthly billed revenue by channel, and the quality gap" height={320}
        places={[{ col: 1, span: 7, row: 1 }, { col: 8, span: 5, row: 1 }]}>
        {() => (
          <>
            <KpiPanel id="stack" title="Billed revenue each month" context="IP + OP = the month" place={{ col: 1, span: 7, row: 1 }}
              label="Billed revenue each month, inpatient and outpatient stacked"
              drawer={{ size: "wide", table: monthTable }}>
              <MonthCombo ariaLabel="Billed revenue each month by channel" format={inr}
                series={[{ key: "ip", label: "Inpatient", color: IP_COL }, { key: "op", label: "Outpatient", color: OP_COL }]}
                months={M.rows.map((r) => ({ key: r.month, label: r.label, values: { ip: r.ipr, op: r.opr },
                  detail: `total ${inr(r.ipr + r.opr)} · inpatient ${pct1((r.ipr / ((r.ipr + r.opr) || 1)) * 100)}` }))} />
            </KpiPanel>
            <KpiPanel id="gap" title="The quality gap" context="IP rate − OP rate, pts" place={{ col: 8, span: 5, row: 1 }}
              label="Each month, the inpatient margin rate minus the outpatient rate, in points; above zero inpatient earns better"
              drawer={{ table: monthTable }}>
              <RankBars signed negativeColor={OP} ariaLabel="Inpatient rate minus outpatient rate, by month" color={IP} format={(v) => `${v.toFixed(0)} pts`}
                rows={M.rows.filter((r) => r.gap != null).map((r) => ({ key: r.month, label: r.label, value: r.gap, valueLabel: signedPts(r.gap as number),
                  aside: `${pct1(r.ipRate as number)} vs ${pct1(r.opRate as number)}` }))} />
            </KpiPanel>
          </>
        )}
      </KpiBand>

      {kpi && <TableCard title="Patient type and month" note="The complete split the billing extract carries. Sort and export below." kpiKey="op-ip-revenue" columns={kpi.columns} byHospital={false} />}
    </KpiPage>
  );
}
