"use client";
// The KPI pages' parts (DESIGN.md "Two page shapes": a detail page that scrolls; v10 slices 4b–4c
// moved Inventory's 13 and Procurement's 9 onto them). One recipe for every page:
//
//   KpiPage      — KpiShell titled with the menu's name for the KPI (the registry's short name),
//                  the full name and the method behind the (i), "source · data as of" on the
//                  right, and the hospital and material-type chips in the strip;
//   useKpiAnswer — the page's one answer for the hospital chosen (and the type), a FetchState: a
//                  failure is a Notice with Try again, never zeros;
//   KpiBand      — a band of chart panels over that answer: their places in the skeleton colour
//                  while it loads, one notice in their place when it failed;
//   KpiPanel     — a ChartPanel that opens its own drawer: the exact figures, an exact table to
//                  take away, and the method;
//   FigureBody   — a headline panel's figure and the lines under it (a size larger on the hero);
//   useDrillDrawer — "what is inside this bar?": the top items of a slice, in a drawer (the
//                  floating hover panel's successor);
//   TableCard    — the paged KpiTable in a Card with its Head.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import KpiShell from "@/components/hcg/KpiShell";
import { ErrorState } from "@/components/hcg/Notice";
import type { ScopeFilters } from "@/components/hcg/ScopeStrip";
import { OpenPageLink } from "@/components/hcg/LandingShell";
import { SimulatedChip } from "@/components/hcg/SimulatedNotice";
import Link from "next/link";
import KpiTable from "@/components/portfolio/LazyKpiTable";
import { ExactTable, type ExactColumn } from "@/components/portfolio/executive/shared";
import { useRegion } from "@/context/RegionContext";
import { useFetchState, type FetchState } from "@/hooks/useFetchState";
import type { MaterialType } from "@/hooks/useMaterialType";
import { byKey, simulatedByPortfolio, type Col } from "@/lib/kpiRegistry";
import { fmt } from "@/lib/kpiFormat";
import { getSimulated } from "@/lib/simulatedKpi";
import { fetchDrill, type DrillBy, type DrillResult } from "@/lib/drilldown";
import { useWindows } from "@/lib/useWindows";
import { kpiSourceLine, type KpiSource } from "./kpiSource";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import DetailDrawer, { DrawerSection, KeyFigures, useDrawer, type DrawerKpi, type KeyFigure } from "./DetailDrawer";
import { ChartPanel, usePanelHero, type ChartPanelProps } from "./panel";
import { ChartBand, PanelNotice, PanelSkeleton, type Place } from "./onescreen";
import { Card, Head } from "./kit";

/** The region name the KPI endpoints take as Plant ("All Plants" for every hospital). */
export function usePlant(): string {
  return useRegion().selectedRegion?.name ?? "All Plants";
}

/** The page's one answer: `path` for the hospital chosen, with `params` (a type, a scope) when
 *  set. A new hospital or type asks again. A page the hospital does not cut (`hospital={false}`:
 *  the billing tables are network-wide) passes `byHospital: false` and sends no Plant. A null
 *  `path` asks nothing (a page with no such answer). */
export function useKpiAnswer<T>(path: string | null, params: Record<string, string | null | undefined> = {}, { byHospital = true }: { byHospital?: boolean } = {}): FetchState<T> {
  const plant = usePlant();
  const q = new URLSearchParams(byHospital ? { Plant: plant } : {});
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  return useFetchState<T>(path == null ? null : `${DASHBOARD_API_BASE_URL}${path}?${q.toString()}`);
}

/** Each hospital's name by its code (GET /meta/plants), for charts the KPI tables cut by plant
 *  code; a code is its own name until the list arrives. */
export function usePlantNames(): Record<string, string> {
  const list = useFetchState<{ plants?: { code: string; name: string }[] }>(`${DASHBOARD_API_BASE_URL}/meta/plants`);
  return useMemo(() => Object.fromEntries((list.data?.plants ?? []).map((p) => [p.code, p.name])), [list.data]);
}

