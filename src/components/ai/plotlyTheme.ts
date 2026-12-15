// How every chart the assistant produces LOOKS: on screen (PlotlyChart) and in the PDF export.
//
// The backend picks the chart type and the encodings (charts.py); this file gives the result the
// dashboards' chart craft (DESIGN.md "Chart panel and card", "AI chat: colour"), so an answer about
// a dashboard looks like that dashboard:
//   - colour by MEANING, else by the answer series (answerColours.ts, round 4: "the AI chat cards
//     and tables are orange only"): a series that names a meaning the dashboards colour
//     (formulary, out of formulary, non-formulary hatched, consumables, IP, OP, margin, cost,
//     scheme, cash & TPA, generic, branded, money missed) wears that family; other series take
//     ANSWER_SERIES in order (never coral, which means bad); ONE series over 2–8 named categories
//     (vendors, units) gives each category its family, one over time or a long ranking is sky;
//     pie slices, treemap tiles, funnel stages and scatter groups by meaning, else in that order. Each bar is
//     outlined 1px in its edge, each line drawn in its edge at 2px with dots of its fill ringed in
//     the edge, a pie's slices parted by 2px of white with their figures in ink, a waterfall's
//     rises sage, falls coral and totals stone, a heat-map on the sky ramp (coral when it measures
//     money missed; sage and coral either side of a middle); a rate (compliance %, share %) LINE
//     is ink, a rate drawn as bars is coloured as any measure; a colour the backend chose on
//     purpose is kept;
//   - Figtree throughout, ticks in the neutral grey at 11px, values printed past the bar end in ink,
//     the value gridlines in the pale gridline token, 1px; square bar ends (barcornerradius 0);
//     the hover box white with a rule border and ink words, as the dashboards' readouts;
//   - plain words: a trace called `net_sales` reads "Net sales" in the legend and the hover box;
//   - the legend above the plot, left-aligned; on a narrow chart, labels above the bars and at
//     most four value ticks; never taller than 60% of the reading area.
// It is applied OVER the backend's layout: its font, hover box, legend and tick colours used to
// win (its own face, a white hover box, ticks at 3.15:1).
//
// No React and no browser: tests/chat/chartTheme.test.mjs runs this file under `node --test`.
import { humanLabel, hospitalise, kindOf } from "@/lib/aiFormat";
import { COLORS, FAMILY, RAMPS, TYPE, type ChartFamily } from "@/styles/tokens";
import { ANSWER_SERIES, familiesFor, huePerCategory, meansBad, meaningOf, type Slot } from "./answerColours";
import { T } from "./theme";

/** Plotly's figure, as loosely as the backend sends it. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Figure = { data: any[]; layout?: any };

/** The family charts are drawn in when the page's own (next/font's Figtree) cannot be read. */
export const FONT_FALLBACK = "Figtree, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** The family the page sets as --font-sans: next/font's generated Figtree names, then its
 *  metric-matched fallback. Plotly writes a family into each SVG text, so it needs the names. */
export function chartFont(): string {
  if (typeof document === "undefined") return FONT_FALLBACK;
  const f = getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim();
  return f || FONT_FALLBACK;
}

/** The colours charts.py reaches for by default. Seeing one of these means "nobody chose
 *  this"; a deliberate colour (a red for an alert, a green for a target) is left alone. */
const BACKEND_PALETTE = ["#3b5bdb", "#12b886", "#e0992f", "#e8604a", "#7048e8", "#0ea5e9",
  "#0ca678", "#d9663e", "#748ffc", "#f06595", "#22b8cf", "#82c91e"] as const;
const BACKEND_DEFAULTS = new Set<string>(BACKEND_PALETTE);
const isDefault = (c: unknown) => typeof c === "string" && BACKEND_DEFAULTS.has(c.toLowerCase());
/** A per-point colour list the backend filled from its palette (a funnel's stages, a scatter
 *  coloured by a group): every entry one of its defaults. */
