"use client";
// Formulary Compliance — ONE static page with in-page tabs (Overview | Consumption | MNC products |
// Doctors | Items | Scheme brands | Brand rules). Not nested routes: under `output: "export"` a /formulary page next to a
// /formulary/ folder is an untested shape on the static host. The active tab lives in `?view=`
// and is synced with history.replaceState (lib/urlState replaceUrl; no useSearchParams, which
// needs a Suspense boundary under static export). With no `?view=` the page opens on the Overview,
// for one hospital and for all of them alike.
//
// The frame is the one-screen shell HCG's own dashboards are laid out in: one slim bar with the
// title and the tabs, one strip of filters, then the content. The Overview fills exactly one
// desktop screen with charts; the table tabs scroll as pages do under the same bar and strip.
//
// The filters are the dashboards' shared ones (lib/dashboardFilters: year and months, region,
// units, patients, material, payer, formulary status, MNC group) plus the compliance method. They
// live in the address bar beside ?view= (a link opens the page on them: the Executive overview's
// drill links carry ?month=&type=&segment=), and each tab reads them as it applies them
// (lib/filterApplicability: the compliance tabs are drugs only and lock the status and MNC
// filters, with the reason). Filters are local to this page: they change what "compliance" means,
// so they must not leak into other pages as silent filters. The Value ↔ Quantity switch ends the
// strip (dashboard/BasisSwitch, BasisContext): a view choice, not a filter, carried into every tab except Brand rules,
// whose measures are rupees only.
import React, { useEffect, useState } from "react";
import { useBasis } from "@/context/BasisContext";
import { useAiPageContext } from "@/context/AiChatContext";
import { DashboardUnitsProvider } from "@/context/DashboardUnitsContext";
import { useDashboardFilters } from "@/hooks/useDashboardFilters";
import { useSamePageLinks } from "@/hooks/useSamePageLinks";
import { Skeleton } from "@/components/portfolio/ledger/kit";
import { OneScreenShell } from "@/components/portfolio/ledger/onescreen";
import { PageBar } from "@/components/portfolio/ledger/pagebar";
import { dayLabel } from "@/components/portfolio/ledger/format";
import { formularyApplies } from "@/lib/filterApplicability";
import {
  aiListFilters, isOneUnit, monthsWords, shownFilters, shownMonths, unitsParam, whereWords, writeFilters, type DashboardFilters,
} from "@/lib/dashboardFilters";
import { replaceUrl } from "@/lib/urlState";
import FilterBar, { NO_RATIO } from "./FilterBar";
import Overview, { OverviewSkeleton } from "./Overview";
import Consumption from "./Consumption";
import Mnc from "./Mnc";
import Doctors from "./Doctors";
import Items from "./Items";
import Scheme from "./Scheme";
import Rules from "./Rules";
import Notice, { ErrorState } from "@/components/hcg/Notice";
import { unpublishedLine } from "@/components/hcg/notice";
import {
  DEFAULT_FILTERS, VIEWS, effectiveMethod, getMeta, loadErrorOf, optionsOf, readView,
  type Filters, type LoadError, type Meta, type View,
} from "./api";
import { PAGE_NAMES } from "@/lib/appName";
import { EXACT_RUPEES_NOTE } from "@/lib/money";

const TITLE = PAGE_NAMES.formulary;
const ABOUT = `Share of drug spend on formulary items: HIS IP + OP pharmacy sales, classified with HCG's monthly Item Master. ${EXACT_RUPEES_NOTE}`;

