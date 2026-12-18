// The design tokens (DESIGN.md at the repo root is normative): one source for TypeScript, mirrored
// by the @theme block in src/app/globals.css, which gives Tailwind its classes (bg-surface,
// text-sub, rounded-card, shadow-overlay …). SVG charts, MUI's theme and inline styles read the
// values here; tests/dashboard/designTokens checks that the two copies agree and that every text
// pair DESIGN.md allows reads at WCAG AA.
//
// Names are DESIGN.md's, kebab-case, so a token reads the same in the doc, the CSS and here.
// Light theme only, by HCG's decision: there is no dark set.

/** Every colour, by its DESIGN.md name. Round 3 (15-12-2026, the user's words: "pure white and
 *  one other colour", "sharper"): every surface is white, the greys are neutral zinc (the logo's
 *  #3F3F46 family), and the one accent is HCG magenta, the pink of the G in HCG's logo. */
export const COLORS = {
  // Grounds: everything is white; three neutral steps for wells, hover and selection.
  surface: "#FFFFFF",
  "surface-sunk": "#FAFAFA",
  "surface-tint": "#F4F4F5",
  selected: "#EFEFF2",
  skeleton: "#EBEBEE",
  // Words (WCAG on white: ink 14.89, ink-2 10.44, sub 6.04, placeholder 4.83; faint 2.56 is never text)
  ink: "#27272A",
  "ink-2": "#3F3F46",
  sub: "#62626A",
  placeholder: "#71717A",
  faint: "#A1A1AA",
  // Lines: hairlines in place of shadows. `line` divides inside a card, `rule` frames a surface,
  // `rule-strong` frames a chip, a secondary button or the segmented control, `field-edge` (3.66:1)
  // is the edge of anything typed into.
  line: "#F0F0F2",
  rule: "#E4E4E7",
  "rule-strong": "#D4D4D8",
  "field-edge": "#85858D",
  // The one primary action: charcoal (white on it 14.89:1), so the accent stays rare.
  primary: "#27272A",
  "primary-hover": "#3F3F46",
  // The one accent: HCG magenta (the logo's G, exactly). A mark only (3.80:1 on white): the active
  // tab's underline, a narrowed chip's frame, the focus ring. `accent-deep` is the accent as words
  // and icons (6.12:1 on white, 5.41:1 on the tint) and the AI launcher's fill; `accent-tint` is
  // the selected wash. Never data: no chart, legend, heat map or status wears it.
  accent: "#E6457F",
  "accent-deep": "#B5285F",
  "accent-hover": "#9A204F",
  "accent-tint": "#FEEDF0",
  // Status: a mark tone, the tone its words wear, its wash. Coral means bad and nothing else.
  good: "#057558",
  "good-tint": "#E6F1EC",
  watch: "#E2C06D",
  "watch-ink": "#8C6420",
  "watch-tint": "#F8F0DC",
  bad: "#D3775E",
  "bad-ink": "#A04E38",
  "bad-tint": "#F7E9E3",
  // Chart hues (DESIGN.md "Chart hues", round 2, 14-12-2026): ten pastel families, each a FILL (bars,
  // segments, slices, cells, chips: charcoal ink reads on it at 5.7–9.6:1), an EDGE (a bar's cap, a
  // segment's outline, a line, a dot's ring: ≥ 3.36:1 on white and surface-sunk) and an INK (the hue as
  // words: ≥ 4.5:1 on white, surface-sunk and its tint). One job per family, the same on every screen.
  "chart-sky": "#95C1E1",
  "chart-sky-edge": "#4188B6",
  "chart-sky-ink": "#216188",
  "chart-sage": "#A2D9BD",
  "chart-sage-edge": "#418F6C",
  "chart-sage-ink": "#057558",
  "chart-butter": "#F8E4A7",
  "chart-butter-edge": "#A38131",
  "chart-butter-ink": "#8C6420",
  "chart-coral": "#E5A18F",
  "chart-coral-edge": "#C4664C",
  "chart-coral-ink": "#A04E38",
  "chart-lavender": "#BAB0DD",
  "chart-lavender-edge": "#7F6EAF",
  "chart-lavender-ink": "#5F4F8A",
  "chart-rose": "#E5B5C6",
  "chart-rose-edge": "#A8607D",
  "chart-rose-ink": "#83425D",
  "chart-apricot": "#F7CBA1",
  "chart-apricot-edge": "#B96E34",
  "chart-apricot-ink": "#825023",
  "chart-aqua": "#B8E9EA",
  "chart-aqua-edge": "#308C91",
  "chart-aqua-ink": "#13676F",
  "chart-stone": "#E4DDD4",
  "chart-stone-edge": "#8C847A",
  "chart-stone-ink": "#645D56",
  "chart-mist": "#C5D3DC",
  "chart-mist-edge": "#6D7D87",
  "chart-mist-ink": "#4E5D67",
  // What HCG's list proposes (margin possible, suggested spend): the pale whole behind what was
  // earned, drawn with a dashed coral edge.
  "chart-coral-wash": "#FBE2D9",
  // Heat-map ramps: five solid steps from a whisper up to the family fill (step 5 = the fill).
  "ramp-coral-1": "#FAECE9",
  "ramp-coral-2": "#F5D9D2",
  "ramp-coral-3": "#EFC7BC",
  "ramp-coral-4": "#EAB4A5",
  "ramp-coral-5": "#E5A18F",
  "ramp-sage-1": "#ECF7F2",
  "ramp-sage-2": "#DAF0E5",
  "ramp-sage-3": "#C7E8D7",
  "ramp-sage-4": "#B5E1CA",
  "ramp-sage-5": "#A2D9BD",
  "ramp-sky-1": "#EAF3F9",
  "ramp-sky-2": "#D5E6F3",
  "ramp-sky-3": "#BFDAED",
  "ramp-sky-4": "#AACDE7",
  "ramp-sky-5": "#95C1E1",
  // A chart's value gridlines (decoration, 1.19:1 on white); the zero baseline is `rule`.
  gridline: "#EBEBEE",
  // A bar's track (only where a bar is a share of a whole).
  "bar-track": "#F2F2F4",
  // The flat dim behind a drawer, a dialog or the phone menu (a wash, so it carries its alpha; no blur)
  scrim: "rgba(24,24,27,0.32)",
} as const;