const isDefaultList = (c: unknown): c is string[] => Array.isArray(c) && c.length > 0 && c.every(isDefault);
/** A default's place in the backend's palette: the k-th default becomes the k-th answer hue, so
 *  the same group keeps the same hue across the points that share it. */
const paletteIndex = (c: string) => BACKEND_PALETTE.indexOf(c.toLowerCase() as (typeof BACKEND_PALETTE)[number]);

/** A narrow chart (a phone, the pop-up): labels above the bars, at most four value ticks. */
export const NARROW_PX = 520;
/** A chart takes about this share of the reading area's height, so an answer's first screen
 *  holds the question, the answer, the chart and the sources line under it (at 1440×900), and a
 *  chart in the pop-up stays well within 60% of it... */
export const MAX_SHARE = 0.38;
/** ...but a horizontal bar never gets thinner than this (px per category). */
const MIN_BAND = 22;
/** A narrow horizontal bar's row: its label (12px) above the bar, 22–40px a row, the bar 8–16px
 *  of it; rows shrink toward 22px to keep the chart inside its share of the reading area. */
const NARROW_ROW = { min: 22, max: 40, label: 14 } as const;
/** The narrow chart's top and bottom margins (the value ticks sit in the bottom one). */
const NARROW_MARGIN = { t: 8, b: 32 } as const;
function narrowRow(n: number, room?: number): { row: number; bar: number } {
  const fitted = room ? Math.floor((room * MAX_SHARE - NARROW_MARGIN.t - NARROW_MARGIN.b) / Math.max(n, 1)) : NARROW_ROW.max;
  const row = Math.min(NARROW_ROW.max, Math.max(NARROW_ROW.min, fitted));
  return { row, bar: Math.min(16, Math.max(8, row - NARROW_ROW.label)) };
}

/** The answer series' fills and edges, in order. */
const ANSWER_FILLS: readonly string[] = ANSWER_SERIES.map((f) => FAMILY[f].fill);
const ANSWER_EDGES: readonly string[] = ANSWER_SERIES.map((f) => FAMILY[f].edge);
/** A part's colour past the eighth answer hue: a paler step of the hues rather than one again. */
function mix(hex: string, pct: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c + (255 - c) * pct);
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}
/** The `i`-th part (a slice, a stage, a group) by position: its hue, paler past the eighth, and
 *  the hue's own edge. */
const partFill = (i: number) => (i < ANSWER_FILLS.length ? ANSWER_FILLS[i] : mix(ANSWER_FILLS[i % ANSWER_FILLS.length], 0.45));
const partEdge = (i: number) => ANSWER_EDGES[i % ANSWER_EDGES.length];
/** Named parts (a pie's slices, one series' categories): each by its meaning, else the answer
 *  series; past the eighth by position, paler. */
function partsFor(labels: readonly unknown[]): { fills: string[]; edges: string[]; hatched: boolean[] } {
  const slots = familiesFor(labels.slice(0, ANSWER_FILLS.length));
  const at = (i: number): { fill: string; edge: string; hatched: boolean } => {
    const s: Slot | undefined = slots[i];
    return s ? { fill: FAMILY[s.family].fill, edge: FAMILY[s.family].edge, hatched: !!s.hatched } : { fill: partFill(i), edge: partEdge(i), hatched: false };
  };
  const parts = labels.map((_, i) => at(i));
  return { fills: parts.map((p) => p.fill), edges: parts.map((p) => p.edge), hatched: parts.map((p) => p.hatched) };
}

/** A waterfall's three kinds of step, as the dashboards' margin bridge draws them: a rise in
 *  sage, a fall in coral, a total in stone; each outlined in its edge. */
const WATERFALL_STEPS = { increasing: "sage", decreasing: "coral", totals: "stone" } as const satisfies Record<string, ChartFamily>;

/** A bar's hatch: 1px lines of its edge at 45° over its fill (DESIGN.md "The Edge Rule"); per part
 *  (a pie's slices, one series' categories) the shape and the edge are lists, "" for no hatch. */