export default function FormularyPage() {
  const { basis } = useBasis();
  // The tab the URL or a click asked for: undefined until the URL has been read, null when
  // none was asked for (the page then opens on the Overview). Read in an effect, never during
  // render: on a client navigation INTO this page Next writes the new URL during the commit,
  // after render, so a render-time read would still see the previous page's URL (and the sync
  // below would then overwrite the ?view= the user asked for).
  const [picked, setPicked] = useState<View | null | undefined>(undefined);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaErr, setMetaErr] = useState<LoadError | null>(null);
  // Try again on a failed meta asks once more.
  const [metaAttempt, setMetaAttempt] = useState(0);
  const { filters, setFilters, takeLink, units } = useDashboardFilters<Filters>(DEFAULT_FILTERS);

  useEffect(() => {
    let dead = false;
    setMetaErr(null);
    getMeta()
      .then((m) => { if (!dead) setMeta(m); })
      .catch((e) => { if (!dead) setMetaErr(loadErrorOf(e)); });
    return () => { dead = true; };
  }, [metaAttempt]);

  // The tab and the filters a link asked for (the page's own stay for what it does not name).
  const follow = (search: string) => {
    setPicked(readView(search));
    takeLink(search);
  };
  useEffect(() => { follow(window.location.search); }, []);
  // Links to this same page while it is open (the menu's tab entries, a drill link carrying a
  // month), and back/forward.
  useSamePageLinks(follow);

  const view: View | null = picked === undefined ? null : picked ?? "overview";
  // Until the URL has been read the tab is the Overview's place-holder: the default tab.
  const tab: View = view ?? "overview";
  const applies = formularyApplies(tab);
  const options = meta ? optionsOf(meta) : null;
  // The filters as the open tab applies them (its months resolved, what it does not apply
  // cleared), with the strip's basis: what every tab reads.
  const shown: Filters | null = options ? { ...shownFilters(filters, options, applies), basis } : null;
  const plant = shown ? unitsParam(shown.units) : "ALL";

  // Keep ?view= and the filters in step with the page. Until the months are known the filters a
  // link brought stay as they came.
  const latest = meta?.months?.[meta.months.length - 1] ?? null;
  useEffect(() => {
    if (picked === undefined) return;
    const url = new URL(window.location.href);
    if (picked == null) url.searchParams.delete("view"); else url.searchParams.set("view", picked);
    if (meta) writeFilters(url, filters, { latest });
    replaceUrl(url);
  }, [picked, meta, latest, filters]);

  /** Opens another tab, with a filter it asks for ("All out-of-formulary items": that status). */
  const onOpen = (v: View, patch?: Partial<DashboardFilters>) => {
    setPicked(v);
    if (patch) setFilters((f) => ({ ...f, ...patch }));
  };

  // Tell the AI Analyst what is on screen (tab, months, hospitals, filters), so "why is this
  // low?" asked from here is read against it. A soft hint the user can remove from the chat.
  // It must run before anything returns early: it is a hook.
  // The units view is named in the label (Brand rules are rupees whatever the switch says).
  const inUnits = basis === "qty" && view !== "rules";
  const months = shown && meta ? shownMonths(shown, meta.months) : [];
  useAiPageContext(meta && options && shown && view && months.length ? {
    page: "formulary",
    label: `Formulary compliance · ${VIEWS.find((v) => v.key === view)?.label ?? view}${inUnits ? " · by quantity" : ""}`,
    view,
    month: shown.month,
    monthLabel: monthsWords(months, options),
    plant,
    hospital: whereWords(shown, options),
    // What the tab actually applies, not the raw filter state: Scheme brands is GOV-only
    // whatever Payer says, each brand rule sets its own payers, rules have no method, and
    // they count rupees whatever the switch says; Consumption and MNC products are amounts.
    filters: {
      type: shown.type,
      ...aiListFilters(shown),
      ...(view === "rules" ? { payer: "per rule" } : view === "scheme" ? { payer: "GOV" } : {}),
      ...(NO_RATIO[view] ? {} : { method: effectiveMethod(shown) }),
      basis: inUnits ? "qty" : "value",
    },
  } : null);

  const published = !!meta?.months?.length;
  const asOf = dayLabel(meta?.built_at);
  // One unit has a budget and the one-unit layout; several are pooled like all of them.
  const network = !isOneUnit(plant);

  const bar = (
    <PageBar title={TITLE} about={ABOUT} tabs={VIEWS} active={tab} onTab={setPicked}
      right={meta ? `HIS IP + OP sales${asOf ? ` · data as of ${asOf}` : ""}` : undefined} />
  );
  // The one-screen frame keeps a row for the strip whatever is in it, so the content row is
  // always the one that takes the rest of the screen.
  const strip = meta && options && published && view
    ? <FilterBar meta={meta} options={options} filters={{ ...filters, basis }} onChange={setFilters} view={view} />
    : <div aria-hidden="true" className="h-9" />;

  let content: React.ReactNode;
  if (metaErr) {
    content = <ErrorState what="formulary data" status={metaErr.status} message={metaErr.message} onRetry={() => setMetaAttempt((n) => n + 1)} />;
  } else if (!meta || !view || !shown) {
    content = tab === "overview" ? <OverviewSkeleton network={network} /> : <Skeleton />;
  } else if (!published) {
    content = (
      <Notice kind="unpublished" title="No formulary months have been published yet">{unpublishedLine(asOf)}</Notice>
    );
  } else {
    content = (
      <>
        {view === "overview" && <Overview meta={meta} filters={shown} plant={plant} onOpen={onOpen} />}
        {view === "consumption" && options && <Consumption filters={shown} plant={plant} options={options} />}
        {view === "mnc" && options && <Mnc meta={meta} filters={shown} plant={plant} options={options} />}
        {view === "doctors" && <Doctors filters={shown} plant={plant} />}
        {view === "items" && <Items filters={shown} plant={plant} />}
        {view === "scheme" && <Scheme filters={shown} plant={plant} />}
        {view === "rules" && <Rules meta={meta} filters={shown} plant={plant} />}
      </>
    );
  }

  return (
    <DashboardUnitsProvider value={units}>
      <OneScreenShell fit={tab === "overview" && !metaErr && (!meta || published)} bar={bar} filters={strip}>
        {content}
      </OneScreenShell>
    </DashboardUnitsProvider>
  );
}
