"use client";
// IP & OP Revenue — ONE static page with in-page tabs (Overview | Items | Molecule margin), framed
// like the Formulary page: one slim bar with the title and the tabs, one strip of filters, then
// the content. The Overview fills exactly one desktop screen with charts; Items and Molecule
// margin (HCG's new list #4: revenue, cost and margin per molecule, with its brands) scroll under
// the same bar and strip. The active tab lives in `?view=` and is synced with
// history.replaceState (lib/urlState replaceUrl; no useSearchParams, which needs a Suspense
// boundary under static export).
//
// HCG's ask (OPD and IP revenue, margin and margin % by formulary bucket, unit and month) on its
// sheet's method: revenue = total MRP of the HIS pharmacy sales lines, margin = MRP − cost,
// margin % = margin ÷ MRP. The older Dec–May page (/revenueMargin) stays as the history.
//
// The filters are the dashboards' shared ones (lib/dashboardFilters), all of them applied on every
// tab; their options come from GET /revenue/meta, so the Unit filter offers only the units with
// sales. They live in the address bar beside ?view= (a link opens the page on them: the Executive
// overview's drill links carry ?month=&type=&segment=); a link's month the sales do not hold
// falls back to the latest. The Value ↔ Quantity switch is the strip's (the global basis) (volume views
// count units sold; money stays rupees).
import React, { useEffect, useState } from "react";
import { useAiPageContext } from "@/context/AiChatContext";
import { useBasis } from "@/context/BasisContext";
import { DashboardUnitsProvider } from "@/context/DashboardUnitsContext";
import { useDashboardFilters } from "@/hooks/useDashboardFilters";
import { useSamePageLinks } from "@/hooks/useSamePageLinks";
import { Skeleton } from "@/components/portfolio/ledger/kit";
import { OneScreenShell } from "@/components/portfolio/ledger/onescreen";
import { PageBar } from "@/components/portfolio/ledger/pagebar";
import { LinkButton } from "@/components/portfolio/ledger/panel";
import { dayLabel } from "@/components/portfolio/ledger/format";
import Notice, { ErrorState } from "@/components/hcg/Notice";
import { unpublishedLine } from "@/components/hcg/notice";
import { loadErrorOf } from "@/components/portfolio/formulary/api";
import { PAGE_NAMES } from "@/lib/appName";
import { revenueApplies } from "@/lib/filterApplicability";
import {
  EMPTY_FILTERS, aiListFilters, isOneUnit, monthsWords, shownFilters, shownMonths, unitsParam, whereWords, writeFilters,
} from "@/lib/dashboardFilters";
import { replaceUrl } from "@/lib/urlState";
import FilterBar from "./FilterBar";
import Overview, { OverviewSkeleton } from "./Overview";
import Items from "./Items";
import Molecules from "./Molecules";
import {
  VIEWS, filterParams, getRevenueMeta, optionsOf, overviewQuery, readView, useRevenueOverview,
  type Filters, type LoadError, type RevenueMeta, type View,
} from "./api";
import { EXACT_RUPEES_NOTE } from "@/lib/money";

const TITLE = PAGE_NAMES.revenue;
const ABOUT = `Pharmacy sales at MRP (revenue), their cost and the margin between, for inpatients and outpatients: HIS IP + OP sales lines, drugs and consumables, in HCG's formulary buckets from each month's Item Master. Margin = MRP − cost; margin % = margin ÷ MRP. ${EXACT_RUPEES_NOTE}`;

/** The Notice a failed overview shows, by what failed (hcg/notice statusNotice gives the words of
 *  the rest). A filter the server refuses (400) can be put back to the latest month from the
 *  Notice itself; the server's reason is kept for the data team under Details. */
function failure(e: LoadError, onRetry: () => void, onLatest: (() => void) | null, lastPublished: string | null): React.ReactNode {
  if (e.status === 503) {
    return <Notice kind="unpublished" title="Revenue by item hasn't been published yet" details={e.message}>{unpublishedLine(lastPublished)}</Notice>;
  }
  if (e.status === 404) {
    return <Notice kind="empty" title="This hospital isn't in the sales data" details={e.message}>Pick another unit, or all units, in the Unit filter.</Notice>;
  }
  if (e.status === 400) {
    return (
      <Notice kind="error" title="That selection can't be shown" details={e.message}>
        {onLatest ? <span className="mt-1 inline-block"><LinkButton onClick={onLatest}>Show the latest month</LinkButton></span> : "Change the filters above and the page asks again."}
      </Notice>
    );
  }
  return <ErrorState what="revenue and margin" status={e.status} message={e.message} onRetry={onRetry} />;
}

