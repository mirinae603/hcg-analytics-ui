// Each Home card's one figure (DESIGN.md "Home"): which answer it is read from, which field, its
// label and its period, printed as the card's own page prints it. Only answers the app's pages
// already ask for, with the exact URL each page sends by default, so nothing new is asked of the
// server and a page opened from Home can reuse the answer:
//
//   executive    GET /executive/overview?Plant=ALL — the Executive overview's default, which
//                the server pre-computes (app/api/warmup.py). One answer gives four cards: its
//                KPIs are each section's own figure for the latest month (compliance, the total
//                missed, revenue at MRP, the margin %).
//   windows      GET /meta/windows — already loaded by Home and the menu: the stock count's value
//                (Inventory) and the sales months (Data exports).
//   procurement  GET /kpi/purchase-value/insights — the Purchase Value page's answer: the same
//                PO spend as the Procurement landing's, read from the small KPI tables only (the
//                landing also reads every GRN and PO line: measured 15-12, +240 MB at its peak on
//                the server against +0 for this one, and Home is every session's first page).
//   consumption  GET /portfolio/consumption/overview ─┐ the landings' own answers, read from small
//   forecasting  GET /portfolio/forecasting/overview ─┘ precomputed tables.
//   admin        GET /admin/pending-users — Admin's own; asked for admins only, and asked afresh on
//                every visit (home/useHomeFigures): accounts approved since must not still count.
//
// A figure that is missing (the answer failed, or the field is null) prints "—" and its label
// becomes the screen's purpose, so the card still says what the screen is for.
//
// Pure (no React): tests/dashboard/homeCards checks it.
import { pct } from "../ledger/format";
import { inr, num } from "../../../lib/kpiFormat";
import { snapshotLabel, type Windows } from "../../../lib/windows";
import { spanText } from "./facts";

export type FigureSource = "executive" | "windows" | "procurement" | "consumption" | "forecasting" | "admin";

/** What a card's figure is read from, by its page's href. The AI Analyst has a prompt instead of
 *  a figure; a page not listed has none (its card shows its purpose). */
export const FIGURE_SOURCE: Readonly<Record<string, FigureSource>> = {
  "/formulary": "executive", "/spend": "executive", "/revenue": "executive", "/executive": "executive",
  "/inventory": "windows", "/exports": "windows",
  "/procurement": "procurement", "/consumption": "consumption", "/forecasting": "forecasting",
  "/admin": "admin",
};

/** The card that asks a question rather than showing a figure. */
export const PROMPT_HREF = "/ai";

/** The request of each source Home makes itself (the executive's goes through the Executive
 *  page's own cached hook, the windows' through lib/useWindows). The hospital is every hospital:
 *  Home claims the picker. */
export const SOURCE_PATH: Readonly<Record<Exclude<FigureSource, "executive" | "windows">, string>> = {
  procurement: `/kpi/purchase-value/insights?${new URLSearchParams({ Plant: "All Plants" })}`,
  consumption: `/portfolio/consumption/overview?${new URLSearchParams({ Plant: "All Plants" })}`,
  forecasting: `/portfolio/forecasting/overview?${new URLSearchParams({ Plant: "All Plants" })}`,
  admin: "/admin/pending-users",
};

/** The query the executive overview is asked with: its page's default for every hospital. */
export const EXECUTIVE_PARAMS: Readonly<Record<string, string>> = { Plant: "ALL" };

/** The sources the cards on screen need, each once: a member's Home never asks for Admin's. */
export function sourcesFor(hrefs: readonly string[]): FigureSource[] {
  return [...new Set(hrefs.map((h) => FIGURE_SOURCE[h]).filter((s): s is FigureSource => !!s))];
}

// The parts of each answer Home reads (each page types the whole answer).
type ExecKpi = { key: string; label: string; value: number | null; unit: "inr" | "pct" | "qty" };
export type ExecAnswer = { scope: { month_label?: string | null }; kpis: ExecKpi[] };
export type ProcurementAnswer = { totals: { spend?: number | null } };
export type ConsumptionAnswer = { totals: { cost?: number | null } };
export type ForecastingAnswer = { reorder?: { reorder_lines?: number | null } };
export type AdminAnswer = { users?: unknown[] };

