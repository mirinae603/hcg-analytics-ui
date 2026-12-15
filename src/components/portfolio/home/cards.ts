// Home's cards (DESIGN.md "Home"): one KPI card per top-level menu entry, built from the menu alone
// (layout/sidebarNav buildMenu, as layout/useMenu builds it for the viewer), each in its own pastel
// family, laid out as one screen of rows on a desktop. A screen added to the menu gets a card, a
// family and a place with nothing else to change.
//
//   homeGroups  — the menu's groups as cards: every entry but Home, its family, its sub-screens.
//   homeLayout  — the fit-mode grid: each group's cards over rows of at most four, a card's span of
//                 the 12 columns, and the grid-template-rows that gives every card row one share.
//   fitChips    — how many sub-screen chips fit a card's lines, with "+N more" for the rest.
//
// Pure (no React, relative imports only): tests/dashboard/homeCards checks it.
import { CHART_FAMILIES, COLORS, FAMILY, type ChartFamily } from "../../../styles/tokens";
import type { NavGroup, NavItem, NavLeaf } from "../../../layout/sidebarNav";

// ─────────────────────────────────────────────────────────────────────────────
// Families
// ─────────────────────────────────────────────────────────────────────────────
/** Each card's family, by its page's href: by meaning where the page has one (formulary sage,
 *  Spend coral because its figure is money missed, revenue sky as IP and one measure); the rest the
 *  order of the 5,040 that keeps cards side by side, and above one another, widest apart for every
 *  reader (CIEDE2000 under the three colour-vision deficiencies: ≥ 10.8 abreast, ≥ 7.6 above;
 *  tests/dashboard/homeCards). Admin is not an analytics screen: it has none (neutral). Coral is
 *  Spend's only: on Home, as on the charts, coral means money missed. */
export const HOME_FAMILY: Readonly<Record<string, ChartFamily | null>> = {
  "/formulary": "sage",
  "/spend": "coral",
  "/revenue": "sky",
  "/executive": "mist",
  "/ai": "apricot",
  "/inventory": "aqua",
  "/procurement": "butter",
  "/consumption": "stone",
  "/forecasting": "lavender",
  "/exports": "rose",
  "/admin": null,
};

/** The hrefs whose card may be coral: the screens whose figure is money missed. */
export const CORAL_HREFS: readonly string[] = ["/spend"];

/** A card's colours: the family's fill (the icon chip, its icon in ink), edge (the chip's frame,
 *  the card's hover frame), ink (the card's head icon in Find a screen, on white) and wash (the header strip: the fill mixed 40% with white, the same
 *  step as a ramp's second, so ink reads on it as on the fill or better). Neutral for none. */
export type CardTone = { family: ChartFamily | null; fill: string; edge: string; ink: string; wash: string };

/** The 40% wash of a fill on white, in CSS (no new hex: it is derived from the tokens). */
export const washOf = (fill: string): string => `color-mix(in srgb, ${fill} 40%, ${COLORS.surface})`;

const NEUTRAL: CardTone = {
  family: null, fill: COLORS["surface-tint"], edge: COLORS["rule-strong"], ink: COLORS["ink-2"], wash: COLORS["surface-sunk"],
};

export function toneOf(family: ChartFamily | null): CardTone {
  if (!family) return NEUTRAL;
  const f = FAMILY[family];
  return { family, fill: f.fill, edge: f.edge, ink: f.ink, wash: washOf(f.fill) };
}

/** The family of every card, in order: its own from HOME_FAMILY; an entry not listed there (a new
 *  screen) takes the first non-coral family no other card uses, so it still has a hue of its own. */
export function familiesFor(hrefs: readonly string[]): (ChartFamily | null)[] {
  const taken = new Set(hrefs.map((h) => HOME_FAMILY[h]).filter((f): f is ChartFamily => !!f));
  const spare = CHART_FAMILIES.filter((f) => f !== "coral" && !taken.has(f));
  return hrefs.map((h) => (h in HOME_FAMILY ? HOME_FAMILY[h] : spare.shift() ?? null));
}

// ─────────────────────────────────────────────────────────────────────────────
// Cards
// ─────────────────────────────────────────────────────────────────────────────
/** One card: its menu entry, its colours, and the sub-screens it links (the entry's children but
 *  the one the card itself opens, such as Overview or Summary; simulated previews are found by the
 *  search, not listed on the card). */
export type HomeCard = { item: NavItem; tone: CardTone; links: NavLeaf[] };
export type HomeGroup = { key: NavGroup["key"]; label: string; cards: HomeCard[] };

const sameHref = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");

export function homeGroups(menu: readonly NavGroup[]): HomeGroup[] {
  const items = menu.flatMap((g) => g.items.filter((i) => i.href !== "/"));
  const families = familiesFor(items.map((i) => i.href));
  const familyOf = new Map(items.map((i, n) => [i.href, families[n]]));
  return menu.map((g) => ({
    key: g.key, label: g.label,
    cards: g.items.filter((i) => i.href !== "/").map((item) => ({
      item,
      tone: toneOf(familyOf.get(item.href) ?? null),
      links: (item.children ?? []).filter((c) => !sameHref(c.href, item.href)),
    })),
  })).filter((g) => g.cards.length > 0);
}

