"use client";
// Home (DESIGN.md "Home"; the user's 15-12-2026 ask: "make it unscrollable, more like KPI cards",
// "more colourful"): one screen of KPI cards, one per top-level screen of the menu (layout/useMenu),
// each in its own pastel family with one headline figure, its period, and links to its views
// (home/HomeGrid, home/HomeCard). Its PageBar says what the data covers ("6 hospitals · live data
// Apr–Sep 2026 · data as of …", every source's months in the (i)) and holds "Find a screen", whose
// matches drop down under it (home/HomeSearch), so a search never scrolls the page either.
//
// The figures are read from answers the pages already ask for (home/figures): the Executive
// overview's default answer (four cards, from the server's pre-computed result and the Executive
// page's own cache), the data windows Home and the menu load anyway (two cards), the Purchase Value
// answer (Procurement's PO spend, from small KPI tables), Consumption and Forecasting's landing
// answers; Admin's waiting accounts for admins. Home does not change with the hospital, so it
// claims the picker and none is offered.
import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import PageFrame from "@/components/hcg/PageFrame";
import { useHospitalPickerClaim } from "@/components/hcg/HospitalChip";
import { sourcesLine } from "@/components/hcg/sourcesLine";
import { PageBar } from "@/components/portfolio/ledger/pagebar";
import { dayLabel } from "@/components/portfolio/ledger/format";
import { PAGE_NAMES } from "@/lib/appName";
import { useWindowsLoad } from "@/lib/useWindows";
import { useMenu } from "@/layout/useMenu";
import { useMinWidth } from "@/hooks/useMinWidth";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { barFacts, sourceLines } from "./home/facts";
import { homeGroups } from "./home/cards";
import { figureOf } from "./home/figures";
import { useHomeFigures } from "./home/useHomeFigures";
import HomeGrid from "./home/HomeGrid";
import HomeSearch from "./home/HomeSearch";

const TITLE = PAGE_NAMES.home;

// The hospital count, from the hospital picker's own list (GET /meta/plants), asked for only when
// GET /meta/windows (which sends `hospitals`) has failed, so the two can never disagree.
function useHospitalCount(ask: boolean) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!ask) return;
    let dead = false;
    fetch(`${DASHBOARD_API_BASE_URL}/meta/plants`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!dead && d?.plants) setN(d.plants.filter((p: { code?: string }) => p.code !== "ALL").length); })
      .catch(() => {});
    return () => { dead = true; };
  }, [ask]);
  return n;
}

export default function HomeScreen() {
  useHospitalPickerClaim();
  const { menu } = useMenu();
  const windows = useWindowsLoad();
  const w = windows.windows;
  const counted = useHospitalCount(windows.failed);
  const lines = sourceLines(w);
  const facts = sourcesLine(barFacts(w, w?.hospitals ?? counted), dayLabel(w?.data_as_of));

  const groups = useMemo(() => homeGroups(menu), [menu]);
  const hrefs = useMemo(() => groups.flatMap((g) => g.cards.map((c) => c.item.href)), [groups]);
  const answers = useHomeFigures(hrefs, windows);
  const inkOf = useCallback((href: string) => groups.flatMap((g) => g.cards).find((c) => c.item.href === href)?.tone.ink, [groups]);

  const searchId = useId().replace(/:/g, "") + "-find";
  const [query, setQuery] = useState("");
  const findAll = useCallback((name: string) => {
    setQuery(name);
    document.getElementById(searchId)?.focus();
  }, [searchId]);

  const about = (
    <>
      <p>Every screen of the Compliance Dashboard and the other analytics, one card each, with its headline figure and the period it covers. Open a card, one of its views, or find any screen by its name or what it shows.</p>
      {lines.length > 0 && (
        <ul className="mt-2 list-disc pl-4">
          {lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
    </>
  );

  // From 640px the search sits at the bar's right end after the facts; on a phone the bar keeps
  // the facts and the search takes the full width above the cards.
  const wide = useMinWidth(640);
  const search = <HomeSearch id={searchId} menu={menu} query={query} onQuery={setQuery} inkOf={inkOf} />;
  const right = wide ? (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
      {facts && <span className="min-w-0">{facts}</span>}
      {search}
    </div>
  ) : facts || undefined;

  return (
    <PageFrame fit fitShort bar={<PageBar title={TITLE} about={about} right={right} />}>
      {!wide && <div className="mb-4">{search}</div>}
      <HomeGrid groups={groups} figureOf={(href, purpose) => figureOf(href, purpose, answers)} onMore={findAll} />
    </PageFrame>
  );
}
