// The app's one loading indicator (components/common/GlobalLoader): the design tokens, no spinning
// ring, glass or gradient (DESIGN.md "Don't"; round 3: a flat 2px accent segment on a hairline, a
// still accent dot, a pill with 4px corners), and its pill clears the menu instead of sitting on it.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../src/components/common/GlobalLoader.tsx", import.meta.url), "utf8");
const css = src.slice(src.indexOf("const CSS = `"), src.indexOf("`;", src.indexOf("const CSS = `")));

test("the loader draws in the tokens: no raw colours, no blur, no spinning ring", () => {
  assert.doesNotMatch(css, /rgba?\(|#[0-9a-f]{3,8}\b/i, "colours come from var(--color-…)");
  assert.doesNotMatch(css, /backdrop-filter|blur\(/, "no glass");
  assert.doesNotMatch(src, /rotate\(360deg\)|hcgLoadSpin|hcg-load-ring/, "no spinning ring");
  assert.match(css, /var\(--shadow-overlay\)/);
  assert.match(css, /border: 1px solid var\(--color-rule\)/);
});

test("round 3: the rail is a flat accent segment on a hairline, the dot the accent, the pill 4px", () => {
  assert.doesNotMatch(css, /gradient\(/, "no gradient on the rail");
  assert.match(css, /\.hcg-load-rail \{[^}]*background: var\(--color-line\)/);
  assert.match(css, /\.hcg-load-rail > span \{[^}]*background: var\(--color-accent\)/);
  assert.match(css, /\.hcg-load-dot \{[^}]*background: var\(--color-accent\)/);
  assert.match(css, /border-radius: var\(--radius-control\)/);
});

test("the pill sits beside the menu, never over it", () => {
  assert.doesNotMatch(css, /left:\s*(?:64|106)px/, "the retired 88px icon rail's offsets are gone");
  assert.match(css, /@media \(min-width: 1024px\)\s*\{\s*:root:has\(main#main\) \.hcg-load-pill \{ left: calc\(var\(--sidebar-w, var\(--sidebar-w-open\)\) \+ 24px\); \}/);
});

test("its words are at least 12px", () => {
  for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 12, `${m[1]}px`);
});
