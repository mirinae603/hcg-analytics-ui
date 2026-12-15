// The keyboard model the segmented control, the tabs and Value ↔ Quantity share
// (components/hcg/roving). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { rovingIndex } from "../../src/components/hcg/roving.ts";

test("the arrow keys move to the next or previous option and wrap round", () => {
  assert.equal(rovingIndex("ArrowRight", 0, 3), 1);
  assert.equal(rovingIndex("ArrowDown", 2, 3), 0);
  assert.equal(rovingIndex("ArrowLeft", 0, 3), 2);
  assert.equal(rovingIndex("ArrowUp", 1, 3), 0);
});

test("Home and End go to the ends; any other key does not move", () => {
  assert.equal(rovingIndex("Home", 2, 4), 0);
  assert.equal(rovingIndex("End", 0, 4), 3);
  assert.equal(rovingIndex("Enter", 1, 4), null);
  assert.equal(rovingIndex("a", 1, 4), null);
  assert.equal(rovingIndex("ArrowRight", 0, 0), null, "nothing to move to");
});
