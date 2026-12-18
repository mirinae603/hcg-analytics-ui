"use client";
// One item's own forecast, on the Demand and Cash-Flow pages: pick an item of the hospital's
// forecast catalogue (the first one to start), then its months, what happened in ink and the
// forecast in coral, dashed beyond today, with next month's figure and range and each month ahead
// (and, for money, the running total). One answer per item: GET <endpoint>?Plant&Material.
import React, { useEffect, useMemo, useState } from "react";
import { EmptyState, ErrorState } from "@/components/hcg/Notice";
import { KeyFigures } from "@/components/portfolio/ledger/DetailDrawer";
import { ForecastLine } from "@/components/portfolio/ledger/forecast";
import { Card, Head } from "@/components/portfolio/ledger/kit";
import { usePlant } from "@/components/portfolio/ledger/kpipage";
import { useFetchState } from "@/hooks/useFetchState";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import ItemPicker, { useCatalogue, type CatalogueItem } from "./ItemPicker";
import { aheadWithTotal, itemPoints, type ItemRow } from "./shared";

export default function ItemForecast({ title, note, endpoint, format, unit, runningTotal = false }: {
  title: string;
  note: string;
  /** "/forecast/sales-forecast". */
  endpoint: string;
  format: (v: number) => string;
  /** The figure's unit after next month's value: "units next month". */
  unit: string;
  /** Show each month ahead's running total (a budget). */
  runningTotal?: boolean;
}) {
  const plant = usePlant();
  const catalogue = useCatalogue(plant);
  const [item, setItem] = useState<CatalogueItem | null>(null);
  // The first item of a new hospital's catalogue, as the page opens.
  useEffect(() => { setItem(catalogue.data?.[0] ?? null); }, [catalogue.data]);
  const rows = useFetchState<ItemRow[]>(item ? `${DASHBOARD_API_BASE_URL}${endpoint}?${new URLSearchParams({ Plant: plant, Material: item.Material })}` : null);
  const points = useMemo(() => itemPoints(Array.isArray(rows.data) ? rows.data : []), [rows.data]);
  const ahead = aheadWithTotal(points);
  const next = ahead[0];

  let body: React.ReactNode;
  if (catalogue.status === "error") body = <ErrorState what="the item list" status={catalogue.error.status} message={catalogue.error.message} onRetry={catalogue.retry} />;
  else if (!item) body = catalogue.status === "loading" ? <div aria-hidden="true" className="h-[296px] rounded-card bg-skeleton motion-safe:animate-pulse" /> : <EmptyState title="No items are forecast for this hospital" />;
  else if (rows.status === "error") body = <ErrorState what={`the forecast for ${item["Material Description"]}`} status={rows.error.status} message={rows.error.message} onRetry={rows.retry} />;
  else if (rows.status === "loading") body = <div aria-hidden="true" className="h-[296px] rounded-card bg-skeleton motion-safe:animate-pulse" />;
  else if (!points.length) body = <EmptyState title="No forecast for this item" />;
  else body = (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-8"><ForecastLine ariaLabel={`${item["Material Description"]}, month by month`} format={format} points={points} height={260} /></div>
      <div className="min-w-0 lg:col-span-4">
        <KeyFigures figures={[
          { label: "Next month", value: next ? format(next.forecast as number) : "—", note: next && next.lower != null && next.upper != null ? `${unit} · range ${format(next.lower)}–${format(next.upper)}` : unit },
          ...ahead.map((m) => ({ label: m.label, value: format(m.forecast as number), note: runningTotal ? `${format(m.cumulative)} by then` : undefined })),
          ...(runningTotal && ahead.length ? [{ label: `${ahead.length}-month total`, value: format(ahead[ahead.length - 1].cumulative) }] : []),
        ]} />
      </div>
    </div>
  );

  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Head label={title} note={note} />
        {catalogue.data?.length ? <ItemPicker label="Item" items={catalogue.data} value={item} onChange={setItem} /> : null}
      </div>
      <div className="mt-4">{body}</div>
    </Card>
  );
}
