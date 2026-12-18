// The design tokens (DESIGN.md): src/styles/tokens.ts and globals.css's @theme block hold the same
// values, every text/ground pair DESIGN.md allows reads at WCAG AA (4.5:1; marks 3:1), and the
// pairs it forbids stay forbidden, so nobody "fixes" the contrast table by accident. Round 3
// (15-12-2026, "pure white and one other colour", "sharper"): white grounds, neutral greys, one
// HCG-magenta accent, radii of 4px or less, one overlay shadow, and the retired tokens stay gone.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLORS, RADII, SHADOWS, EASE, TYPE } from "../../src/styles/tokens.ts";
import { contrast } from "./_color.mjs";

const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
const theme = css.slice(css.indexOf("@theme static {"), css.indexOf("}", css.indexOf("@theme static {")));
const vars = Object.fromEntries([...theme.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const norm = (v) => v.replace(/\s+/g, " ").toLowerCase();

test("every colour in tokens.ts is the same in globals.css", () => {
  for (const [name, hex] of Object.entries(COLORS)) {
    const value = vars[`--color-${name}`];
    assert.ok(value, `--color-${name} is declared`);
    assert.equal(norm(value), norm(hex), `${name}`);
  }
  const declared = Object.keys(vars).filter((k) => k.startsWith("--color-")).map((k) => k.slice(8));
  for (const name of declared) assert.ok(name in COLORS, `--color-${name} is a token in tokens.ts`);
});

test("radii, shadows, the easing and the type roles agree", () => {
  for (const [name, px] of Object.entries(RADII)) assert.equal(vars[`--radius-${name}`], `${px}px`, `radius ${name}`);
  for (const [name, v] of Object.entries(SHADOWS)) assert.equal(norm(vars[`--shadow-${name}`]), norm(v), `shadow ${name}`);
  const declaredRadii = Object.keys(vars).filter((k) => k.startsWith("--radius-")).map((k) => k.slice(9));
  const declaredShadows = Object.keys(vars).filter((k) => k.startsWith("--shadow-")).map((k) => k.slice(9));
  assert.deepEqual(declaredRadii.sort(), Object.keys(RADII).sort(), "the same radii in both");
  assert.deepEqual(declaredShadows, Object.keys(SHADOWS), "the same shadows in both");
  assert.equal(norm(vars["--ease-hcg"]), norm(EASE));
  for (const [name, r] of Object.entries(TYPE)) {
    assert.equal(vars[`--text-${name}`], `${r.size}px`, `${name} size`);
    assert.equal(vars[`--text-${name}--line-height`], `${r.line}px`, `${name} line height`);
    assert.equal(vars[`--text-${name}--font-weight`], String(r.weight), `${name} weight`);
    if (r.tracking) assert.equal(vars[`--text-${name}--letter-spacing`], r.tracking, `${name} tracking`);
  }
});

test("nothing a person reads is under 12px; ticks may be 11px", () => {
  for (const [name, r] of Object.entries(TYPE)) assert.ok(r.size >= (name === "tick" ? 11 : 12), `${name}: ${r.size}px`);
});

test("sharp, not square: each radius a little round and inside the next, and the one shadow is the overlay's", () => {
  // "sharp i meant not square" (15-12-2026): a card is a little round, not a pill; a control sits
  // inside it a step less round, a mark a step less again.
  assert.ok(RADII.card >= 8 && RADII.card <= 12, `card ${RADII.card}px`);
  assert.ok(RADII.mark < RADII.control && RADII.control < RADII.card, "mark < control < card");
  assert.ok(RADII.mark >= 2, "no corner is square");
  assert.deepEqual(Object.keys(SHADOWS), ["overlay"], "resting surfaces are framed by a hairline, not a shadow");
  // The overlay shadow has an offset and a soft blur (craft floor "Depth"), in a neutral tone.
  assert.match(SHADOWS.overlay, /^0 \d+px \d+px/);
  assert.doesNotMatch(SHADOWS.overlay, /rgba\((99|60|40|28),/, "no brown in the shadow");
  for (const [name, r] of Object.entries(TYPE)) assert.ok(r.weight <= 600, `${name} is ${r.weight}: nothing heavier than semibold`);
});

test("pure white: every surface token is #FFFFFF, and the greys are neutral", () => {
  assert.equal(COLORS.surface, "#FFFFFF");
  // A neutral grey has its three channels within a few steps of each other (zinc leans a touch blue).
  for (const name of ["surface-sunk", "surface-tint", "selected", "skeleton", "ink", "ink-2", "sub", "placeholder", "faint", "line", "rule", "rule-strong", "field-edge", "primary", "primary-hover", "gridline", "bar-track"]) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(COLORS[name].slice(i, i + 2), 16));
    assert.ok(b >= r && r - g <= 2 && b - r <= 12, `${name} ${COLORS[name]} is a neutral (zinc) grey, not a warm one`);
  }
});

const GROUNDS = ["surface", "surface-sunk", "surface-tint", "selected", "accent-tint", "good-tint", "watch-tint", "bad-tint"];
// DESIGN.md "Contrast, computed": each text token and the grounds it may sit on.
const ALLOWED = {
  ink: GROUNDS,
  "ink-2": GROUNDS,
  sub: GROUNDS,
  "accent-deep": GROUNDS,
  "accent-hover": GROUNDS,
  "bad-ink": GROUNDS,
  good: GROUNDS,
  primary: GROUNDS,
  "watch-ink": GROUNDS.filter((g) => g !== "bad-tint"),
  placeholder: ["surface", "surface-sunk"],
};

test("every text pair DESIGN.md allows reads at 4.5:1 or better", () => {
  for (const [fg, grounds] of Object.entries(ALLOWED)) {
    for (const bg of grounds) {
      const c = contrast(COLORS[fg], COLORS[bg]);
      assert.ok(c >= 4.5, `${fg} on ${bg}: ${c.toFixed(2)}:1`);
    }
  }
  // White words on a fill: the primary button, its hover, the AI launcher and its hover.
  for (const bg of ["primary", "primary-hover", "accent-deep", "accent-hover"]) {
    const c = contrast(COLORS.surface, COLORS[bg]);
    assert.ok(c >= 4.5, `white on ${bg}: ${c.toFixed(2)}:1`);
  }
});

test("every mark DESIGN.md allows reads at 3:1 or better", () => {
  for (const [fg, bg] of [["accent", "surface"], ["accent", "surface-sunk"], ["accent", "surface-tint"], ["accent", "accent-tint"],
    ["chart-coral-edge", "surface"], ["chart-coral-edge", "surface-sunk"], ["field-edge", "surface"], ["field-edge", "surface-sunk"], ["ink", "bar-track"]]) {
    const c = contrast(COLORS[fg], COLORS[bg]);
    assert.ok(c >= 3, `${fg} on ${bg}: ${c.toFixed(2)}:1`);
  }
});

test("the forbidden pairs stay under 4.5:1, so they stay forbidden", () => {
  for (const [fg, bg] of [["watch-ink", "bad-tint"], ["placeholder", "surface-tint"], ["placeholder", "selected"], ["placeholder", "accent-tint"]]) {
    const c = contrast(COLORS[fg], COLORS[bg]);
    assert.ok(c < 4.5, `${fg} on ${bg} is ${c.toFixed(2)}:1: if it now passes, update DESIGN.md's table and this list together`);
  }
  // The accent is a mark, never words (3.80:1 on white); faint is decoration and disabled controls only.
  assert.ok(contrast(COLORS.accent, COLORS.surface) < 4.5);
  assert.ok(contrast(COLORS.faint, COLORS.surface) < 3);
});

// DESIGN.md's frontmatter and the .impeccable sidecar name the same colours as tokens.ts (round 2:
// the pastel chart families, their washes, ramps and the gridline), and none of the retired hues.
const designMd = readFileSync(new URL("../../DESIGN.md", import.meta.url), "utf8");
const front = designMd.slice(designMd.indexOf("colors:"), designMd.indexOf("typography:"));
const mdColors = Object.fromEntries([...front.matchAll(/^ {2}([a-z0-9-]+): "(#[0-9A-Fa-f]{6})"/gm)].map((m) => [m[1], m[2]]));
const sidecar = JSON.parse(readFileSync(new URL("../../.impeccable/design.json", import.meta.url), "utf8"));
const RETIRED = ["chart-teal", "chart-teal-light", "chart-umber", "chart-ochre", "chart-ochre-light", "chart-sage-deep", "chart-mauve", "chart-coral-soft", "chart-honey", "chart-stone-light",
  // round 3 (15-12-2026): the cream and warm grounds, the coral UI accent, the dark hero, the navy menu
  "canvas", "track", "neutral", "coral", "coral-ui", "coral-ink", "coral-soft", "coral-tint",
  "hero-top", "hero-bottom", "hero-sub", "hero-good", "hero-coral",
  "menu-bg", "menu-raised", "menu-active", "menu-ink", "menu-muted", "menu-marker", "menu-ai"];

test("DESIGN.md's frontmatter colours are tokens.ts's, the chart families included", () => {
  for (const [name, hex] of Object.entries(mdColors)) assert.equal(hex.toUpperCase(), COLORS[name]?.toUpperCase(), `DESIGN.md ${name}`);
  for (const name of Object.keys(COLORS).filter((n) => /^(chart-|ramp-|gridline)/.test(n))) assert.ok(name in mdColors, `DESIGN.md names ${name}`);
});

test("DESIGN.md's frontmatter names every UI colour, with the one accent", () => {
  for (const name of Object.keys(COLORS).filter((n) => !/^(chart-|ramp-)/.test(n) && n !== "scrim")) assert.ok(name in mdColors, `DESIGN.md names ${name}`);
  assert.equal(mdColors.accent?.toUpperCase(), "#E6457F", "the accent is HCG magenta, the G of the logo");
});

test("the sidecar describes every chart token and none of the retired ones", () => {
  const meta = sidecar.extensions.colorMeta;
  for (const name of ["accent", "accent-deep", "accent-tint", "rule-strong"]) assert.ok(meta[name], `design.json colorMeta ${name}`);
  for (const name of Object.keys(COLORS).filter((n) => /^(chart-|ramp-|gridline)/.test(n))) assert.ok(meta[name], `design.json colorMeta ${name}`);
  for (const name of RETIRED) {
    assert.equal(name in COLORS, false, `${name} is retired from tokens.ts`);
    assert.equal(name in meta, false, `${name} is retired from design.json`);
    assert.equal(name in mdColors, false, `${name} is retired from DESIGN.md`);
  }
});
