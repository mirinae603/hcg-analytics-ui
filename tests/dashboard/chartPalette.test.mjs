// The pastel chart palette (DESIGN.md "Chart hues", round 2): each family's fill, edge and ink
// clear their contrast jobs, SERIES keeps its validated order, the sets HCG's charts draw side by
// side stay apart for every reader (CIEDE2000 under Machado 2009 protan, deutan and tritan
// simulation), and the pairs that fall under 8 are exactly the ones DESIGN.md lists with their
// non-colour cue: a new weak pair fails here. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { CHART_FAMILIES, COLORS, FAMILY, RAMPS, SERIES, SERIES_EDGE, SERIES_NAMES } from "../../src/styles/tokens.ts";
import { VISIONS, allPairs, contrast, distance, neighbours, worst } from "./_color.mjs";
import { AGE_BANDS } from "../../src/components/portfolio/inventory/shared.ts";
import { URGENCY } from "../../src/components/portfolio/analyticsColors.ts";

// The grounds a chart sits on (round 3: everything is white; the sunk well under a table head).
const WHITE = COLORS.surface, SUNK = COLORS["surface-sunk"], INK = COLORS.ink;
const fill = (f) => FAMILY[f].fill, edge = (f) => FAMILY[f].edge;

test("SERIES is the validated order, with the validated values", () => {
  assert.deepEqual([...SERIES_NAMES], ["sky", "rose", "butter", "sage", "coral", "aqua", "apricot", "lavender"]);
  assert.deepEqual([...SERIES], ["#95C1E1", "#E5B5C6", "#F8E4A7", "#A2D9BD", "#E5A18F", "#B8E9EA", "#F7CBA1", "#BAB0DD"]);
  assert.deepEqual([...SERIES_EDGE], SERIES_NAMES.map(edge));
});

test("every family: ink reads on its fill, its edge marks on white and the sunk well, its ink reads as words", () => {
  for (const f of CHART_FAMILIES) {
    assert.ok(contrast(INK, fill(f)) >= 4.5, `INK on ${f} fill: ${contrast(INK, fill(f)).toFixed(2)}`);
    for (const ground of [WHITE, SUNK]) {
      assert.ok(contrast(edge(f), ground) >= 3, `${f} edge on ${ground}: ${contrast(edge(f), ground).toFixed(2)}`);
      assert.ok(contrast(FAMILY[f].ink, ground) >= 4.5, `${f} ink on ${ground}: ${contrast(FAMILY[f].ink, ground).toFixed(2)}`);
    }
  }
  for (const [f, tint] of [["sage", "good-tint"], ["butter", "watch-tint"], ["coral", "bad-tint"]]) {
    assert.ok(contrast(FAMILY[f].ink, COLORS[tint]) >= 4.5, `${f} ink on ${tint}: ${contrast(FAMILY[f].ink, COLORS[tint]).toFixed(2)}`);
  }
  assert.ok(contrast(INK, COLORS["chart-coral-wash"]) >= 4.5, "ink on the coral wash");
});

test("neighbouring SERIES fills and edges: ≥ 8 for every reader, ≥ 20 for normal vision", () => {
  for (const set of [SERIES, SERIES_EDGE]) {
    for (const v of VISIONS) {
      const d = worst(neighbours([...set]), v);
      assert.ok(d >= (v === "normal" ? 20 : 8), `${v}: worst neighbouring pair ${d.toFixed(1)}`);
    }
  }
});

// The sets HCG's charts draw side by side (DESIGN.md "Colour-blind check").
const SETS = {
  "SERIES first 4": SERIES_NAMES.slice(0, 4),
  "SERIES first 6": SERIES_NAMES.slice(0, 6),
  "formulary · out of formulary · non-formulary · consumables · not in IM": ["sage", "coral", "stone", "lavender", "mist"],
  "IP · OP": ["sky", "apricot"],
  "cash & TPA · scheme · out of formulary": ["aqua", "rose", "coral"],
  "generic · branded": ["aqua", "rose"],
  "met · within · below": ["sage", "butter", "coral"],
  "margin · cost": ["sage", "stone"],
  "MNC groups": ["sky", "apricot", "rose", "stone"],
  "expiry buckets": ["coral", "butter", "sage", "stone"],
};
const setFills = (names) => names.map(fill), setEdges = (names) => names.map(edge);

test("IP · OP ≥ 30 apart, fills and edges, for every reader", () => {
  for (const v of VISIONS) for (const xs of [setFills(SETS["IP · OP"]), setEdges(SETS["IP · OP"])]) {
    assert.ok(worst(allPairs(xs), v) >= 30, `${v}: ${worst(allPairs(xs), v).toFixed(1)}`);
  }
});

test("met · within · below fills ≥ 10 apart for every reader", () => {
  for (const v of VISIONS) {
    const d = worst(allPairs(setFills(SETS["met · within · below"])), v);
    assert.ok(d >= 10, `${v}: ${d.toFixed(1)}`);
  }
});