const hatchOf = (edge: string | string[], shape: string | string[] = "/") => ({ shape, fgcolor: edge, fillmode: "overlay", size: 6, solidity: 0.15 });

/** A Plotly colorscale from a ramp's steps (lightest first), white at 0. */
const scaleOf = (steps: readonly string[]): [number, string][] =>
  [[0, COLORS.surface], ...steps.map((c, i): [number, string] => [(i + 1) / steps.length, c])];
/** Coral (worse) through white to sage (better), for a heat-map the backend centred on a middle. */
const DIVERGING: [number, string][] = [
  ...[...RAMPS.coral].reverse().map((c, i): [number, string] => [(i / 5) * 0.5, c]),
  [0.5, COLORS.surface],
  ...RAMPS.sage.map((c, i): [number, string] => [0.5 + ((i + 1) / 5) * 0.5, c]),
];
/** Plotly's own diverging scales, by name: a backend that asks for one gets the app's. */
const DIVERGING_NAMES = new Set(["rdbu", "rdylgn", "rdylbu", "piyg", "prgn", "brbg", "puor", "rdgy", "picnic", "portland"]);
const isDiverging = (t: any) => t.zmid != null || (typeof t.colorscale === "string" && DIVERGING_NAMES.has(t.colorscale.toLowerCase()));

/** A trace that draws a rate (compliance %, share %), whatever it is called. */
const isRate = (t: any) => typeof t?.name === "string" && ["pct", "pct2"].includes(kindOf(t.name));
/** A rate drawn as a line (HCG's "% line on the bar tops"): ink, and no series slot. A rate drawn
 *  as bars ("compliance % by unit") is a measure like any other and takes a family. */
const isRateLine = (t: any) => isRate(t) && (t?.type ?? "scatter") === "scatter";
/** Trace types that colour their named parts (slices, tiles) from one list, `marker.colors`. */
const PART_TYPES = new Set(["pie", "treemap"]);

/** `…<extra>net_sales</extra>` → `…<extra>Net sales</extra>`. */
const plainExtra = (tpl: unknown) =>
  typeof tpl === "string" ? tpl.replace(/<extra>([^<]+)<\/extra>/g, (_m, name: string) => `<extra>${humanLabel(name)}</extra>`) : tpl;

/** Trace types that are a series in one colour (the others colour their parts, or a scale). */
const SERIES_TYPES = new Set(["bar", "scatter", "box", "histogram", "violin"]);
/** A trace whose colour nobody chose: the backend's defaults, or none at all (Plotly would fall
 *  back to its colorway). A colour chosen on purpose (a red for an alert) is kept. */
const unchosen = (t: any) => {
  const m = t?.marker?.color, l = t?.line?.color;
  return (m == null || isDefault(m)) && (l == null || isDefault(l));
};
/** A bar trace's categories, and the type of the axis they sit on. */
const categoriesOf = (t: any, layout: any): { cats: any[] | null; type?: string } =>
  t.orientation === "h"
    ? { cats: Array.isArray(t.y) ? t.y : null, type: layout?.yaxis?.type }
    : { cats: Array.isArray(t.x) ? t.x : null, type: layout?.xaxis?.type };
/** The figure's title in words, or "". */
const titleOf = (layout: any) => String(layout?.title?.text ?? layout?.title ?? "");

/** The traces in the app's palette and words, without changing the original. `layout` is the
 *  backend's, read for its title and axis types. */
