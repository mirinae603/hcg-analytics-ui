"use client";
// Spend Analysis — HCG's Spend Margin Loss report as ONE static page, like Formulary Compliance
// (see FormularyPage for why: no nested routes under static export). The Summary first (HCG's
// KR spend mail on one screen of charts, the default), then three sections — Scheme, Cash &
// TPA, Out of formulary — and two purchase analyses — Prices, Generic vs branded — each with
// its own views; both live in the URL (?section=&view=) and are synced with
// history.replaceState (lib/urlState replaceUrl). Any one brand is the Brand filter, on every tab
// with a brand switch. The other filters are the dashboards' shared ones (lib/dashboardFilters:
// year and months, region, units, patients, material — consumables included —, payer, payer
// group, MNC group, manufacturer, generic; no formulary status: HCG's spend analysis splits by
// payer, never by status); they
// live in the address bar beside the section and view (a link opens the page on them: the
// Executive overview's drill links carry ?month=&type=&segment=), so the address bar says what is
// on screen.
//
// Scheme and Cash & TPA are read from HIS sales (patients' bills: doctors, payers, patient
// types); Out of formulary from HCG's purchases (GRN), HCG's own method: it has vendors instead
// of doctors, no payer or patient type, and months of its own. Prices and Generic vs branded read
// purchases too, every GRN month (their months in /spend/meta);
// they compare products and suppliers, so the Brand filter does not apply there, and the
// product shown in detail on Prices is the page's (a dot, a bar or a Products row picks it).
// Duplicate molecules (HCG's new list #2) reads patients' bills again — every payer, drugs only —
// with its own options (/spend/duplicates/meta, fetched when the tab is first opened) and no brand
// switch: the Item chip is its item pick. It scrolls (charts, then tables) and follows the
// Value ↔ Quantity switch, saving and cost per unit staying in rupees.
// The page keeps one set of filters; each tab reads them through its own months and rule
// (api shownFor), so a month picked on a purchase tab never asks a sales tab for a month it lacks.
//
// Framed the one-screen way (ledger/onescreen), as HCG's own Power BI dashboards are: one slim
// bar with the title, the section tabs and, inside a section, its views; one strip of filter
// chips; then the content. An overview (the Summary, or a section's Overview) fills the screen
// on a desktop; the brand, doctor and vendor tables scroll as pages do, under the same bar and
// strip.
import React, { useEffect, useMemo, useState } from "react";
import { useBasis } from "@/context/BasisContext";
import { useAiPageContext } from "@/context/AiChatContext";
import { DashboardUnitsProvider } from "@/context/DashboardUnitsContext";
import { useDashboardFilters } from "@/hooks/useDashboardFilters";
import { useSamePageLinks } from "@/hooks/useSamePageLinks";
import { Skeleton } from "@/components/portfolio/ledger/kit";
import { OneScreenShell } from "@/components/portfolio/ledger/onescreen";
import { PageBar } from "@/components/portfolio/ledger/pagebar";
import { dayLabel } from "@/components/portfolio/ledger/format";
import { aiListFilters, isOneUnit, monthsWords, shownMonths, unitsParam, whereWords, writeFilters } from "@/lib/dashboardFilters";
import { replaceUrl } from "@/lib/urlState";
import { Notice } from "../formulary/parts";
import { errText } from "../formulary/api";
import FilterBar from "./FilterBar";
import Overview, { OverviewSkeleton } from "./Overview";
import { BrandNotHere, brandQuery, useBrandRow } from "./BrandFilter";
import CashOverview, { CashOverviewSkeleton } from "./CashOverview";
import OofOverview, { OofOverviewSkeleton } from "./OofOverview";
import Items from "./Items";
import Doctors from "./Doctors";
import { OofBrands, OofVendors } from "./OofTables";
import SpendSummary, { SummarySkeleton } from "./summary/SpendSummary";
import PricesOverview, { PricesOverviewSkeleton } from "./prices/PricesOverview";
import { PricesProducts } from "./prices/ProductsTable";
import { PricesCheck } from "./prices/CheckList";
import GenericOverview, { GenericOverviewSkeleton } from "./generic/GenericOverview";
import DuplicatesView from "./duplicates/DuplicatesView";
import { getDuplicatesMeta, type DuplicatesMeta } from "./duplicates/api";
import {
  DEFAULT_FILTERS, DUPLICATES, PAGE_SECTIONS, getMeta, isInsight, optionsFor, pageViews, purchaseMonthsOf, readLocation,
  sectionParams, shownFor, writeLocation, type Filters, type InsightSection, type Meta, type PageSection, type Section, type View,
} from "./api";

