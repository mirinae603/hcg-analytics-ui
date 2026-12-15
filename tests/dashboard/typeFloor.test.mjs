// The 12px Floor and the Sentence Case Rule (DESIGN.md) on the shared charts and the Executive
// overview, the MD's first screen: nothing a person reads is under 12px (ticks and legend entries
// may be 11px), and no label is forced into capitals or letter-spaced. A file listed here may
// not slip back. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { sources } from "./_sources.mjs";

const FLOORED = /^src\/components\/portfolio\/(?:ledger\/(?:heatmap|flow)\.tsx|executive\/[^/]+\.tsx|table\/DownloadCsv\.tsx)$/;
const SMALL = /text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]|fontSize: ?(?:[0-9]|1[01])(?:\.\d+)?\b|_FS = (?:[0-9]|1[01])(?:\.\d+)?\b/g;
const SHOUTED = /\buppercase\b|toUpperCase\(|letterSpacing: ?"?\.0|tracking-(?:wide|wider|widest|\[0\.0)/g;

test("the heat-map, the flow chart and the Executive overview read at 12px or more", () => {
  const files = sources().filter(([p]) => FLOORED.test(p));
  assert.ok(files.length >= 10, `${files.length} files`);
  for (const [p, t] of files) assert.deepEqual(t.match(SMALL) ?? [], [], `${p}: under 12px`);
});

test("their labels are sentence case: no capitals forced on, no letter-spacing", () => {
  for (const [p, t] of sources().filter(([p]) => FLOORED.test(p))) assert.deepEqual(t.match(SHOUTED) ?? [], [], p);
});

test("the Executive overview's switches are the shared segmented control, never a private copy", () => {
  for (const [p, t] of sources()) {
    if (p === "src/components/hcg/Segmented.tsx") continue;
    assert.doesNotMatch(t, /\bfunction Segmented\b|const Segmented\s*=/, `${p} defines its own segmented control`);
  }
  const exec = sources().filter(([p]) => /executive\/(?:HospitalsTile|MixView|TopView)\.tsx$/.test(p));
  assert.equal(exec.length, 3);
  for (const [p, t] of exec) assert.match(t, /import Segmented from "@\/components\/hcg\/Segmented";/, p);
});

test("a tile's notes that do not fit say how many more there are, on the face", () => {
  const tiles = sources().find(([p]) => p === "src/components/portfolio/executive/KpiTiles.tsx")[1];
  assert.match(tiles, /\+\{more\} more/);
});
