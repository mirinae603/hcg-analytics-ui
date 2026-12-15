// Colours come from the tokens (DESIGN.md "Do"): the number of hex colour literals in src/ outside
// the token files may only fall, and so may the number of rgba() literals (washes, scrims and
// shadows written in place). Each v10 slice lowered the baseline in hexBaseline.json; since slice
// 4e the only ones left are the AI chart theme's list of the backend's default colours, which it
// recognises in a figure and never draws.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sources } from "./_sources.mjs";

const baseline = JSON.parse(readFileSync(new URL("./hexBaseline.json", import.meta.url), "utf8"));
/** The two token files. ledger/kit.tsx is not one: it names tokens for the charts, and takes every
 *  value from src/styles/tokens.ts. */
const TOKEN_FILES = new Set(["src/styles/tokens.ts", "src/app/globals.css"]);
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;

export const hexCount = () => sources().filter(([p]) => !TOKEN_FILES.has(p)).reduce((n, [, t]) => n + (t.match(HEX) ?? []).length, 0);

/** The one file outside the tokens allowed hex literals: plotlyTheme's BACKEND_DEFAULTS, the
 *  colours charts.py picks when nobody chose one (matched, then replaced by the theme). */
const RECOGNISED_ONLY = new Set(["src/components/ai/plotlyTheme.ts"]);

test("hex colours live only in the token files (and the backend colours plotlyTheme recognises)", () => {
  const stray = sources().filter(([p, t]) => !TOKEN_FILES.has(p) && !RECOGNISED_ONLY.has(p) && t.match(HEX)).map(([p]) => p);
  assert.deepEqual(stray, [], "use a token (src/styles/tokens.ts or a Tailwind class from globals.css @theme)");
});

test("no new hex colour outside the token files", () => {
  const n = hexCount();
  assert.ok(n <= baseline.max, `${n} hex literals outside the token files; the baseline is ${baseline.max}. Use a token (src/styles/tokens.ts or a Tailwind class from globals.css @theme).`);
});

// rgba() literals outside the token files: the scrims, on-dark washes and one-off shadows still
// written in place. A new colour is a token; this count may only fall.
const RGBA = /rgba?\(\s*\d/g;
export const rgbaCount = () => sources().filter(([p]) => !TOKEN_FILES.has(p)).reduce((n, [, t]) => n + (t.match(RGBA) ?? []).length, 0);

test("no new rgba() colour outside the token files", () => {
  const n = rgbaCount();
  assert.ok(n <= baseline.rgbaMax, `${n} rgba() literals outside the token files; the baseline is ${baseline.rgbaMax}. Use a token, or tint() from ledger/kit.`);
});