export default function RevenuePage() {
  const { basis } = useBasis();
  // The tab the URL or a click asked for: undefined until the URL has been read (in an effect,
  // never during render: on a client navigation INTO this page Next writes the new URL after
  // render), null when none was asked for (the page then opens on the Overview).
  const [picked, setPicked] = useState<View | null | undefined>(undefined);
  const [meta, setMeta] = useState<RevenueMeta | null>(null);
  const [metaErr, setMetaErr] = useState<LoadError | null>(null);
  // Try again on a failed meta asks once more.
  const [metaAttempt, setMetaAttempt] = useState(0);
  const { filters, setFilters, takeLink, units } = useDashboardFilters<Filters>(EMPTY_FILTERS);

  useEffect(() => {
    let dead = false;
    setMetaErr(null);
    getRevenueMeta()
      .then((m) => { if (!dead) setMeta(m); })
      .catch((e) => { if (!dead) setMetaErr(loadErrorOf(e)); });
    return () => { dead = true; };
  }, [metaAttempt]);

  const options = meta ? optionsOf(meta) : null;
  const applies = revenueApplies();
  // The filters as the page applies them: fitted to the meta's options, the months resolved.
  const shown = options ? shownFilters(filters, options, applies) : null;
  const plant = shown ? unitsParam(shown.units) : "ALL";

  // The first request waits for the URL and the options, so a linked page asks for its
  // selection, not the default.
  const params = { Plant: plant, ...(shown ? filterParams(shown) : {}) };
  const q = useRevenueOverview(params, picked !== undefined && !!shown);
  const query = overviewQuery(params);
  const d = q.data;

  // The tab and the filters a link asked for (the page's own stay for what it does not name).
  const follow = (search: string) => {
    setPicked(readView(search));
    takeLink(search);
  };
  useEffect(() => { follow(window.location.search); }, []);
  // Links to this same page while it is open (the menu's Items entry, a drill link carrying a
  // month), and back/forward.
  useSamePageLinks(follow);

  // Keep ?view= and the filters in step with the page. Until the months are known the filters a
  // link brought stay as they came.
  const latest = meta?.latest ?? null;
  useEffect(() => {
    if (picked === undefined) return;
    const url = new URL(window.location.href);
    if (picked == null) url.searchParams.delete("view"); else url.searchParams.set("view", picked);
    if (meta) writeFilters(url, filters, { latest });
    replaceUrl(url);
  }, [picked, meta, latest, filters]);

  const view: View | null = picked === undefined ? null : picked ?? "overview";
  const tab: View = view ?? "overview";

  // Tell the AI Analyst what is on screen (tab, months, hospitals, filters), so a question asked
  // from here is read against it. A soft hint the user can remove from the chat. A hook: it
  // runs before anything below decides what to render.
  const months = shown && meta ? shownMonths(shown, meta.months) : [];
  // The switch reaches the Overview's size views and Molecule margin's amounts; the Items list
  // shows value and units side by side, ranked by MRP, so it is sent as value there (what the tab
  // applies, as Formulary does).
  const inUnits = basis === "qty" && (view === "overview" || view === "molecules");
  useAiPageContext(d && options && shown && view && months.length ? {
    page: "revenue",
    label: `${TITLE} · ${VIEWS.find((v) => v.key === view)?.label ?? view}${inUnits ? " · by quantity" : ""}`,
    view,
    month: shown.month,
    monthLabel: monthsWords(months, options),
    plant,
    hospital: whereWords(shown, options),
    filters: {
      type: shown.type,
      ...aiListFilters(shown),
      basis: inUnits ? "qty" : "value",
    },
  } : null);

  const published = !!meta?.months?.length;
  const asOf = dayLabel(d?.data_as_of ?? meta?.built_at);
  const network = !isOneUnit(plant);
  const bar = (
    <PageBar title={TITLE} about={ABOUT} tabs={VIEWS} active={tab} onTab={setPicked}
      right={meta ? `HIS IP + OP sales${asOf ? ` · data as of ${asOf}` : ""}` : undefined} />
  );
  // The one-screen frame keeps a row for the strip whatever is in it, so the content row is
  // always the one that takes the rest of the screen. The strip is built from the meta, so it
  // stays in reach when a request fails.
  const strip = options && published && view
    ? <FilterBar options={options} filters={filters} onChange={setFilters} view={view} basis={basis} />
    : <div aria-hidden="true" className="h-9" />;

  let content: React.ReactNode;
  // A failure is shown for the request it answers, not for one the filters have just replaced.
  // Only the Overview waits for the overview: Items reads its own table (the overview gives its
  // header's totals when it comes) and Molecule margin its own answers, each with its own
  // loading and failure.
  const failed = q.error && q.settled === query ? q.error : null;
  if (metaErr) {
    content = <ErrorState what="revenue data" status={metaErr.status} message={metaErr.message} onRetry={() => setMetaAttempt((n) => n + 1)} />;
  } else if (meta && !published) {
    content = <Notice kind="unpublished" title="No sales months have been published yet">{unpublishedLine(dayLabel(meta.built_at))}</Notice>;
  } else if (!meta || !view || !shown) {
    content = tab === "overview" ? <OverviewSkeleton network={network} /> : <Skeleton />;
  } else if (view === "molecules") {
    content = <Molecules filterParams={filterParams(shown)} plant={plant} basis={basis} context={`${whereWords(shown, options!)} · ${monthsWords(months, options!)}`} />;
  } else if (view === "items") {
    content = <Items d={failed ? null : d} filters={shown} plant={plant} />;
  } else if (failed) {
    content = failure(failed, q.retry, filters.month || filters.fys.length ? () => setFilters({ ...filters, month: "", fys: [] }) : null, dayLabel(meta.built_at));
  } else if (!d) {
    content = <OverviewSkeleton network={network} />;
  } else {
    content = <Overview d={d} plant={plant} basis={basis} stale={q.loading} onOpen={setPicked} />;
  }

  return (
    <DashboardUnitsProvider value={units}>
      <OneScreenShell fit={tab === "overview" && !failed && !metaErr && (!meta || published)} bar={bar} filters={strip}>
        {content}
      </OneScreenShell>
    </DashboardUnitsProvider>
  );
}