export function themed(data: any[], { font = FONT_FALLBACK, layout }: { font?: string; layout?: any } = {}): any[] {
  // The series: a meaning keeps its family; the others take the answer series in order.
  const measures = data.filter((t) => !isRateLine(t) && SERIES_TYPES.has(t?.type ?? "scatter"));
  const slots = new Map<any, Slot>(familiesFor(measures.map((t) => t?.name)).map((s, i) => [measures[i], s]));
  const single = measures.length === 1;

  return data.map((tr: any) => {
    const t = { ...tr, marker: { ...(tr.marker || {}) } };
    if (typeof t.name === "string") t.name = humanLabel(t.name);
    if (t.hovertemplate) t.hovertemplate = plainExtra(t.hovertemplate);
    const slot = slots.get(tr);

    if (isRateLine(tr)) {
      // A rate rides on the bars as an ink line (HCG's "% line on the bar tops").
      t.line = { ...(t.line || {}), color: T.ink };
      t.marker.color = T.ink;
    } else if (PART_TYPES.has(t.type) && (t.marker.colors == null || isDefaultList(t.marker.colors))) {
      // Slices and tiles by meaning (a formulary split: sage, coral, hatched stone), else the
      // answer series.
      const p = partsFor(Array.isArray(t.labels) ? t.labels : (t.values || []).map((_: unknown, i: number) => i));
      t.marker.colors = p.fills;
      if (p.hatched.some(Boolean)) t.marker.pattern = hatchOf(p.edges, p.hatched.map((h) => (h ? "/" : "")));
    } else if (isDefaultList(t.marker.color)) {
      // Per-point colours (a funnel's stages, a scatter coloured by a group): the k-th default to
      // the k-th answer hue, each mark outlined (a dot ringed) in that hue's edge.
      const idx = t.marker.color.map(paletteIndex);
      t.marker.color = idx.map(partFill);
      t.marker.line = { ...(t.marker.line || {}), color: idx.map(partEdge), width: 1 };
    } else if (slot && unchosen(tr)) {
      const { cats, type } = t.type === "bar" ? categoriesOf(tr, layout) : { cats: null, type: undefined };
      if (single && !meaningOf(tr.name) && huePerCategory(cats, type)) {
        // ONE series over a few named categories (vendors, units): a family per category, by its
        // meaning where it has one, each bar outlined in its edge. Over time or a long ranking,
        // the series keeps one calm family (below).
        const p = partsFor(cats!);
        t.marker.color = p.fills;
        t.marker.line = { ...(t.marker.line || {}), color: p.edges, width: 1 };
        if (p.hatched.some(Boolean)) t.marker.pattern = hatchOf(p.edges, p.hatched.map((h) => (h ? "/" : "")));
      } else {
        const c = FAMILY[slot.family];
        t.marker.color = c.fill;
        if (t.type === "bar" || t.type === "histogram") t.marker.line = { ...(t.marker.line || {}), color: c.edge, width: 1 };
        if (t.type === "bar" && slot.hatched) t.marker.pattern = hatchOf(c.edge);
        if (t.type === "box" || t.type === "violin") { t.line = { ...(t.line || {}), color: c.edge, width: 1 }; t.fillcolor = c.fill; }
        if ((t.type ?? "scatter") === "scatter") {
          // A line in its edge at 2px; its dots the fill, ringed in the edge; an area in the fill.
          t.line = { ...(t.line || {}), color: c.edge, width: 2 };
          t.marker.line = { ...(t.marker.line || {}), color: c.edge, width: 1 };
          if (t.fill && t.fill !== "none") t.fillcolor = c.fill;
        }
      }
    }

    if (PART_TYPES.has(t.type)) {
      // 2px of white between slices and tiles; each one's figure in ink, which reads on every pastel.
      t.marker.line = { ...(t.marker.line || {}), color: COLORS.surface, width: 2 };
      t.textfont = { ...(t.textfont || {}), color: T.ink };
      t.insidetextfont = { ...(t.insidetextfont || {}), color: T.ink };
    }
    if (t.type === "waterfall") {
      for (const [k, fam] of Object.entries(WATERFALL_STEPS)) {
        const step = tr[k];
        if (step?.marker?.color != null && !isDefault(step.marker.color)) continue; // a colour chosen on purpose stays
        t[k] = { ...(step || {}), marker: { ...(step?.marker || {}), color: FAMILY[fam].fill, line: { color: FAMILY[fam].edge, width: 1 } } };
      }
      t.connector = { ...(t.connector || {}), line: { ...(t.connector?.line || {}), color: COLORS["chart-stone-edge"], width: 1 } };
    }
    if (t.type === "funnel") {
      // Stage figures sit inside the pastel bars: in ink, as on a pie.
      t.textfont = { ...(t.textfont || {}), color: T.ink };
      t.insidetextfont = { ...(t.insidetextfont || {}), color: T.ink };
      t.connector = { ...(t.connector || {}), fillcolor: COLORS.gridline };
    }
    if (t.type === "heatmap") {
      // Solid ramp steps (the cells' figures stay ink): one measure on the sky ramp, money missed
      // on the coral one; a backend's diverging scale becomes coral (worse) through white to sage.
      const bad = meansBad(tr.name) || meansBad(titleOf(layout));
      t.colorscale = isDiverging(tr) ? DIVERGING : scaleOf(bad ? RAMPS.coral : RAMPS.sky);
      t.reversescale = false;
    }

    if (t.type === "bar") {
      // Square bar ends, whatever the backend asked for (DESIGN.md "The Four Pixels Rule": chart
      // marks are square), as the dashboards' bars.
      t.marker.cornerradius = 0;
      // Values print past the bar's end, on the card, in ink: never inside a mark.
      if (t.text != null && t.textposition !== "none") { t.textposition = "outside"; t.cliponaxis = false; }
    }
    if (t.text != null || t.textfont) t.textfont = { ...(t.textfont || {}), family: font, size: TYPE.meta.size, color: T.ink };
    // Straight segments between points: on a six-point monthly series a spline draws peaks and
    // dips between months that are not in the data.
    if (t.type === "scatter" && t.line?.shape === "spline") t.line = { ...t.line, shape: "linear" };
    return t;
  });
}