test("cash & TPA · scheme · out of formulary ≥ 8 apart, fills and edges, for every reader", () => {
  const names = SETS["cash & TPA · scheme · out of formulary"];
  for (const v of VISIONS) for (const xs of [setFills(names), setEdges(names)]) {
    assert.ok(worst(allPairs(xs), v) >= 8, `${v}: ${worst(allPairs(xs), v).toFixed(1)}`);
  }
});

test("every set stays ≥ 11 apart for normal vision, fills and edges", () => {
  for (const [name, names] of Object.entries(SETS)) {
    for (const xs of [setFills(names), setEdges(names)]) {
      const d = worst(allPairs(xs), "normal");
      assert.ok(d >= 11, `${name}: ${d.toFixed(1)}`);
    }
  }
  const earned = [fill("sage"), COLORS["chart-coral-wash"], fill("coral")];
  assert.ok(worst(allPairs(earned), "normal") >= 11, "earned · possible · missed");
});

test("the INK rate line stays far from every SERIES fill and edge", () => {
  for (const v of VISIONS) {
    const d = Math.min(...[...SERIES, ...SERIES_EDGE].map((c) => distance(INK, c, v)));
    assert.ok(d >= 20, `${v}: ${d.toFixed(1)}`);
  }
});

// The pairs under 8 for some reader, each drawn with a non-colour cue (DESIGN.md's exception
// list): `pair` is "a/b" sorted, `on` is fill or edge.
const WEAK = 8;
const EXPECTED_WEAK = [
  // sage / stone: non-formulary and "no date" are hatched; margin · cost bars print their %
  "fill sage/stone", "edge sage/stone",
  // butter / coral edges: a status dot is fill + edge ring, and always beside its words
  "edge butter/coral",
  // rose / stone, apricot / rose: MNC's "not on list" is hatched and every group prints its value
  "fill rose/stone", "edge rose/stone", "edge apricot/rose", "fill apricot/rose",
  // SERIES first 6, every pair: only neighbours are guaranteed; ≥ 5-series charts carry labels
  "fill rose/sage", "fill sage/sky", "fill aqua/sage",
  "edge rose/sage", "edge sage/sky", "edge aqua/sage", "edge aqua/sky",
].sort();

function weakPairs() {
  const out = new Set();
  for (const names of Object.values(SETS)) {
    for (const [on, pick] of [["fill", fill], ["edge", edge]]) {
      for (const [a, b] of allPairs(names)) {
        const d = Math.min(...VISIONS.map((v) => distance(pick(a), pick(b), v)));
        if (d < WEAK) out.add(`${on} ${[a, b].sort().join("/")}`);
      }
    }
  }
  return [...out].sort();
}

test("the pairs under 8 are exactly DESIGN.md's exception list (a new weak pair fails)", () => {
  assert.deepEqual(weakPairs(), EXPECTED_WEAK);
  // earned / possible (the wash): possible is the dashed-outline pale whole behind earned.
  const d = Math.min(...VISIONS.map((v) => distance(fill("sage"), COLORS["chart-coral-wash"], v)));
  assert.ok(d < WEAK && d >= 5, `earned / possible ${d.toFixed(1)}: listed, with its dashed edge`);
});

// The stock-age ladder is drawn as neighbouring stacked segments and as scatter series with no
// other cue, so unlike SETS it has no exception list: every pair clears 8 for every reader.
test("the stock-age ladder and the urgency scale: every pair ≥ 8 apart for every reader", () => {
  for (const [name, xs] of [["age bands", AGE_BANDS.map((b) => b.color)], ["urgency", [URGENCY.now, URGENCY.soon, URGENCY.watch, URGENCY.fine, URGENCY.fresh]]]) {
    for (const v of VISIONS) {
      const d = worst(allPairs(xs), v);
      assert.ok(d >= WEAK, `${name}, ${v}: ${d.toFixed(1)}`);
    }
    for (const c of xs) assert.ok(contrast(edgeOrSelf(c), WHITE) >= 3, `${c} marks on white`);
  }
});
const edgeOrSelf = (c) => CHART_FAMILIES.map((f) => FAMILY[f]).find((x) => x.fill === c)?.edge ?? c;

test("each ramp ends on its family fill, and ink reads on every step", () => {
  for (const [f, ramp] of Object.entries(RAMPS)) {
    assert.equal(ramp.length, 5);
    assert.equal(ramp[4], fill(f), `${f} step 5 is the fill`);
    for (const step of ramp) assert.ok(contrast(INK, step) >= 4.5, `INK on ${f} ${step}`);
    for (let i = 1; i < 5; i++) assert.ok(contrast(WHITE, ramp[i]) > contrast(WHITE, ramp[i - 1]), `${f} ramp deepens`);
  }
});