export type ColorName = keyof typeof COLORS;

/** The chart families, each a fill, an edge and an ink (COLORS `chart-<family>`, `-edge`, `-ink`). */
export const CHART_FAMILIES = ["sky", "rose", "butter", "sage", "coral", "aqua", "apricot", "lavender", "stone", "mist"] as const;
export type ChartFamily = (typeof CHART_FAMILIES)[number];

/** A family's three steps: the pastel fill a mark is, the edge that carries its meaning against
 *  the card (caps, outlines, lines, rings, the selected month), the ink its words wear. */
export type FamilySteps = { fill: string; edge: string; ink: string };
export const FAMILY = Object.fromEntries(CHART_FAMILIES.map((f) => [f, {
  fill: COLORS[`chart-${f}`], edge: COLORS[`chart-${f}-edge`], ink: COLORS[`chart-${f}-ink`],
}])) as Record<ChartFamily, FamilySteps>;

/** Things with no hue of their own (vendors, suppliers, categories, an AI answer's series), in
 *  the order that keeps every neighbouring pair widest for every reader, on fills and edges
 *  (round2/palette/series_order.py, all 5,040 orders with sky first). Taken in order, never
 *  cycled: a ninth thing goes to "+N more". tests/dashboard/chartPalette guards it. */
export const SERIES_NAMES: readonly ChartFamily[] = ["sky", "rose", "butter", "sage", "coral", "aqua", "apricot", "lavender"];
/** The series' fills, in order. */
export const SERIES: readonly string[] = SERIES_NAMES.map((f) => FAMILY[f].fill);
/** The series' edges, in order (lines, outlines). */
export const SERIES_EDGE: readonly string[] = SERIES_NAMES.map((f) => FAMILY[f].edge);

export type Ramp = readonly [string, string, string, string, string];
const rampOf = (f: "coral" | "sage" | "sky"): Ramp =>
  [1, 2, 3, 4, 5].map((i) => COLORS[`ramp-${f}-${i}` as ColorName]) as unknown as Ramp;
/** The heat-map ramps, lightest first: coral (a one-measure map, and "worse"), sage ("better"),
 *  sky (a one-measure column on Other analytics). */
export const RAMPS: Record<"coral" | "sage" | "sky", Ramp> = { coral: rampOf("coral"), sage: rampOf("sage"), sky: rampOf("sky") };

/** Radii by job (px): a mark (badge, tooltip, icon chip), a control (button, input, chip,
 *  popover, menu row) and a card (card, panel, table frame, notice). "Sharp, not square" (the
 *  user, 15-12-2026): a little round, each step inside the next (mark < control < card), with the
 *  crispness kept in the hairline frames. Nothing in src/ is rounder than a card except the round
 *  things (avatar, status dots, radios, the spinner, the donut). Chart marks and drawers are
 *  square (0). */
export const RADII = { mark: 4, control: 6, card: 10 } as const;

/** The one shadow, for what floats over the page (drawers, popovers, menus, dialogs, toasts, the
 *  AI launcher). A resting surface has a 1px `rule` frame and no shadow. */
export const SHADOWS = {
  overlay: "0 8px 24px -8px rgba(24,24,27,0.18), 0 2px 6px -2px rgba(24,24,27,0.08)",
} as const;

/** One easing, and how long each kind of change takes (ms). */
export const EASE = "cubic-bezier(.22,1,.36,1)";
export const DURATION = { press: 120, state: 180, popover: 240, drawer: 300, appear: 160, tween: 200 } as const;

/** The one family (next/font writes --font-figtree on <html>), and the monospace for SQL only. */
export const FONT_SANS = "var(--font-sans)";
export const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export type TypeRole = { size: number; line: number; weight: number; tracking?: string; tabular?: boolean };

/** The type roles (px). Nothing a person reads is under 12px; ticks and legends may be 11px. */
export const TYPE = {
  tick: { size: 11, line: 14, weight: 500, tabular: true },
  meta: { size: 12, line: 16, weight: 500, tabular: true },
  "body-sm": { size: 13, line: 18, weight: 400, tabular: true },
  body: { size: 14, line: 20, weight: 400 },
  section: { size: 15, line: 20, weight: 600 },
  title: { size: 18, line: 22, weight: 600 },
  "page-title": { size: 20, line: 24, weight: 600, tracking: "-0.01em" },
  display: { size: 26, line: 30, weight: 600, tracking: "-0.015em" },
  prose: { size: 16, line: 26, weight: 400 },
  "prose-compact": { size: 15, line: 24, weight: 400 },
  figure: { size: 26, line: 28, weight: 600, tracking: "-0.01em", tabular: true },
  "figure-hero": { size: 34, line: 36, weight: 600, tracking: "-0.02em", tabular: true },
} as const satisfies Record<string, TypeRole>;

export type TypeName = keyof typeof TYPE;
