"use client";
// The answers Home's cards read their figures from (home/figures), each asked for only when a card
// on screen needs it and kept for the life of the page: going back to Home asks nothing again.
// The executive overview comes from the Executive page's own cache (executive/api getOverview), so
// opening the Executive overview after Home asks nothing new either; the windows are lib/useWindows'
// shared request. A failure is not cached, so the next visit to Home asks again. Admin's waiting
// accounts are never cached: they change as an admin approves them, so each visit asks afresh.
import { useEffect, useMemo, useState } from "react";
import { cachedFetch, toQuery } from "@/components/portfolio/formulary/api";
import { apiFetch } from "@/utils/api";
import { getOverview } from "@/components/portfolio/executive/api";
import type { Windows } from "@/lib/windows";
import {
  EXECUTIVE_PARAMS, SOURCE_PATH, sourcesFor,
  type AdminAnswer, type Answer, type ConsumptionAnswer, type ExecAnswer, type FigureSource, type ForecastingAnswer, type HomeAnswers, type ProcurementAnswer,
} from "./figures";

const cache = new Map<string, Promise<unknown>>();

/** One source's answer: loading, then ready or error; nothing is asked while `load` is null (no
 *  card needs the source), and the answer then stays "error", which no card reads. */
function useAnswer<T>(key: string | null, load: () => Promise<T>): Answer<T> {
  const [s, setS] = useState<Answer<T>>({ status: key ? "loading" : "error", data: null });
  useEffect(() => {
    if (!key) return;
    let live = true;
    setS({ status: "loading", data: null });
    load().then((data) => { if (live) setS({ status: "ready", data }); }).catch(() => { if (live) setS({ status: "error", data: null }); });
    return () => { live = false; };
    // `key` names the request: `load` is the same request for the same key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return s;
}

const fetchOf = <T,>(path: string) => () => cachedFetch(cache as Map<string, Promise<T>>, path);
const fresh = <T,>(path: string) => () => apiFetch<T>(path);

/** Every source the cards of `hrefs` need, with `windows` (already loaded by Home) passed in. */
export function useHomeFigures(hrefs: readonly string[], windows: { windows: Windows | null; failed: boolean }): HomeAnswers {
  const need = useMemo(() => new Set<FigureSource>(sourcesFor(hrefs)), [hrefs]);
  const keyOf = (s: Exclude<FigureSource, "executive" | "windows">) => (need.has(s) ? SOURCE_PATH[s] : null);
  const execQuery = toQuery({ ...EXECUTIVE_PARAMS });

  const executive = useAnswer<ExecAnswer>(need.has("executive") ? `exec:${execQuery}` : null, () => getOverview(execQuery));
  const procurement = useAnswer<ProcurementAnswer>(keyOf("procurement"), fetchOf(SOURCE_PATH.procurement));
  const consumption = useAnswer<ConsumptionAnswer>(keyOf("consumption"), fetchOf(SOURCE_PATH.consumption));
  const forecasting = useAnswer<ForecastingAnswer>(keyOf("forecasting"), fetchOf(SOURCE_PATH.forecasting));
  const admin = useAnswer<AdminAnswer>(keyOf("admin"), fresh(SOURCE_PATH.admin));
  const win: Answer<Windows> = windows.windows ? { status: "ready", data: windows.windows } : { status: windows.failed ? "error" : "loading", data: null };

  return { executive, windows: win, procurement, consumption, forecasting, admin };
}