const TITLE = "Spend analysis";
const SUBTITLE = "Money HCG misses when a brand is used (or bought) instead of the one its lists suggest — HCG's Spend Margin Loss report, from HIS IP + OP pharmacy sales and, for out of formulary, HCG's purchases (GRN) — and, from the same purchases, the prices paid for one product and what branded medicines cost against generics.";
const SOURCE = "HIS IP + OP sales";
/** Out of formulary and the purchase analyses. */
const PURCHASE_SOURCE = "HCG purchases (GRN)";

/** Said on the bar when the header's switch is on Quantity: every Spend figure is money. The margin
 *  sections (and the Summary of them) count margin missed; the purchase analyses count what was
 *  paid above a benchmark, so each says its own measure. */
const MARGIN_RUPEES = "Spend is in rupees: margin missed has no quantity version.";
const INSIGHT_RUPEES: Record<InsightSection, string> = {
  prices: "Prices are in rupees: the extra paid has no quantity version.",
  generic: "Generic vs branded is in rupees: the extra over generics has no quantity version.",
};
/** Duplicate molecules follows the switch: its amounts count units, its saving stays rupees. */
const DUPLICATES_UNITS = "Units sold; saving and cost per unit stay in rupees.";
const rupeesOnly = (s: PageSection) => (s === DUPLICATES ? DUPLICATES_UNITS : isInsight(s) ? INSIGHT_RUPEES[s] : MARGIN_RUPEES);

