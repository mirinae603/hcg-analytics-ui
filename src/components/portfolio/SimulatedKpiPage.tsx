"use client";
// A simulated KPI's page (v10 slice 4d): the five scope items whose source data HCG has not shared
// yet (holding cost, vendor SLA, reorder accuracy, return rate, seasonal forecast) drawn as a full
// KPI page on representative simulated data (lib/simulatedKpi: seeded, anchored to real dimension
// lists). KpiShell with the one SimulatedNotice (what is real, what is modelled, and the data it
// waits for), ledger charts, and the representative rows. Every figure on the page is simulated and
// the notice at its top says so once, so no panel repeats the Simulated chip (DESIGN.md "The Say It
// Once Rule"; the landings' simulated panel, among real ones, keeps it). Not in the menu; the
// landings' simulated panel opens it.
import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import KpiShell from "@/components/hcg/KpiShell";
import Notice from "@/components/hcg/Notice";
import { CfgChart } from "@/components/portfolio/ledger/cfgChart";
import { ExactTable } from "@/components/portfolio/executive/shared";
import { Card, Head } from "@/components/portfolio/ledger/kit";
import { DrawerTable, FigureBody, KpiPanel } from "@/components/portfolio/ledger/kpipage";
import { ChartBand } from "@/components/portfolio/ledger/onescreen";
import { simKpiByKey } from "@/lib/kpiRegistry";
import { fmt } from "@/lib/kpiFormat";
import { getSimulated } from "@/lib/simulatedKpi";

/** The figures the first row shows: the headline and up to three more. */
const FIGURES = 4;

export default function SimulatedKpiPage({ kpiKey }: { kpiKey: string }) {
  const meta = simKpiByKey(kpiKey);
  const bundle = getSimulated(kpiKey);
  if (!meta || !bundle) return notFound();
  const title = meta.title;
  const g = bundle.headline;
  const cards = [g, ...bundle.summary].slice(0, FIGURES);
  const span = 12 / cards.length;
  const isText = (k?: string) => !k || k === "text";

  return (
    <KpiShell title={title} hospital={false}
      about={<><p>{meta.why}.</p><p className="mt-2">Goes live with: {meta.requires.toLowerCase()}.</p></>}
      simulated={<>
        <p><span className="font-semibold text-ink">Real:</span> {bundle.basis.real}</p>
        <p className="mt-1"><span className="font-semibold text-ink">Modelled:</span> {bundle.basis.modelled}</p>
        <p className="mt-1"><span className="font-semibold text-ink">Goes live with:</span> {meta.requires}</p>
      </>}>
      {meta.realHref && (
        <Notice kind="info" title="Real data has landed for this measure">
          {meta.realNote} The figures below are the original preview and do not match the live ones.{" "}
          <Link href={meta.realHref} className="font-semibold text-ink underline underline-offset-2">Open {meta.realLabel}</Link>
        </Notice>
      )}

      <ChartBand ariaLabel={`${title}: simulated figures`} height={170}>
        {cards.map((c, i) => (
          <KpiPanel key={c.label} id={`figure-${i}`} hero={i === 0} page={title} title={c.label} place={{ col: 1 + i * span, span, row: 1 }}
            label={`Simulated: ${c.label} ${fmt(c.value, c.kind)}`}
            drawer={{ figures: [{ label: c.label, value: fmt(c.value, c.kind), note: "simulated" }] }}>
            <FigureBody value={fmt(c.value, c.kind)} lines={i === 0 && g.deltaPct != null ? [`${g.deltaPct >= 0 ? "+" : "−"}${Math.abs(g.deltaPct)}% on the month before`] : []} />
          </KpiPanel>
        ))}
      </ChartBand>

      <ChartBand ariaLabel={`${title}: the simulated chart and what it shows`} height={320}>
        <KpiPanel id="chart" interactive={bundle.chartCfg.type !== "line"} page={title} title={bundle.chartCfg.series.map((s) => s.label).join(" and ")}
          place={{ col: 1, span: 8, row: 1 }} label={`Simulated chart of ${title}`}
          drawer={{ table: <DrawerTable title="The chart's figures" rows={bundle.chartData} rowKey={(r) => String(r[bundle.chartCfg.x])} caption={`${title}, simulated`}
            columns={[
              { label: bundle.chartCfg.x.replace(/_/g, " "), value: (r) => String(r[bundle.chartCfg.x] ?? "—"), text: true },
              ...bundle.chartCfg.series.map((s) => ({ label: s.label, value: (r: Record<string, unknown>) => fmt(r[s.field], bundle.chartCfg.valueKind), raw: (r: Record<string, unknown>) => Number(r[s.field]) })),
            ]} /> }}>
          <CfgChart cfg={bundle.chartCfg} rows={bundle.chartData} ariaLabel={`${title}, simulated`} />
        </KpiPanel>
        <KpiPanel id="insight" page={title} title="What it would show" place={{ col: 9, span: 4, row: 1 }} label={`What ${title} would show: ${bundle.insight}`}
          drawer={{ figures: [{ label: g.label, value: fmt(g.value, g.kind), note: "simulated" }], about: <p>{meta.why}.</p> }}>
          <p className="text-body text-ink-2 [text-wrap:pretty]">{bundle.insight}</p>
        </KpiPanel>
      </ChartBand>

      <Card className="min-w-0">
        <Head label="Detail records" />
        <ExactTable rows={bundle.table.rows} rowKey={(r) => JSON.stringify(r)} caption={`${title}, simulated rows`} page={title}
          columns={bundle.table.columns.map((c) => isText(c.kind)
            ? { label: c.label, value: (r: Record<string, unknown>) => String(r[c.key] ?? "—"), text: true }
            : { label: c.label, value: (r: Record<string, unknown>) => fmt(Number(r[c.key] ?? 0), c.kind), raw: (r: Record<string, unknown>) => Number(r[c.key] ?? 0) })} />
      </Card>
    </KpiShell>
  );
}