/** The categories of the first horizontal bar trace, or null. */
const horizontalCategories = (data: any[]): any[] | null => {
  const t = data?.[0];
  return t?.type === "bar" && t.orientation === "h" && Array.isArray(t.y) ? t.y : null;
};

/** The chart's height: what it needs for its categories, capped at a share of the reading area
 *  (`room`, px) but never so low that a horizontal bar thins under MIN_BAND. */
export function chartHeight(figure: Figure, { room, narrow }: { room?: number; narrow?: boolean } = {}): number {
  const cats = horizontalCategories(figure.data);
  if (cats && narrow) return cats.length * narrowRow(cats.length, room).row + NARROW_MARGIN.t + NARROW_MARGIN.b;
  const want = cats ? Math.min(Math.max(cats.length * 30 + 70, 220), 720) : 380;
  if (!room) return want;
  const floor = cats ? cats.length * MIN_BAND + 40 : 240;
  return Math.max(Math.min(want, Math.round(room * MAX_SHARE)), Math.min(floor, want));
}

/** The backend's axis under the theme's: it may set its ranges, ticks' text and size, but the
 *  colours, the face and the gridlines are the app's. */
function axis(over: any, { font, grid, narrowValue }: { font: string; grid: boolean; narrowValue: boolean }) {
  const o = over || {};
  const title = typeof o.title === "string" ? { text: o.title } : (o.title || {});
  const out: any = {
    ...o,
    showgrid: o.showgrid === false ? false : grid,
    gridcolor: COLORS.gridline, gridwidth: 1, zeroline: false, zerolinecolor: COLORS.rule, zerolinewidth: 1,
    showline: false, linecolor: COLORS.rule, ticks: "", automargin: true,
    tickfont: { ...(o.tickfont || {}), family: font, color: T.mut, size: Math.max(TYPE.tick.size, Number(o.tickfont?.size) || TYPE.tick.size) },
    title: { ...title, font: { ...(title.font || {}), family: font, color: T.mut, size: TYPE.meta.size } },
  };
  if (narrowValue) {
    // At most four value ticks: keep every other of the backend's, or let Plotly pick four.
    if (Array.isArray(o.tickvals) && o.tickvals.length > 4) {
      const step = Math.ceil(o.tickvals.length / 4);
      const keep = (_: unknown, i: number) => i % step === 0;
      out.tickvals = o.tickvals.filter(keep);
      if (Array.isArray(o.ticktext)) out.ticktext = o.ticktext.filter(keep);
    } else if (!o.tickvals) out.nticks = 4;
  }
  return out;
}

