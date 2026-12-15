// The one accent, HCG magenta (round 3, 15-12-2026): it marks where you are and what you picked —
// the active menu item, the active tab's underline, a narrowed chip, links, focus rings, the AI
// launcher — and never data (DESIGN.md "The Accent Is Never Data"): under protanopia it is the same
// colour as the chart rose (scheme, branded), and coral means bad, so no chart, legend, heat map
// or status wears it. Coral is meaning only: the retired coral UI names are gone from src/.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sources } from "./_sources.mjs";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

/** Everything that draws or colours data: every page tile under portfolio/ (they hand colours to
 *  RankBars, ChartPanel's key dot, legends), the ledger's charts, the chart colours and the AI chart
 *  theme. */
const CHART_CODE = /^src\/components\/portfolio\/|^src\/components\/ai\/plotlyTheme\.ts$/;
const ACCENT = /\bACCENT\b|COLORS(?:\.accent\b|\["accent(?:-deep|-hover|-tint)?"\])|--color-accent|\b(?:bg|text|fill|stroke|border|outline|ring|decoration)-accent\b|T\.accent/;
/** The portfolio files that are chrome, not data, where the accent marks what you picked: the filter
 *  chips, the page bar's "More filters", the Home hub's ↗, the Brand filter's picked row. */
const UI_FILES = new Set([
  "src/components/portfolio/ledger/chip.ts",
  "src/components/portfolio/ledger/pagebar.tsx",
  "src/components/portfolio/home/Hub.tsx",
  "src/components/portfolio/spend/BrandFilter.tsx",
]);
/** A line that is UI wherever it sits: a focus ring, a hover rule, an import, the kit's export. */
const UI_LINE = /focus-visible|:hover|hover:|^\s*import |^export const ACCENT = COLORS\.accent;$/;

test("the accent is never data: no tile, chart, legend, heat map or status wears it", () => {
  const hits = [];
  for (const [p, t] of sources()) {
    if (!CHART_CODE.test(p) || UI_FILES.has(p)) continue;
    t.split("\n").forEach((line, i) => {
      if (ACCENT.test(line) && !UI_LINE.test(line)) hits.push(`${p}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("an in-chart focus ring is ink: magenta is under 3:1 on the pastel cells", () => {
  for (const f of ["heatmap", "flow", "treemap", "donut"]) {
    const t = read(`src/components/portfolio/ledger/${f}.tsx`);
    assert.doesNotMatch(t, /\bACCENT\b|COLORS\.accent\b/, `${f}.tsx draws its focus mark in INK`);
  }
});

test("no retired coral UI name is left in src/", () => {
  const RETIRED = /\b(?:bg|text|border|ring|outline|decoration|caret|fill|stroke)-coral(?:-ui|-ink|-soft|-tint)?\b|--color-coral(?:-ui|-ink|-soft|-tint)?\b|COLORS(?:\.coral\b|\["coral(?:-ui|-ink|-soft|-tint)?"\])|\bCORAL(?:_TINT|_INK)?\b/g;
  const hits = sources().flatMap(([p, t]) => (t.match(RETIRED) ?? []).map((m) => `${p}: ${m}`));
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("the AI launcher is the one magenta fill: accent-deep, white icon, accent-hover on hover", () => {
  const f = read("src/components/ai/AiFloater.tsx");
  assert.match(f, /bg-accent-deep text-surface/);
  assert.match(f, /hover:bg-accent-hover/);
});

test("the active tab sits over a square accent underline", () => {
  const t = read("src/components/hcg/Tabs.tsx");
  assert.match(t, /h-0\.5 \$\{on \? "bg-accent"/);
  assert.doesNotMatch(t, /bg-coral/);
});

test("a narrowed chip is the accent tint with an accent frame and accent-deep words", () => {
  const c = read("src/components/portfolio/ledger/chip.ts");
  assert.match(c, /narrowed: "bg-accent-tint border border-accent"/);
  assert.match(c, /narrowed: "pl-1\.5 text-accent-deep font-semibold"/);
});

test("the primary button is charcoal, so the accent stays rare", () => {
  const b = read("src/components/hcg/Button.tsx");
  assert.match(b, /primary: "[^"]*bg-primary text-surface hover:bg-primary-hover/);
  assert.doesNotMatch(b, /primary: "[^"]*bg-accent/);
});

test("focus rings are the accent", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /:focus-visible\s*\{\s*outline: 2px solid var\(--color-accent\);/);
  const hits = sources().flatMap(([p, t]) => (t.match(/focus(?:-visible)?:outline-ink\b/g) ?? []).map((m) => `${p}: ${m}`));
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("a focus ring is never cancelled: focus:outline-none sets Tailwind's --tw-outline-style to none, so a focus-visible:outline-2 beside it draws nothing", () => {
  const hits = sources().flatMap(([p, t]) => t.split("\n").flatMap((line, i) =>
    /\bfocus:outline-none\b/.test(line) && /\bfocus-visible:outline-(?:1|2|accent)\b/.test(line) ? [`${p}:${i + 1}`] : []));
  assert.deepEqual(hits, [], hits.join("\n"));
});
