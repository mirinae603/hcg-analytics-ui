"use client";
// Spend Analysis — the Summary: HCG's KR spend mail on ONE screen of charts, the way HCG's own
// Power BI dashboards (and the hospital spend dashboards it pointed to) show theirs. Seven
// panels, each a chart whose key figures are its labels in lakhs; a click opens the drawer with
// the written summary, exact rupees, every month, every hospital, the splits and the method,
// and from there a link leads to the section with the full brand and doctor tables.
//
//   r1  Margin and saving missed, by part      | Cash & TPA + out of formulary: margin missed by month
//   r2  Margin possible vs earned     | Where margin was missed | Margin missed by hospital / where it stands
//   r3  Top brand switches                                 | Scheme saving missed by month
//
// It reads the sections' own overviews (cash & TPA, which carries HCG's combined cash and
// out-of-formulary table; scheme, which carries the Attis and Healthium slices; out of
// formulary for its drawer and brands), so every figure here is the one the section shows.
// Each section counts its own: scheme figures are GOV patients, cash & TPA CASH and CASH(TPA)
// patients, whatever payer another section had picked, and out of formulary purchases (HCG's
// GRN method, no payer or patient type), for the months its purchase build has. A section that
// fails to load fails alone: the panels that need it show the error with Try again in their own
// places, and the panels of the other section keep drawing.
import React, { useState } from "react";
import { OneScreenGrid, PanelNotice, type Place } from "@/components/portfolio/ledger/onescreen";
import { ErrorState } from "@/components/hcg/Notice";
import { DrawerSection, type DrawerTab } from "@/components/portfolio/ledger/DetailDrawer";
import { pct } from "@/components/portfolio/ledger/format";
import { shownMonths } from "@/lib/dashboardFilters";
import type { LoadError } from "../../formulary/api";
import { oofLeftOutBySegment, oofPart, sectionParams, useOverview, type CashOverview, type Filters, type Meta, type OofOverview, type Overview } from "../api";
import { KIND, cashSection, oofSection, schemeSection, spendLoss, subLoss, whenOf, whereOf, type LossRow } from "./model";
import { CombinedDrawer, SectionDrawer } from "./drawers";
import { GoLinks, LossTable, type Go } from "./pieces";
import { SwitchesDrawer, SwitchesTile, cashSwitches, oofSwitches, rankSwitches, schemeSwitches } from "./TopSwitches";
import { BridgeTile, HospitalsTile, MarginMonthsTile, PartsTile, SchemeMonthsTile, WhereTile, type DrawerKey } from "./tiles";

// Each panel's place on a desktop's 12 × 3 grid. Listed, and drawn, in the order a smaller
// screen stacks them two or one abreast: each part's loss and the bridge to the margin earned
// first, then the months, where the loss sits, the hospitals, the brands, the scheme's months.
const PLACES = {
  parts: { col: 1, span: 4, row: 1 },
  bridge: { col: 1, span: 4, row: 2 },
  months: { col: 5, span: 8, row: 1 },
  where: { col: 5, span: 4, row: 2 },
  hospitals: { col: 9, span: 4, row: 2, minH: 300 },
  switches: { col: 1, span: 8, row: 3, minH: 300 },
  scheme: { col: 9, span: 4, row: 3 },
} satisfies Record<string, Place>;
const SKELETON: Place[] = Object.values(PLACES);

/** The panels' places while the first answers load. */
export function SummarySkeleton() {
  return <OneScreenGrid ariaLabel="Spend margin missed, loading" loading skeleton={SKELETON}>{null}</OneScreenGrid>;
}

/** The same months, in any order. */
const sameMonths = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** The open drawer, kept (with open false) while it slides out so its tab does not change. */
type DrawerState = { key: DrawerKey; tab?: string; open: boolean };