/** The layout the chart is drawn with: the backend's, under the app's chart craft.
 *  `width` is the chart's own width and `room` the reading area's height (px), when known. */
export function themedLayout(figure: Figure, { font = FONT_FALLBACK, width, room }: { font?: string; width?: number; room?: number } = {}): any {
  const src = figure.layout || {};
  const cats = horizontalCategories(figure.data);
  const narrow = width != null && width < NARROW_PX;
  const height = chartHeight(figure, { room, narrow });

  const layout: any = {
    autosize: true,
    bargap: 0.34,
    hovermode: cats ? "closest" : "x unified",
    colorway: ANSWER_FILLS,
    ...src,
    height,
    // Square bar ends, as the dashboards' bars (DESIGN.md "Four Pixels": chart marks are square).
    barcornerradius: 0,
    // The backend reserves 56px at the top for a title the card replaces and 62px at the foot
    // for a legend that now sits above the plot: keep a little air (the axes' automargin makes
    // room for their ticks), or room for the legend on top.
    margin: { l: 8, r: 24, ...(src.margin || {}), b: 8, t: src.showlegend ? 36 : 14 },
    font: { ...(src.font || {}), family: font, size: TYPE.meta.size, color: T.ink2 },
    hoverlabel: { bgcolor: T.surface, bordercolor: T.line, font: { family: font, size: TYPE.meta.size, color: T.ink } },
    legend: {
      ...(src.legend || {}),
      orientation: "h", x: 0, xanchor: "left", y: 1, yanchor: "bottom",
      font: { family: font, size: TYPE.tick.size, color: T.mut },
    },
    // The card supplies the title and the ground.
    title: undefined,
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
  };
  // A pie that prints its labels beside its slices needs no legend: the legend sat on the labels.
  if (figure.data?.some((t: any) => t?.type === "pie" && String(t.textinfo ?? "").includes("label"))) layout.showlegend = false;
  // Every axis, the second y included. Gridlines only across the measure axis.
  for (const key of new Set(["xaxis", "yaxis", ...Object.keys(src).filter((k) => /^[xy]axis\d*$/.test(k))])) {
    const isX = key.startsWith("x");
    const valueAxis = cats ? isX : !isX;
    layout[key] = axis(src[key], { font, grid: valueAxis && !/\d/.test(key), narrowValue: narrow && valueAxis });
  }

  if (cats && narrow) {
    // Labels above the bars, as the dashboards' top-lists have them: the category axis gives up
    // its labels (and their width) and each bar gets an annotation sitting on its top edge.
    const { row, bar } = narrowRow(cats.length, room);
    layout.margin = { ...layout.margin, l: 4, ...NARROW_MARGIN };
    layout.bargap = 1 - bar / row;
    layout.yaxis = { ...layout.yaxis, showticklabels: false, automargin: false };
    layout.annotations = [
      ...(src.annotations || []),
      ...cats.map((c) => ({
        x: 0, xref: "paper", xanchor: "left", y: c, yref: "y", yanchor: "bottom", yshift: bar / 2,
        text: String(c), showarrow: false, align: "left", font: { family: font, size: TYPE.meta.size, color: T.ink },
      })),
    ];
  }
  return layout;
}

/** The figure in the app's palette and words, for the PDF export. */
export function themeFigure(figure: Figure): { data: any[]; layout: any } {
  const layout = { ...(figure.layout || {}) };
  if (layout.title?.text) layout.title = { ...layout.title, text: hospitalise(String(layout.title.text)) };
  return { data: themed(figure.data || [], { layout: figure.layout }), layout };
}
