"use client";
// Consumables · department consumption — the consumables (material codes starting
// with 3, HCG's own series rule) issued to each department's cost centre, per hospital.
// Its own API (/portfolio/consumption/consumables/*): the page's other department cards read
// kpi_consumption_by_department, which has no material column and so cannot be cut to
// consumables. Clicking a department opens the consumables it was issued.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import KpiTable from "@/components/portfolio/LazyKpiTable";
import { TbFirstAidKit } from "react-icons/tb";
import type { Col } from "@/lib/kpiRegistry";
import { countAbbr, inr, num, pct } from "@/lib/kpiFormat";
import Badge from "@/components/hcg/Badge";
import { EmptyState, ErrorState } from "@/components/hcg/Notice";
import { MonthCombo } from "@/components/portfolio/ledger/charts";
import { KeyFigures } from "@/components/portfolio/ledger/DetailDrawer";
import { Card, Head } from "@/components/portfolio/ledger/kit";
import { CONSUMABLES } from "@/components/portfolio/analyticsColors";
import { useFetchState } from "@/hooks/useFetchState";
import { inrAbbr } from "@/lib/money";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { SlideOver } from "../formulary/parts";


/** The consumables answers (overview, departments, a department's items); the Consumption landing
 *  reads the overview too. */
export const CONSUMABLES_API = "/portfolio/consumption/consumables";
const API = CONSUMABLES_API;

export type ConsumablesMonth = { key: string; label: string; cost: number; qty: number };
export type ConsumablesOverview = {
  totals: { cost: number; qty: number; items: number; departments: number; hospitals: number };
  months: ConsumablesMonth[];
  scope: { plant: string | null; hospital: string | null };
  names_pending: boolean;
  note: string;
};
type DeptRow = { cost_ctr: string; department_name: string; plant: string; hospital: string; cost: number; qty: number; items: number; share_pct: number; top_item_desc: string | null };

const DEPT_COLS: Col[] = [
  { field: "cost_ctr", label: "Cost centre" },
  { field: "department_name", label: "Department" },
  { field: "hospital", label: "Hospital" },
  { field: "cost", label: "Consumables cost", kind: "inr" },
  { field: "share_pct", label: "Share of total", kind: "pct2" },
  { field: "qty", label: "Qty issued", kind: "num" },
  { field: "items", label: "Items", kind: "num" },
  { field: "top_item_desc", label: "Biggest item" },
];

const ITEM_COLS: Col[] = [
  { field: "material_desc", label: "Consumable" },
  { field: "material", label: "Material" },
  { field: "uom", label: "Unit of measure" },
  { field: "cost", label: "Cost", kind: "inr" },
  { field: "share_pct", label: "Share of department", kind: "pct2" },
  { field: "qty", label: "Qty issued", kind: "num" },
  { field: "months", label: "Months issued", kind: "num" },
];

/** The consumables' months: cost each month in the consumables hue, the average as a dashed line. */
function MonthStrip({ months }: { months: ConsumablesMonth[] }) {
  if (!months.length) return <EmptyState title="No months of consumption are loaded yet" />;
  const avg = months.reduce((s, m) => s + m.cost, 0) / months.length;
  return (
    <MonthCombo ariaLabel="Consumables cost by month" format={inrAbbr} height={180}
      target={{ value: avg, label: `Average ${inrAbbr(avg)} a month`, axis: "bars" }}
      series={[{ key: "cost", label: "Consumables cost", color: CONSUMABLES }]}
      months={months.map((m) => ({ key: m.key, label: m.label, values: { cost: m.cost }, detail: `${countAbbr(m.qty)} units` }))} />
  );
}

export default function ConsumablesDepartments({ region }: { region: string }) {
  const answer = useFetchState<ConsumablesOverview>(`${DASHBOARD_API_BASE_URL}${API}/overview?Plant=${encodeURIComponent(region)}`);
  const data = answer.data;

  const [dept, setDept] = useState<DeptRow | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // A department belongs to one hospital: switching hospital closes its panel.
  useEffect(() => { setOpen(false); }, [region]);

  // While HCG's department names are pending the name IS the code, so that column is hidden.
  const namesPending = data?.names_pending ?? true;
  const deptCols = useMemo(() => (namesPending ? DEPT_COLS.filter((c) => c.field !== "department_name") : DEPT_COLS), [namesPending]);

  const t = data?.totals;
  const deptTitle = (r: DeptRow) => (r.department_name && r.department_name !== r.cost_ctr ? r.department_name : `Cost centre ${r.cost_ctr}`);

  return (
    <Card>
      <Head label={<span className="inline-flex items-center gap-2"><TbFirstAidKit size={17} aria-hidden="true" className="text-sub" />Consumables · department consumption</span>}
        note={data?.note ?? "Consumables (HCG 3-series) issued to each department's cost centre."}
        badge={data?.names_pending ? <Badge>cost-centre codes · no department names in the data</Badge> : undefined} />

      {answer.status === "error" ? (
        <ErrorState what="the consumables figures" status={answer.error.status} message={answer.error.message} onRetry={answer.retry} />
      ) : !data || !t ? (
        <div aria-hidden="true" className="h-[180px] rounded-card bg-skeleton motion-safe:animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <KeyFigures figures={[
              { label: "Consumables cost", value: inrAbbr(t.cost), note: `${countAbbr(t.qty)} units issued`, color: CONSUMABLES },
              { label: "Departments", value: countAbbr(t.departments), note: "cost centres issued to" },
              { label: "Consumable items", value: countAbbr(t.items), note: "distinct materials" },
              { label: "Hospitals", value: countAbbr(t.hospitals), note: data.scope?.hospital ?? "all hospitals" },
            ]} />
          </div>
          <div className="lg:col-span-7">{t.cost === 0
            ? <EmptyState title="No consumables were issued to a department here in this period" />
            : <MonthStrip months={data.months} />}</div>
        </div>
      )}

      <div className="mt-6">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-body-sm font-semibold text-ink">Departments by consumables cost</h3>
          <span className="text-meta text-sub">Open a department to see the consumables it was issued.</span>
        </div>
        <KpiTable kpiKey="consumables-departments" endpoint={`${API}/departments`} plant={region} columns={deptCols}
          onRowClick={(r: DeptRow) => { setDept(r); setOpen(true); }} />
      </div>

      <SlideOver open={open} onClose={close} eyebrow="Consumables issued to this department"
        title={dept ? deptTitle(dept) : ""}
        sub={dept ? `${dept.hospital || dept.plant} · ${inr(dept.cost)} · ${num(dept.items)} consumables · ${pct(dept.share_pct)} of the consumables total` : undefined}>
        {dept && (
          // The department's own plant code, not the page's region: exact even under All Hospitals.
          <KpiTable key={`${dept.plant}|${dept.cost_ctr}`} kpiKey="consumables-dept-items"
            endpoint={`${API}/items`} plant={dept.plant} columns={ITEM_COLS} extraParams={{ CostCentre: dept.cost_ctr }} />
        )}
      </SlideOver>
    </Card>
  );
}