export type Answer<T> = { status: "loading" | "ready" | "error"; data: T | null };
export type HomeAnswers = {
  executive: Answer<ExecAnswer>;
  windows: Answer<Windows>;
  procurement: Answer<ProcurementAnswer>;
  consumption: Answer<ConsumptionAnswer>;
  forecasting: Answer<ForecastingAnswer>;
  admin: Answer<AdminAnswer>;
};

/** A card's figure: loading (a skeleton in its place), ready, or none to show ("—" with the
 *  screen's purpose). `prompt` is the AI Analyst's question instead of a figure; `purpose` a page
 *  with no figure of its own. */
export type HomeFigure =
  | { kind: "figure"; status: "loading" }
  | { kind: "figure"; status: "ready"; value: string; label: string; period: string | null }
  | { kind: "figure"; status: "none"; value: "—"; label: string; period: null }
  | { kind: "prompt"; label: string }
  | { kind: "purpose" };

/** The executive KPI each card shows. */
const EXEC_KPI: Readonly<Record<string, string>> = { "/formulary": "compliance", "/spend": "losses", "/revenue": "sales", "/executive": "margin_pct" };

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** An executive KPI on its card: money in the one unit every Home card prints it in (crore or
 *  lakh, kpiFormat inr, so the cards compare at a glance), or a % to two decimals. */
const execShort = (k: ExecKpi): string | null => (!isNum(k.value) ? null : k.unit === "inr" ? inr(k.value) : k.unit === "pct" ? pct(k.value) : num(k.value));

type Read = { value: string | null; label: string; period: string | null };

function read(href: string, a: HomeAnswers): Read | "loading" | null {
  const source = FIGURE_SOURCE[href];
  if (!source) return null;
  const ans = a[source];
  if (ans.status === "loading") return "loading";
  if (ans.status === "error" || !ans.data) return null;
  switch (source) {
    case "executive": {
      const d = a.executive.data!;
      const k = d.kpis.find((x) => x.key === EXEC_KPI[href]);
      return k ? { value: execShort(k), label: k.label, period: d.scope.month_label ?? null } : null;
    }
    case "windows": {
      const w = a.windows.data!;
      if (href === "/inventory") {
        const at = snapshotLabel(w.inventory_snapshot);
        return { value: isNum(w.stock_value) ? inr(w.stock_value) : null, label: "Stock value at cost", period: at || null };
      }
      const sales = w.windows.sales;
      return { value: sales?.months ? `${sales.months}` : null, label: sales?.months === 1 ? "month of sales to download" : "months of sales to download", period: spanText(sales) };
    }
    case "procurement": {
      const t = a.procurement.data!.totals;
      return { value: isNum(t?.spend) ? inr(t.spend) : null, label: "Purchase-order spend", period: spanText(a.windows.data?.windows.po) };
    }
    case "consumption": {
      const t = a.consumption.data!.totals;
      return { value: isNum(t?.cost) ? inr(t.cost) : null, label: "Internal consumption cost", period: spanText(a.windows.data?.windows.consumption) };
    }
    case "forecasting": {
      const lines = a.forecasting.data!.reorder?.reorder_lines;
      return { value: isNum(lines) ? num(lines) : null, label: "Lines to order", period: "the full requisition" };
    }
    case "admin": {
      const users = a.admin.data!.users;
      return { value: Array.isArray(users) ? num(users.length) : null, label: users?.length === 1 ? "account waiting for approval" : "accounts waiting for approval", period: null };
    }
  }
}

/** The figure of the card for `href`; `purpose` is the screen's own words (the menu's title),
 *  said when its figure is missing. */
export function figureOf(href: string, purpose: string | undefined, answers: HomeAnswers): HomeFigure {
  if (href === PROMPT_HREF) return { kind: "prompt", label: purpose ?? "Ask about the figures in plain words" };
  if (!FIGURE_SOURCE[href]) return { kind: "purpose" };
  const r = read(href, answers);
  if (r === "loading") return { kind: "figure", status: "loading" };
  if (!r || r.value == null) return { kind: "figure", status: "none", value: "—", label: purpose ?? r?.label ?? "", period: null };
  return { kind: "figure", status: "ready", value: r.value, label: r.label, period: r.period };
}