export default function SpendSummary({ meta, filters, plant, onGo }: {
  meta: Meta;
  /** The Summary's filters (shownFor "summary"): each section over its own payers, so a payer
   *  picked in the Cash & TPA section is not carried here. */
  filters: Filters;
  plant: string;
  onGo: Go;
}) {
  const cash = useOverview<CashOverview>({ Plant: plant, ...sectionParams("cash", filters) }, "cash");
  const scheme = useOverview<Overview>({ Plant: plant, ...sectionParams("scheme", filters) }, "scheme");
  // Out of formulary for the same months, those its purchase build has; else none.
  const oofF = oofPart(meta, filters);
  const oof = useOverview<OofOverview>({ Plant: plant, ...sectionParams("oof", oofF ?? filters) }, "oof", oofF != null);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);

  if (cash.error && scheme.error) {
    return <ErrorState what="the spend summary" status={cash.error.status} message={cash.error.message}
      onRetry={() => { cash.retry(); scheme.retry(); }} />;
  }
  if ((!cash.data && !cash.error) || (!scheme.data && !scheme.error)) return <SummarySkeleton />;

  const c = cash.data, s = scheme.data;
  const cashSec = c ? cashSection(c, meta) : null;
  const schemeSec = s ? schemeSection(s, meta) : null;
  // Out of formulary's answer for THESE months only: while another month loads, the previous
  // answer stays in `oof.data`, and its switches must not sit beside the new month's figures.
  const oofWanted = oofF ? shownMonths(oofF, meta.months) : [];
  const oofHere = oof.data && oofF != null && sameMonths(oof.data.scope?.months ?? [], oofWanted) ? oof.data : null;
  const oofLoading = oofF != null && oof.loading;
  const oofSec = oofHere ? oofSection(oofHere, meta) : null;
  // HCG's combined table, where the selected months have out-of-formulary purchase data.
  const w = c?.with_oof && (c.with_oof.oof_months ?? []).length > 0 ? c.with_oof : null;
  const groups = s?.groups ?? null;
  const scope = c?.scope ?? s?.scope;
  const where = whereOf(scope), when = whenOf(meta, scope);

  const show = (key: DrawerKey, tab?: string) => setDrawer({ key, tab, open: true });
  const close = () => setDrawer((d) => d && { ...d, open: false });
  const go: Go = (loc) => { close(); onGo(loc); };

  const schemeTop = s ? schemeSwitches(s) : [], cashTop = c ? cashSwitches(c) : [], oofTop = oofHere ? oofSwitches(oofHere) : null;
  const ranked = rankSwitches([schemeTop, cashTop, oofTop ?? []]);
  const oofMissing = !meta.oof_built ? null
    : oofLeftOutBySegment(filters) ? `${KIND.oof.short} is purchases of drugs only, so the Consumables pick leaves it out.`
    : oofF == null ? `${KIND.oof.short} has no purchase data for ${when}.`
    : oof.error ? `${KIND.oof.short} could not be loaded: ${oof.error.message}`
    : !oofHere ? `${KIND.oof.short} is still loading.` : null;

  // HCG's two slices of the scheme saving missed, as a tab of the scheme drawer.
  const healthiumParts: LossRow[] = groups
    ? ([["sutures", "Sutures", groups.healthium.sutures], ["endo", "Endo", groups.healthium.endo]] as const)
        .flatMap(([key, name, b]) => (b ? [{ key, label: b.label ?? name, ...subLoss(b) }] : []))
    : [];
  const slicesTab: DrawerTab[] = groups ? [{
    key: "slices", label: "Attis & Healthium", render: () => (
      <>
        <DrawerSection title="HCG's two slices of the scheme saving missed" note="Parts of the scheme saving missed, not added to it; each label says its share of the scheme saving missed.">
          <LossTable words={KIND.scheme} caption={`HCG's slices of the scheme saving missed, ${where} · ${when}`} rows={[
            { key: "attis", label: `${groups.attis.label} (${pct(groups.attis.share_pct, 1)})`, ...spendLoss(groups.attis) },
            { key: "healthium", label: `${groups.healthium.label} (${pct(groups.healthium.share_pct, 1)})`, ...spendLoss(groups.healthium) },
          ]} />
        </DrawerSection>
        {healthiumParts.length > 0 && (
          <DrawerSection title={`${groups.healthium.label}, by group`} note="As HCG's S6 Summary splits the Healthium line.">
            <LossTable words={KIND.scheme} rows={healthiumParts} caption={`${groups.healthium.label} by group, ${where} · ${when}`} />
          </DrawerSection>
        )}
        <DrawerSection title="Full tables">
          <GoLinks onGo={go} links={[
            { label: "Scheme overview", section: "scheme", view: "overview" },
            { label: "Scheme brands", section: "scheme", view: "items" },
          ]} />
        </DrawerSection>
      </>
    ),
  }] : [];

  const drawerProps = { meta, filters, open: !!drawer?.open, initialTab: drawer?.tab, onClose: close, onGo: go };

  // A section that failed: its panels show why, with Try again, in their own places.
  type Source = { error: LoadError | null; retry: () => void };
  const failed = (title: string, place: Place, sec: Source) => (
    <PanelNotice place={place} title={title}>
      <ErrorState what="these figures" status={sec.error?.status} message={sec.error?.message} onRetry={sec.retry} />
    </PanelNotice>
  );
  const needs = (title: string, place: Place, node: () => React.ReactNode, ...sections: Source[]) => {
    const down = sections.find((x) => x.error);
    return down ? failed(title, place, down) : node();
  };

  // The drawers render in a portal, so they take no place in the grid; they stay outside the
  // panels, whose bodies are buttons a click inside a drawer must not reach.
  return (
    <OneScreenGrid ariaLabel={`Spend margin missed, ${where}, ${when}`} stale={cash.loading || scheme.loading || oofLoading} skeleton={SKELETON}>
      {needs("What was missed, by part", PLACES.parts, () => <PartsTile place={PLACES.parts} cash={cashSec!} scheme={schemeSec!} w={w} groups={groups} oofReady={oofSec != null} onShow={show} />, cash, scheme)}
      {needs("Margin bridge", PLACES.bridge, () => <BridgeTile place={PLACES.bridge} cash={cashSec!} w={w} onShow={show} />, cash)}
      {needs("Cash & TPA: margin missed by month", PLACES.months, () => <MarginMonthsTile place={PLACES.months} d={c!} w={w} meta={meta} cash={cashSec!} when={when} onShow={show} />, cash)}
      {needs("Where margin was missed", PLACES.where, () => <WhereTile place={PLACES.where} cash={cashSec!} scheme={schemeSec!} onShow={show} />, cash, scheme)}
      {needs("Margin missed by hospital", PLACES.hospitals, () => <HospitalsTile place={PLACES.hospitals} cash={cashSec!} network={c!.network ?? null} onShow={show} />, cash)}
      {needs("Top brand switches", PLACES.switches, () => (
        <SwitchesTile place={PLACES.switches} rows={ranked} missing={oofMissing}
          onOpen={() => show("switches")} onInfo={() => show("switches", "method")} />
      ), cash, scheme)}
      {needs("Scheme saving missed", PLACES.scheme, () => <SchemeMonthsTile place={PLACES.scheme} scheme={schemeSec!} when={when} onShow={show} />, scheme)}

      {drawer?.key === "cash" && cashSec && <SectionDrawer sec={cashSec} {...drawerProps} />}
      {drawer?.key === "oof" && oofSec && <SectionDrawer sec={oofSec} {...drawerProps} />}
      {drawer?.key === "scheme" && schemeSec && <SectionDrawer sec={schemeSec} extraTabs={slicesTab} {...drawerProps} />}
      {drawer?.key === "combined" && w && c && cashSec && <CombinedDrawer d={c} w={w} asOf={cashSec.asOf} {...drawerProps} />}
      {drawer?.key === "switches" && scope && (
        <SwitchesDrawer ranked={ranked} scope={c?.scope ?? scope} asOf={(cashSec ?? schemeSec)?.asOf ?? null} {...drawerProps}
          lists={{ scheme: schemeTop, cash: cashTop, ...(oofTop ? { oof: oofTop } : {}) }} />
      )}
    </OneScreenGrid>
  );
}