export default function SpendPage() {
  const { basis } = useBasis();
  const [section, setSection] = useState<PageSection>("summary");
  const [view, setView] = useState<View | null>(null);
  const [spendMeta, setMeta] = useState<Meta | null>(null);
  const [metaErr, setMetaErr] = useState<string | null>(null);
  // Duplicate molecules' own options, asked for the first time its tab opens.
  const [dupMeta, setDupMeta] = useState<DuplicatesMeta | null>(null);
  const [dupErr, setDupErr] = useState<string | null>(null);
  const { filters, setFilters, takeLink, units } = useDashboardFilters<Filters>(DEFAULT_FILTERS);
  // The product Prices shows in detail (a molecule key); null: the one with the most extra paid.
  const [molecule, setMolecule] = useState<string | null>(null);

  useEffect(() => {
    let dead = false;
    getMeta()
      .then((m) => { if (!dead) setMeta(m); })
      .catch((e) => { if (!dead) setMetaErr(errText(e)); });
    return () => { dead = true; };
  }, []);
  const dupWanted = section === DUPLICATES && !dupMeta && !dupErr;
  useEffect(() => {
    if (!dupWanted) return;
    let dead = false;
    getDuplicatesMeta()
      .then((m) => { if (!dead) setDupMeta(m); })
      .catch((e) => { if (!dead) setDupErr(errText(e)); });
    return () => { dead = true; };
  }, [dupWanted]);
  // The page's meta, with Duplicate molecules' options once they are in (optionsFor reads them).
  const meta = useMemo<Meta | null>(() => (spendMeta && dupMeta ? { ...spendMeta, duplicates: dupMeta } : spendMeta), [spendMeta, dupMeta]);
  // Duplicate molecules waits for its own options; the other tabs never ask for them.
  const dupLoading = section === DUPLICATES && !dupMeta;

  const go = (loc: { section: PageSection; view: View }) => { setSection(loc.section); setView(loc.view); };
  // The tab and the filters a link asked for (the page's own stay for what it does not name).
  const follow = (search: string) => {
    go(readLocation(search));
    takeLink(search);
  };
  useEffect(() => { follow(window.location.search); }, []);
  // Follow menu and drill links to this same page while it is open, and back/forward.
  useSamePageLinks(follow);

  // Keep ?section=&view= and the filters in step with the page. Until the months are known the
  // filters a link brought stay as they came.
  useEffect(() => {
    if (view == null) return;
    const url = new URL(window.location.href);
    writeLocation(url, { section, view });
    if (meta) writeFilters(url, filters, { latest: meta.latest });
    replaceUrl(url);
  }, [section, view, meta, filters]);

  // `own` is the margin section with endpoints of its own; null on the Summary, which reads
  // theirs, and on a purchase analysis (`insight`), which has endpoints of another kind.
  const insight: InsightSection | null = isInsight(section) ? section : null;
  const duplicates = section === DUPLICATES;
  const own: Section | null = section === "summary" || section === DUPLICATES || isInsight(section) ? null : section;
  const purchases = own === "oof";
  // The purchase analyses' months, from their build ([] until it has run).
  const bought = meta && insight ? purchaseMonthsOf(meta, insight) : null;
  // The filters as the open tab applies them: each data source has months of its own (sales for
  // the Summary, Scheme and Cash & TPA; purchases for the rest), and purchases take no patient
  // type or payer.
  const shown = meta ? shownFor(meta, section, filters) : filters;
  const options = meta ? optionsFor(meta, section) : null;
  const plant = unitsParam(shown.units);
  const sectionInfo = PAGE_SECTIONS.find((x) => x.key === section);
  const views = pageViews(section);
  // An overview — the Summary or a section's Overview — is one screen of charts; the rest are tables.
  const overview = view === "overview";
  // A brand picked on another tab may have no use in this section: then the tab says so, and
  // where it was used, instead of drawing empty charts. Asked under the same filters the brand
  // list is (a hook: before the early returns).
  const brandRow = useBrandRow(insight || duplicates ? null : shown.brand, brandQuery(shown, plant, own));
  const brandAbsent = !!filters.brand && own != null && brandRow !== undefined && !brandRow?.[own];

  // Tell the AI Analyst what is on screen (section, tab, months, hospitals, filters), so a
  // question asked from here is read against it. A soft hint the user can remove from the
  // chat. It must run before the early returns below: it is a hook.
  const months = meta && options ? shownMonths(shown, options.months) : [];
  useAiPageContext(meta && options && view && months.length ? {
    page: "spend",
    label: `Spend analysis · ${sectionInfo?.label ?? section} · ${views.find((v) => v.key === view)?.label ?? view}`,
    section,
    view,
    month: shown.month,
    monthLabel: monthsWords(months, options),
    plant,
    hospital: whereWords(shown, options),
    filters: {
      type: purchases || insight ? "not applied (purchases)" : shown.type,
      ...aiListFilters(shown),
      ...(duplicates ? { basis } : {}),
      payer: own === "scheme" ? "GOV"
        : section === "summary" ? "per section"
        : duplicates ? (shown.payers.length ? shown.payers.join(",") : "ALL")
        : purchases || insight ? "not applied (purchases)"
        : shown.payers.length === 1 ? shown.payers[0] : "CASH+TPA",
    },
  } : null);

  // The source and its date, said once for the page rather than on every chart.
  const asOf = dayLabel(insight ? meta?.purchase_built_at : purchases ? meta?.oof_built_at : duplicates ? dupMeta?.built_at : meta?.built_at);
  const source = purchases || insight ? PURCHASE_SOURCE : SOURCE;
  const bar = (
    <PageBar title={TITLE} about={SUBTITLE} tabs={PAGE_SECTIONS} active={section}
      onTab={(s) => go({ section: s, view: pageViews(s).some((v) => v.key === view) ? (view as View) : "overview" })}
      subTabs={section !== "summary" && view && views.length > 1 ? { tabs: views, active: view, onTab: setView } : undefined}
      right={[asOf ? `${source} · data as of ${asOf}` : source, basis === "qty" ? rupeesOnly(section) : null].filter(Boolean).join(" · ")} />
  );

  if (metaErr) {
    return (
      <OneScreenShell fit={false} bar={bar} filters={null}>
        <Notice title="Spend data isn't available">{metaErr}</Notice>
      </OneScreenShell>
    );
  }
  if (duplicates && dupErr) {
    return (
      <OneScreenShell fit={false} bar={bar} filters={null}>
        <Notice title="Duplicate molecules aren't available">{dupErr}</Notice>
      </OneScreenShell>
    );
  }
  if (duplicates && meta && view != null && !dupLoading && !dupMeta?.months?.length) {
    return (
      <OneScreenShell fit={false} bar={bar} filters={null}>
        <Notice title="No sales months have been published yet">Duplicate molecules reads the formulary build&apos;s sales items and products: run python -m app.etl.formulary.</Notice>
      </OneScreenShell>
    );
  }
  if (!meta || view == null || dupLoading) {
    // The first load is drawn in the frame it will fill, as on Formulary: until the URL is read
    // the view is the default Overview, whose panels hold their places on one screen and the
    // strip its row, so nothing jumps (nor the AI launcher docks late) when the answer arrives.
    const first: View = view ?? "overview";
    const placeholder = first !== "overview" || duplicates ? <Skeleton />
      : insight === "prices" ? <PricesOverviewSkeleton />
      : insight === "generic" ? <GenericOverviewSkeleton />
      : own == null ? <SummarySkeleton />
      : own === "cash" ? <CashOverviewSkeleton meta={meta} network={!isOneUnit(plant)} />
      : own === "oof" ? <OofOverviewSkeleton />
      : <OverviewSkeleton />;
    return <OneScreenShell fit={first === "overview" && !duplicates} bar={bar} filters={<div aria-hidden="true" className="h-9" />}>{placeholder}</OneScreenShell>;
  }
  // Out of formulary and the purchase analyses read the purchase build, which does not need the
  // sales months.
  if (!meta.months?.length && !purchases && !insight && !duplicates) {
    return (
      <OneScreenShell fit={false} bar={bar} filters={null}>
        <Notice title="No spend months have been published yet">The build step reads the formulary line cache and HCG&apos;s scheme list: run python -m app.etl.spend.</Notice>
      </OneScreenShell>
    );
  }

  // A purchase analysis needs its build's months before it can ask for a month.
  if (insight && !bought?.length) {
    return (
      <OneScreenShell fit={false} bar={bar} filters={null}>
        <Notice title="Price variation and generic vs branded aren't published yet">The build step reads HCG&apos;s GRN extracts and each month&apos;s Item Master: run python -m app.etl.purchase.</Notice>
      </OneScreenShell>
    );
  }

  return (
    <DashboardUnitsProvider value={units}>
      <OneScreenShell fit={overview && !brandAbsent && !duplicates} bar={bar}
        filters={<FilterBar meta={meta} filters={filters} onChange={setFilters} section={section} plant={plant} inLakhs={overview} />}>
        {section === "summary" && <SpendSummary meta={meta} filters={shown} plant={plant} onGo={go} />}
        {own != null && brandAbsent && shown.brand && (
          <BrandNotHere brand={shown.brand} row={brandRow ?? null} section={own}
            onSection={(s) => go({ section: s, view: pageViews(s).some((v) => v.key === view) ? view : "overview" })}
            onClear={() => setFilters((f) => ({ ...f, brand: null }))} />
        )}
        {!brandAbsent && own === "scheme" && overview && <Overview meta={meta} filters={shown} plant={plant} onOpen={setView} />}
        {!brandAbsent && own === "cash" && overview && <CashOverview meta={meta} filters={shown} plant={plant} onOpen={setView}
          onSection={(s) => go({ section: s, view: "overview" })} />}
        {!brandAbsent && own === "oof" && overview && <OofOverview meta={meta} filters={shown} plant={plant} onOpen={setView} />}
        {!brandAbsent && (own === "scheme" || own === "cash") && view === "items" && <Items section={own} filters={shown} plant={plant} />}
        {!brandAbsent && (own === "scheme" || own === "cash") && view === "doctors" && <Doctors section={own} filters={shown} plant={plant} />}
        {!brandAbsent && own === "oof" && view === "items" && <OofBrands filters={shown} plant={plant} />}
        {!brandAbsent && own === "oof" && view === "vendors" && <OofVendors filters={shown} plant={plant} />}
        {insight === "prices" && overview && <PricesOverview meta={meta} filters={shown} plant={plant} molecule={molecule} onMolecule={setMolecule} onOpen={setView} />}
        {insight === "prices" && view === "products" && (
          <PricesProducts filters={shown} plant={plant} onPick={(key) => { setMolecule(key); setView("overview"); }} />
        )}
        {insight === "prices" && view === "check" && (
          <PricesCheck filters={shown} plant={plant} onPick={(key) => { setMolecule(key); setView("overview"); }} />
        )}
        {insight === "generic" && overview && <GenericOverview meta={meta} filters={shown} plant={plant} />}
        {duplicates && <DuplicatesView filterParams={sectionParams(section, shown)} plant={plant} basis={basis}
          context={`${whereWords(shown, options!)} · ${monthsWords(months, options!)}`} />}
      </OneScreenShell>
    </DashboardUnitsProvider>
  );
}
