// One family (DESIGN.md "The One Family Rule"): Figtree, self-hosted through next/font, and no
// runtime font stylesheet. The old faces' names (Poppins, Inter, Roboto, Outfit) are gone from src/
// since v10 slice 4e. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sources } from "./_sources.mjs";

/** None since slice 4e (119 when v10 began, 115 after slice 1, 114 after slice 2, 89 after slices
 *  4b–4c, 85 after 4d). */
const MAX_OLD_FACES = 0;

const layout = readFileSync(new URL("../../src/app/layout.tsx", import.meta.url), "utf8");

test("the root layout loads Figtree with next/font and no Google stylesheet", () => {
  assert.match(layout, /import\s*\{\s*Figtree\s*\}\s*from\s*['"]next\/font\/(google|local)['"]/);
  assert.match(layout, /variable:\s*['"]--font-figtree['"]/);
  assert.doesNotMatch(layout, /fonts\.googleapis\.com/);
});

test("the old faces' names are gone", () => {
  const n = sources().reduce((sum, [, t]) => sum + (t.match(/\b(?:Poppins|Inter|Roboto|Outfit)\b/g) ?? []).length, 0);
  assert.ok(n <= MAX_OLD_FACES, `${n} mentions of Poppins/Inter/Roboto/Outfit in src/ (at most ${MAX_OLD_FACES})`);
});
