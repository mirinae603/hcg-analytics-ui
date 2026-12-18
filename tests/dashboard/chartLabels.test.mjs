// Words on a chart's marks (ledger/ink, DESIGN.md "The Ink On Pastel Rule"): only charcoal INK sits
// on a pastel fill, so a segment's share or a bar's figure may print inside it; an edge never
// carries a label; and text never wears a fill or an edge colour anywhere in src/, by its token
// or through a constant that holds one.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHART_FAMILIES, COLORS, FAMILY, RAMPS } from "../../src/styles/tokens.ts";
import { contrast, edgeOf, labelInkOn, TEXT_CONTRAST } from "../../src/components/portfolio/ledger/ink.ts";
import { sources } from "./_sources.mjs";

const read = (p) => readFileSync(new URL(`../../src/components/portfolio/ledger/${p}`, import.meta.url), "utf8");

test("every family fill takes INK labels at 4.5:1 or better", () => {
  for (const f of CHART_FAMILIES) {
    assert.equal(labelInkOn(FAMILY[f].fill), COLORS.ink, f);
    assert.ok(contrast(COLORS.ink, FAMILY[f].fill) >= TEXT_CONTRAST, f);
  }
  assert.equal(labelInkOn(COLORS["chart-coral-wash"]), COLORS.ink, "the coral wash");
  for (const ramp of Object.values(RAMPS)) for (const step of ramp) assert.equal(labelInkOn(step), COLORS.ink, step);
});

test("ink does not read on an edge: an edge is a line or a cap, never a label's ground", () => {
  for (const f of CHART_FAMILIES) {
    const e = FAMILY[f].edge;
    assert.ok(contrast(COLORS.ink, e) < TEXT_CONTRAST, `${f} edge ${e}`);
  }
});

test("edgeOf maps a fill, an edge or the coral wash to the family's edge, and leaves anything else", () => {
  for (const f of CHART_FAMILIES) {
    assert.equal(edgeOf(FAMILY[f].fill), FAMILY[f].edge, f);
    assert.equal(edgeOf(FAMILY[f].fill.toLowerCase()), FAMILY[f].edge, `${f} lower case`);
    assert.equal(edgeOf(FAMILY[f].edge), FAMILY[f].edge, `${f} edge`);
  }
  assert.equal(edgeOf(COLORS["chart-coral-wash"]), FAMILY.coral.edge);
  assert.equal(edgeOf(COLORS.ink), COLORS.ink);
});

/** The upper-case constants anywhere in src/ that hold a pastel fill, an edge or the coral wash:
 *  set straight from one (`OOF_COL = FILL.coral`, `PROPOSED_COL = CORAL_WASH`, `NOW = URGENCY.now`)
 *  or from another such constant, followed to the end. */
function fillNames(files) {
  const direct = /^(FILL|EDGE)\.[a-z]+$|^CORAL_WASH$|^FAMILY\.[a-z]+\.(fill|edge)$|^URGENCY\.[a-z]+$/;
  const names = new Set();
  for (let grew = true; grew;) {
    grew = false;
    for (const [, t] of files) {
      for (const m of t.matchAll(/(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*=\s*([A-Za-z_.]+)\s*[;,]/g)) {
        if (!names.has(m[1]) && (direct.test(m[2]) || names.has(m[2]))) { names.add(m[1]); grew = true; }
      }
    }
  }
  return names;
}

test("text never wears a fill or an edge: no style color and no <text> fill in a chart family", () => {
  const files = sources().filter(([p]) => /\.(t|j)sx?$/.test(p));
  const names = [...fillNames(files)];
  // The analyticsColors jobs are fills too (MEASURE, LOSS, IP, OP, …): they are named, not derived.
  const hue = `(?:(?:FILL|EDGE)\\.[a-z]+|CORAL_WASH|URGENCY\\.[a-z]+|${["MEASURE", "LOSS", "IP", "OP", "CONSUMABLES", "PLAIN", "GOOD", ...names].join("|")})\\b`;
  const styleColor = new RegExp(`style=\\{\\{[^}]*\\bcolor:\\s*${hue}`);
  const textFill = new RegExp(`<text[^>]*\\bfill=\\{${hue}`);
  const textStyleFill = new RegExp(`<text[^>]*style=\\{\\{[^}]*\\bfill:\\s*${hue}`);
  assert.ok(names.includes("OOF_COL") && names.includes("PROPOSED_COL"), "fill constants are followed through their names");
  const bad = files.flatMap(([p, t]) => t.split("\n").flatMap((line, i) =>
    [styleColor, textFill, textStyleFill].some((re) => re.test(line)) ? [`${p}:${i + 1}: ${line.trim().slice(0, 120)}`] : []));
  assert.deepEqual(bad, []);
});

test("part bars, 100% bars and stacked months print inside a mark only through labelInkOn, at 12px", () => {
  const bars = read("bars.tsx"), charts = read("charts.tsx");
  for (const [file, src] of [["bars.tsx", bars], ["charts.tsx", charts]]) {
    assert.doesNotMatch(src, /\binkOn\(/, `${file}: a label inside a mark asks labelInkOn, which can say no`);
    assert.match(src, /labelInkOn\(/, file);
  }
  assert.doesNotMatch(bars + charts, /text-\[11px\] font-semibold tabular-nums|text-\[11px\] leading-none/, "figures on a mark are 12px");
});

test("the heat-map washes are solid ramp steps and status tints, never alpha overlays", () => {
  const heat = read("heatmap.tsx");
  assert.doesNotMatch(heat, /\btint\(/, "heatmap.tsx draws no tint() wash");
  assert.match(heat, /RAMPS/);
});
