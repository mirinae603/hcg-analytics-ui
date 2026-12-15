// Sharper (round 3, 15-12-2026: "everything is looking too smooth, make them sharper"), and then
// "sharp i meant not square" (round 4, the same day): every corner comes from the radius scale
// (tokens.ts RADII), so nothing in src/ is rounder than a card except the round things (the avatar, status and series dots of 8px or
// less, radios, the spinner, the donut); chart marks are square; resting surfaces are framed by a
// 1px hairline, so the only shadows are the one overlay shadow, inset edge caps, crisp 0-blur rings
// and focus rings; no gradient, glow or blur in the chrome (the data hatch and the table's overflow
// fade excepted); nothing heavier than semibold (600). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { sources } from "./_sources.mjs";
import { RADII } from "../../src/styles/tokens.ts";

const TOKEN_FILES = new Set(["src/styles/tokens.ts", "src/app/globals.css"]);
const app = () => sources().filter(([p]) => !TOKEN_FILES.has(p));
const each = (re, keep = () => true) => app().flatMap(([p, t]) => t.split("\n").flatMap((line, i) =>
  [...line.matchAll(re)].filter((m) => keep(m, line, p)).map((m) => `${p}:${i + 1}: ${m[0]}`)));

// A corner written in place may be no rounder than a card.
const MAX_R = RADII.card;

test("no Tailwind radius rounder than a card", () => {
  const hits = each(/\brounded-(?:(?:t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee)-)?(?:sm|md|lg|xl|2xl|3xl|block)\b|\brounded-(?:(?:t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee)-)?\[(\d+(?:\.\d+)?)(?:px|rem)\]/g,
    (m) => !m[1] || (m[0].includes("rem") ? Number(m[1]) * 16 > MAX_R : Number(m[1]) > MAX_R));
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("no numeric border radius rounder than a card in inline styles or CSS", () => {
  const hits = each(/border-?[Rr]adius:\s*["'`]?(\d+(?:\.\d+)?)(px|%)?/g, (m) => m[2] !== "%" && Number(m[1]) > MAX_R);
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("chart marks are square: no rx or ry above 2 on an SVG rect", () => {
  const hits = each(/\b(?:rx|ry)=\{?["']?([\d.]+)/g, (m) => Number(m[1]) > 2);
  assert.deepEqual(hits, [], hits.join("\n"));
});

/** rounded-full only on round things: a status dot of 8px or less, the user's initials, the analyst's
 *  pulse. A bar's key is a square (spend/shared KeySwatch), so B2 took this from 19 to 11. A one-sided
 *  or one-cornered full round (rounded-l-full, rounded-tr-full, rounded-s-full ...) counts too: a bar
 *  with one round end is not a square mark. */
const FULL = /\brounded-(?:(?:t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee)-)?full\b/g;
const ROUND_OK = /\b(?:w|h)-(?:1|1\.5|2|\[[4-8]px\])(?![\w.])|\bbg-primary\b|\bai-pulse\b/;
const MAX_ROUND = 11;

test("rounded-full only on dots and the avatar, and never more of them", () => {
  const all = each(FULL);
  assert.ok(all.length <= MAX_ROUND, `${all.length} rounded-full in src/ (at most ${MAX_ROUND})`);
  // The bullet chart's status dot sizes itself inline.
  const pills = each(FULL, (m, line, p) => m[0] !== "rounded-full" || (!ROUND_OK.test(line) && !p.endsWith("ledger/bullets.tsx")));
  assert.deepEqual(pills, [], `square these (rounded-control or rounded-mark):\n${pills.join("\n")}`);
});

test("no resting shadow: only the overlay, inset edge caps, crisp rings and focus rings", () => {
  const named = each(/\bshadow-(?:card|raised|hero|sm|md|lg|xl|2xl|inner)\b|\b(?:SH_[A-Z]+|SHADOWS\.(?:card|raised|hero))\b|T\.(?:card|lift)\b/g);
  assert.deepEqual(named, [], named.join("\n"));
  // A box-shadow written in place: an inset cap or hairline, a 0-blur ring, or none.
  const OK = /^(?:none|["'`]?none["'`]?)$|inset|^["'`]?0 0 0 [\d.]+px|HALO|T\.pop|SHADOWS\.overlay|var\(--shadow-overlay\)/;
  const literal = each(/(?:boxShadow:|box-shadow:)\s*([^,;}\n]+)/g, (m) => !OK.test(m[1].trim()));
  assert.deepEqual(literal, [], literal.join("\n"));
});

test("no gradient, glow or blur in the chrome (the data hatch and the overflow fade excepted)", () => {
  const ALLOWED = /hatchFill|\.ai-fade-r/;
  const hits = each(/gradient\(|backdrop-blur|backdrop-filter|blur\(|\bblur-|text-shadow|textShadow/g, (_, line) => !ALLOWED.test(line));
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("nothing heavier than semibold (600)", () => {
  const hits = each(/\bfont-(?:bold|extrabold|black)\b|fontWeight:[^,}\n]*\b(?:700|800|900)\b|fontWeight:\s*["']bold["']|font-weight:\s*(?:bold|700|800|900)\b/g);
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("the dark hero card is gone: no hero gradient, no dark panel path", () => {
  const hits = each(/\b(?:HERO_BG|HERO_FILL|ON_HERO_GOOD|ON_HERO_CORAL|ON_DARK_SUB|usePanelDark)\b|hcg-panel-dark|text-hero-sub|--color-hero-/g);
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("a bar series' key is square: the key before a line of words is KeySwatch, never a round keyDot", () => {
  const old = each(/\bkeyDot\b/g);
  assert.deepEqual(old, [], old.join("\n"));
  const shared = sources().find(([p]) => p === "src/components/portfolio/spend/shared.tsx")?.[1] ?? "";
  const sw = shared.slice(shared.indexOf("export function KeySwatch"));
  assert.ok(sw.length > 0, "spend/shared exports KeySwatch");
  assert.doesNotMatch(sw.slice(0, sw.indexOf("\n}\n")), /rounded|borderRadius/, "the swatch has square corners");
});

