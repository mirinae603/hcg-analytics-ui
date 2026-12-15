// Words and edges on a chart's fills: which ink a label on a coloured mark wears, whether any ink
// reads there at all, and the edge a pastel fill's mark is capped, outlined or ringed in (The Edge
// Rule). Pure (no React), so tests/dashboard/chartLabels can run it over every chart token.
// ledger/kit re-exports them for the charts.
import { CHART_FAMILIES, COLORS, FAMILY } from "@/styles/tokens";

const WHITE = COLORS.surface, INK = COLORS.ink;

/** WCAG 2.x: what small text needs on its ground (DESIGN.md "Contrast, computed"). */
export const TEXT_CONTRAST = 4.5;

const rgbOf = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
};

/** A token as a wash: tint(FILL.sage, 0.14) is the pale sage behind a good figure on a card. */
export const tint = (hex: string, alpha: number) => {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${alpha})`;
};

/** A fill as it renders on a card: a tint() wash is laid over the card's white first. */
const rgbOnCard = (color: string): [number, number, number] => {
  const m = /^rgba\(([^)]+)\)$/.exec(color);
  if (!m) return rgbOf(color);
  const [r, g, b, a] = m[1].split(",").map(Number);
  const [cr, cg, cb] = rgbOf(WHITE);
  return [r * a + cr * (1 - a), g * a + cg * (1 - a), b * a + cb * (1 - a)];
};

const luminance = (color: string) => {
  const [r, g, b] = rgbOnCard(color).map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The contrast ratio of two colours (tokens, or tint() washes on a card). */
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Text for a label on a fill (a token, or a tint() wash): white or ink, whichever has the
 *  higher contrast with it. */
export const inkOn = (color: string) => (contrast(WHITE, color) >= contrast(INK, color) ? WHITE : INK);

/** The ink a small label (a segment's share) may wear on `color`, or null where neither white nor
 *  ink reaches 4.5:1: the figure then prints outside the mark, in its legend or row, never on it.
 *  Every pastel fill takes INK (5.7–9.8:1), so labels may print inside the marks. */
export const labelInkOn = (color: string): string | null => {
  const ink = inkOn(color);
  return contrast(ink, color) >= TEXT_CONTRAST ? ink : null;
};

// A family's fill, wash or edge (any case) → its edge.
const EDGE_OF: Record<string, string> = Object.fromEntries([
  ...CHART_FAMILIES.flatMap((f) => [[FAMILY[f].fill.toUpperCase(), FAMILY[f].edge], [FAMILY[f].edge.toUpperCase(), FAMILY[f].edge]]),
  [COLORS["chart-coral-wash"].toUpperCase(), FAMILY.coral.edge],
]);

/** The edge a mark drawn in `fill` carries its meaning in (a bar's cap, a segment's outline, a
 *  dot's ring, the selected month): the family's edge for a family fill, the coral wash or an edge
 *  itself; anything else (INK, a status ink, a wash) unchanged. So chart components keep one
 *  `color` prop and callers pass a fill. */
export const edgeOf = (fill: string): string => EDGE_OF[fill.toUpperCase()] ?? fill;