/** A portfolio that has simulated KPIs. */
type SimPortfolio = "inventory" | "procurement" | "consumption" | "forecasting";

const PageName = createContext<string>("");

/** The page's name, for its drawers ("Stock Value · By category"). */
export const usePageName = () => useContext(PageName);

export type { KpiSource };

export function KpiPage({ kpiKey, title: named, about, source, type, filters, hospital = true, simulated, children }: {
  /** The registry key: the page's name is the menu's (its short name). */
  kpiKey?: string;
  /** The page's name when it is not a registry KPI (the forecasts: lib/appName SUB_PAGE_NAMES). */
  title?: string;
  /** How the figures are worked out, after the KPI's full name, behind the (i). */
  about: React.ReactNode;
  source: KpiSource;
  /** The material-type chip, when every figure and the table move with it. */
  type?: MaterialType;
  /** The page's other chips. */
  filters?: ScopeFilters;
  hospital?: boolean;
  simulated?: React.ReactNode;
  children: React.ReactNode;
}) {
  const kpi = kpiKey ? byKey(kpiKey) : undefined;
  const title = kpi?.short ?? named ?? kpiKey ?? "";
  const line = kpiSourceLine(source, useWindows());
  const strip: ScopeFilters | undefined = type || filters ? {
    ...filters,
    controls: [...(type ? [type.control] : []), ...(filters?.controls ?? [])],
    words: [...(type?.words ?? []), ...(filters?.words ?? [])],
    onReset: () => { type?.reset(); filters?.onReset?.(); },
  } : undefined;
  return (
    <PageName.Provider value={title}>
      <KpiShell title={title} source={line.source} asOf={line.asOf} filters={strip} hospital={hospital} simulated={simulated}
        about={<>{kpi && kpi.title !== title && <p className="font-semibold text-ink">{kpi.title}</p>}{about}</>}>
        {children}
      </KpiShell>
    </PageName.Provider>
  );
}

/** A band of panels over one answer. `places` are the panels' places, drawn in the skeleton
 *  colour while the answer loads. */
export function KpiBand<T>({ answer, what, ariaLabel, height, rows = 1, places, children }: {
  answer: FetchState<T>;
  /** What failed, in the notice: "the stock value". */
  what: string;
  ariaLabel: string;
  /** Each row's height, px. */
  height: number;
  rows?: number;
  places: Place[];
  children: (data: T) => React.ReactNode;
}) {
  let body: React.ReactNode;
  if (answer.status === "error") {
    body = (
      <PanelNotice place={{ col: 1, span: 12, row: 1, rows }} title={ariaLabel}>
        <ErrorState what={what} status={answer.error.status} message={answer.error.message} onRetry={answer.retry} />
      </PanelNotice>
    );
  } else if (answer.status === "loading") {
    body = places.map((p) => <PanelSkeleton key={`${p.row}-${p.col}`} place={p} />);
  } else {
    body = children(answer.data);
  }
  return <ChartBand ariaLabel={ariaLabel} height={height} rows={rows}>{body}</ChartBand>;
}

/** What a panel's drawer holds. */
export type PanelDrawer = {
  /** The drawer's title when it is not the panel's. */
  title?: string;
  kpi?: DrawerKpi;
  figures?: KeyFigure[];
  /** The exact table (ExactTable) or anything else that belongs under the figures. */
  table?: React.ReactNode;
  /** The method: what is counted, how, and what is left out. Puts an (i) on the panel. */
  about?: React.ReactNode;
  /** The page that shows this in full (a landing panel's drawer ends on it). */
  link?: { href: string; name: string };
  size?: "md" | "wide";
};