// ─────────────────────────────────────────────────────────────────────────────
// Layout
// ─────────────────────────────────────────────────────────────────────────────
export const GRID_COLS = 12;
/** At most this many cards abreast in fit mode. */
export const MAX_PER_ROW = 4;

/** n cards over the fewest rows of at most `max`, as even as they can be, the fuller rows first:
 *  3 → [3], 7 → [4, 3], 8 → [4, 4], 9 → [3, 3, 3], 10 → [4, 3, 3]. */
export function rowSizes(n: number, max = MAX_PER_ROW): number[] {
  if (n <= 0) return [];
  const rows = Math.ceil(n / max);
  const base = Math.floor(n / rows), extra = n % rows;
  return Array.from({ length: rows }, (_, r) => base + (r < extra ? 1 : 0));
}

/** The fit-mode grid: each card's span (12 ÷ the cards in its row: 3, 4, 6 or 12), by group in
 *  order, and the rows: a label row (auto) before each group's card rows (one share each). */
export type HomeLayout = { spans: number[][]; rows: string; cardRows: number; labels: number };

export function homeLayout(groupSizes: readonly number[], max = MAX_PER_ROW): HomeLayout {
  const parts: string[] = [];
  let cardRows = 0;
  const spans = groupSizes.map((n) => {
    const sizes = rowSizes(n, max);
    parts.push("auto", ...sizes.map(() => "minmax(0,1fr)"));
    cardRows += sizes.length;
    return sizes.flatMap((k) => Array<number>(k).fill(GRID_COLS / k));
  });
  return { spans, rows: parts.join(" "), cardRows, labels: groupSizes.filter((n) => n > 0).length };
}

/** Fit mode holds from this viewport height on Home (globals.css `fit:` with PageFrame
 *  `fitShort`); below FIT_TALL_H (the `fitshort:` band) the card draws its compact sizes. */
export const FIT_SHORT_H = 600;
export const FIT_TALL_H = 760;

/** The fit-mode measures (px) the grid and the card are drawn with: the header strip, the body's
 *  figure and label, the chips, the gaps. HomeGrid and HomeCard use the same numbers as classes
 *  (the compact ones under `fitshort:`); the test keeps a card row at least its CARD_MIN_H tall
 *  from 600px to 900px. */
export type HomePx = {
  appHeader: number; frameChrome: number; label: number; labelGapAbove: number; gap: number;
  strip: number; body: number; chip: number; chipGap: number; chipsBottom: number; border: number;
};
export const HOME_PX: HomePx = {
  appHeader: 53, frameChrome: 12 + 52 + 12 + 16, label: 16, labelGapAbove: 12, gap: 12,
  strip: 40, body: 12 + 28 + 2 + 18 + 8, chip: 24, chipGap: 4, chipsBottom: 12, border: 2,
};
/** The compact card, 600–759px tall: 8px gaps, a 32px strip, 8px of padding above and below. */
export const HOME_PX_SHORT: HomePx = {
  ...HOME_PX, labelGapAbove: 8, gap: 8, strip: 32, body: 8 + 28 + 2 + 18 + 4, chipsBottom: 8,
};

/** The measures for a viewport `height` px tall. */
export const homePx = (height: number): HomePx => (height < FIT_TALL_H ? HOME_PX_SHORT : HOME_PX);

/** The smallest card that still shows its strip, its figure, its label and one line of chips. */
export const cardMinH = (px: HomePx): number => px.border + px.strip + px.body + px.chip + px.chipsBottom;

/** A card row's height in fit mode for a viewport `height` px tall and `layout`. */
export function cardRowHeight(height: number, layout: HomeLayout): number {
  const px = homePx(height);
  const content = height - px.appHeader - px.frameChrome;
  const tracks = layout.cardRows + layout.labels;
  const gaps = (tracks - 1) * px.gap + Math.max(0, layout.labels - 1) * px.labelGapAbove;
  return (content - layout.labels * px.label - gaps) / layout.cardRows;
}

// ─────────────────────────────────────────────────────────────────────────────
// Chips
// ─────────────────────────────────────────────────────────────────────────────
/** How many lines of chips a height holds. */
export const linesIn = (height: number, chip: number = HOME_PX.chip, gap: number = HOME_PX.chipGap): number =>
  Math.max(0, Math.floor((height + gap) / (chip + gap)));

/** How many chips of `widths` (px, in order) fit `lines` lines of `width` px with `gap` between
 *  them; when not all do, room is kept on the last line for the "+N more" chip (`moreWidth`).
 *  Returns how many to show; at least none, at most all. */
export function fitChips(widths: readonly number[], width: number, lines: number, gap: number, moreWidth: number): number {
  const place = (count: number, reserve: number): boolean => {
    let line = 1, x = 0;
    for (let i = 0; i < count; i++) {
      const w = Math.min(widths[i], width);
      const next = x === 0 ? w : x + gap + w;
      if (next <= width) { x = next; continue; }
      line += 1; x = w;
      if (line > lines) return false;
    }
    if (reserve === 0) return true;
    return x === 0 ? line <= lines : (x + gap + reserve <= width ? true : line + 1 <= lines);
  };
  if (lines <= 0) return 0;
  if (place(widths.length, 0)) return widths.length;
  let n = widths.length - 1;
  while (n > 0 && !place(n, moreWidth)) n -= 1;
  return n;
}