export function KpiPanel({ drawer, page, children, ...panel }: Omit<ChartPanelProps, "onOpen" | "onInfo"> & {
  drawer: PanelDrawer;
  /** The page's name, when the panel is not inside a KpiPage (a landing). */
  page?: string;
}) {
  const dr = useDrawer();
  const pageName = usePageName();
  const owner = page ?? pageName;
  const tabs = [
    {
      key: "detail", label: "Detail", render: () => (
        <>
          {drawer.figures && drawer.figures.length > 0 && <DrawerSection title="Key figures"><KeyFigures figures={drawer.figures} /></DrawerSection>}
          {drawer.table}
          {drawer.link && <OpenPageLink href={drawer.link.href} name={drawer.link.name} />}
        </>
      ),
    },
    ...(drawer.about ? [{ key: "method", label: "Method", render: () => <DrawerSection title="How it is worked out"><div className="space-y-2 text-body-sm text-ink-2 [text-wrap:pretty]">{drawer.about}</div></DrawerSection> }] : []),
  ];
  return (
    <>
      <ChartPanel {...panel} onOpen={() => dr.show("detail")} onInfo={drawer.about ? () => dr.show("method") : undefined}>{children}</ChartPanel>
      <DetailDrawer open={dr.open} onClose={dr.close} initialTab={dr.tab} eyebrow={owner ? `${owner} · ${panel.title}` : panel.title}
        title={drawer.title ?? panel.title} kpi={drawer.kpi} size={drawer.size} tabs={tabs} />
    </>
  );
}

/** An exact table in a drawer section, its CSV named after the page. */
export function DrawerTable<T>({ title, note, rows, rowKey, columns, caption }: {
  title: string;
  note?: React.ReactNode;
  rows: T[];
  rowKey: (r: T) => string;
  columns: ExactColumn<T>[];
  caption: string;
}) {
  const page = usePageName();
  return (
    <DrawerSection title={title} note={note}>
      <ExactTable rows={rows} rowKey={rowKey} columns={columns} caption={caption} page={page || undefined} />
    </DrawerSection>
  );
}

/** A headline panel's body: the figure, then a line or two under it. The screen's first figure (the
 *  hero panel) is set in figure-hero, the others in figure: size is its only emphasis. */
export function FigureBody({ value, lines = [], children }: { value: string; lines?: React.ReactNode[]; children?: React.ReactNode }) {
  const hero = usePanelHero();
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <p className={`${hero ? "text-figure-hero" : "text-figure"} text-ink tnum`}>{value}</p>
      {lines.length > 0 && (
        <ul className="space-y-0.5 text-body-sm text-sub tnum [text-wrap:pretty]">
          {lines.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      )}
      {children && <div className="mt-auto min-h-0">{children}</div>}
    </div>
  );
}

/** The paged, sortable table of every row, in a card: hospital and type from the page. */
export function TableCard({ title, note, about, kpiKey, endpoint, columns, type, csvNote, byHospital = true }: {
  title: string;
  note?: React.ReactNode;
  about?: React.ReactNode;
  kpiKey: string;
  /** The table's own route, when it is not the KPI's generic /table. */
  endpoint?: string;
  columns: Col[];
  /** The page's material type, when the table moves with it. */
  type?: string;
  csvNote?: string | null;
  /** False on a page the hospital does not cut: the table is network-wide. */
  byHospital?: boolean;
}) {
  const plant = usePlant();
  return (
    <Card>
      <Head label={title} note={note} about={about} />
      <KpiTable kpiKey={kpiKey} endpoint={endpoint} plant={byHospital ? plant : undefined} columns={columns} category={type || undefined} csvNote={csvNote} />
    </Card>
  );
}

/** What a bar holds, from GET /drill/top-items: the slice, its dimension and what to list. */
export type DrillSpec = {
  kpi: string;
  dim: string;
  by?: DrillBy;
  /** The column the items are ranked by (the chart's own measure). */
  measure?: string;
  /** The items' noun: "items", "vendors". */
  noun: string;
  /** The dimension's name in the drawer: "Category". */
  dimLabel: string;
  format: (v: number) => string;
  /** The page's material type, when the chart is cut by it. */
  type?: string;
};

type DrillAt = { slice: string; label: string };

/** "What is inside this bar?": `open(slice, label)` shows the top items of that slice in a drawer.
 *  `slice` is the raw value the backend groups by (a code, not its display name). */
export function useDrillDrawer(spec: DrillSpec): { open: (slice: string, label: string) => void; drawer: React.ReactNode } {
  const plant = usePlant();
  const page = usePageName();
  const [at, setAt] = useState<DrillAt | null>(null);
  const [shown, setShown] = useState(false);
  const [answer, setAnswer] = useState<{ data: DrillResult | null; error: string | null }>({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const { kpi, dim, by = "material", measure, type } = spec;

  useEffect(() => {
    if (!at) return;
    const ac = new AbortController();
    setAnswer({ data: null, error: null });
    fetchDrill({ kpi, dim, by, slice: at.slice, measure, plant, category: type || undefined, n: 10 }, ac.signal)
      .then((data) => { if (!ac.signal.aborted) setAnswer({ data, error: null }); })
      .catch((e: unknown) => { if (!ac.signal.aborted) setAnswer({ data: null, error: e instanceof Error ? e.message : "The request failed" }); });
    return () => ac.abort();
  }, [at, attempt, kpi, dim, by, measure, plant, type]);

  const open = useCallback((slice: string, label: string) => { setAt({ slice, label }); setShown(true); }, []);
  const d = answer.data;
  const columns: ExactColumn<DrillResult["items"][number]>[] = [
    { label: spec.noun.charAt(0).toUpperCase() + spec.noun.slice(1), value: (r) => r.name || r.key, text: true },
    { label: "Value", value: (r) => spec.format(r.value), raw: (r) => r.value, unit: "₹" },
    { label: "Share of the slice", value: (r) => `${r.share_pct.toFixed(1)}%`, raw: (r) => r.share_pct, unit: "%" },
  ];
  const drawer = at && (
    <DetailDrawer open={shown} onClose={() => setShown(false)} eyebrow={`${page ? `${page} · ` : ""}${spec.dimLabel}`} title={at.label}
      kpi={d ? { value: spec.format(d.slice_total), comparator: `${d.slice_share_pct.toFixed(1)}% of ${spec.format(d.grand_total)}` } : undefined}
      tabs={[{
        key: "inside", label: "Inside", render: () => answer.error ? (
          <ErrorState what={`the ${spec.noun} inside ${at.label}`} message={answer.error} onRetry={() => setAttempt((n) => n + 1)} />
        ) : !d ? (
          <div aria-hidden="true" className="space-y-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-8 rounded-control bg-skeleton motion-safe:animate-pulse" />)}</div>
        ) : (
          <DrawerSection title={`Top ${d.returned} ${spec.noun}`}
            note={`${d.count.toLocaleString("en-IN")} ${spec.noun} in all; these ${d.returned} are ${d.covered_pct.toFixed(1)}% of ${at.label}.`}>
            <ExactTable rows={d.items} rowKey={(r) => r.key} columns={columns} caption={`Top ${spec.noun} in ${at.label}`} page={page || undefined} />
          </DrawerSection>
        ),
      }]} />
  );
  return { open, drawer };
}

/** A landing's panels over one answer, in the one-screen grid: their places in the skeleton colour
 *  while it loads; when it failed, the largest place says so with Try again and the others say they
 *  come with it, so the other answers' panels keep drawing. */
export function AnswerPlaces<T>({ answer, what, places, children }: {
  answer: FetchState<T>;
  what: string;
  /** Each panel's place and title (the notice is titled as its panel). */
  places: { place: Place; title: string }[];
  children: (data: T) => React.ReactNode;
}) {
  if (answer.status === "ready") return <>{children(answer.data)}</>;
  // The notice with Try again goes in the largest place, where it has room to be read whole.
  const area = (p: Place) => p.span * (p.rows ?? 1);
  const main = places.reduce((best, p, i) => (area(p.place) > area(places[best].place) ? i : best), 0);
  return (
    <>
      {places.map(({ place, title }, i) => answer.status !== "error" ? <PanelSkeleton key={title} place={place} /> : (
        <PanelNotice key={title} place={place} title={title}>
          {i === main
            ? <ErrorState what={what} status={answer.error.status} message={answer.error.message} onRetry={answer.retry} />
            : <p className="text-body-sm text-sub [text-wrap:pretty]">Not loaded: it comes in one answer with {places[main].title}. Try again there.</p>}
        </PanelNotice>
      ))}
    </>
  );
}

/** A landing's simulated KPIs in one panel (DESIGN.md "Badges and notes"): each with the Simulated
 *  chip, its modelled headline at full colour, what is real and what is modelled, and its page. */
export function SimulatedPanel({ portfolio, place, page }: { portfolio: SimPortfolio; place: Place; page: string }) {
  const sims = simulatedByPortfolio(portfolio).flatMap((m) => {
    const b = getSimulated(m.key);
    return b ? [{ meta: m, b }] : [];
  });
  if (!sims.length) return null;
  const title = sims.length === 1 ? sims[0].meta.short : "Simulated KPIs";
  return (
    <KpiPanel id="simulated" interactive page={page} title={title} place={place}
      label={`Simulated: ${sims.map((s) => `${s.meta.title} ${fmt(s.b.headline.value, s.b.headline.kind)}`).join("; ")}`}
      drawer={{
        title: sims.length === 1 ? sims[0].meta.title : "Simulated KPIs",
        figures: sims.flatMap((s) => [s.b.headline, ...s.b.summary].map((c) => ({ label: `${sims.length > 1 ? `${s.meta.short}: ` : ""}${c.label}`, value: fmt(c.value, c.kind) }))),
        table: sims.map((s) => (
          <DrawerSection key={s.meta.key} title={`${s.meta.title}: what is real`} note={`Needs ${s.meta.requires.toLowerCase()}.`}>
            <p className="text-body-sm text-ink-2">Real: {s.b.basis.real}. Modelled: {s.b.basis.modelled}.</p>
          </DrawerSection>
        )),
        // One KPI: its page is the drawer's last step, as on every other panel (the face does not
        // name it a second time under the panel's own title).
        link: sims.length === 1 ? { href: `/kpi/${sims[0].meta.key}`, name: sims[0].meta.short } : undefined,
      }}>
      {sims.length === 1 ? (
        // Say it once: the panel's title names the KPI, so the face is the chip and the modelled
        // headline; what is real and what is modelled is in the drawer.
        <div className="flex h-full min-w-0 flex-col items-start gap-2">
          <SimulatedChip />
          <p className="w-full min-w-0 truncate text-meta text-sub">
            <span className="text-figure text-ink tnum">{fmt(sims[0].b.headline.value, sims[0].b.headline.kind)}</span>{" "}
            {sims[0].b.headline.label}
          </p>
        </div>
      ) : (
        <ul className="flex h-full flex-col gap-2 overflow-hidden">
          {sims.map((s) => (
            <li key={s.meta.key} className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <SimulatedChip />
                <Link href={`/kpi/${s.meta.key}`} className="truncate text-body-sm font-semibold text-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" title={s.meta.title}>{s.meta.short}</Link>
              </div>
              <p className="mt-0.5 truncate text-body-sm text-sub">
                <span className="text-section text-ink tnum">{fmt(s.b.headline.value, s.b.headline.kind)}</span>{" "}
                {s.b.headline.label}
              </p>
            </li>
          ))}
        </ul>
      )}
    </KpiPanel>
  );
}
