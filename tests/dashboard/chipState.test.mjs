// A filter chip's state (ledger/chip): narrowed when its value is not the page's default, locked
// whatever its value when the tab does not apply it. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { chipClass, chipState, isNarrowed, narrowedCount } from "../../src/components/portfolio/ledger/chip.ts";

test("a list is narrowed when it differs from the default as a set", () => {
  assert.equal(isNarrowed([], []), false);
  assert.equal(isNarrowed(["HC05"], []), true);
  assert.equal(isNarrowed(["OP", "IP"], ["IP", "OP"]), false, "the order picked does not matter");
  assert.equal(isNarrowed(["IP"], ["IP", "OP"]), true);
  assert.equal(isNarrowed(["IP", "CASH"], ["IP", "OP"]), true);
});

test("a single value is narrowed when it is not the default", () => {
  assert.equal(isNarrowed("ALL", "ALL"), false);
  assert.equal(isNarrowed("IP", "ALL"), true);
  assert.equal(isNarrowed("2026-08", "2026-11"), true);
});

test("locked wins over narrowed; the count is of narrowed chips only", () => {
  assert.equal(chipState({}), "default");
  assert.equal(chipState({ narrowed: true }), "narrowed");
  assert.equal(chipState({ locked: true, narrowed: true }), "locked");
  assert.equal(narrowedCount(["default", "narrowed", "locked", "narrowed"]), 2);
});

test("each state has its own surface: the accent tint and frame when narrowed, the neutral tint when locked", () => {
  assert.match(chipClass("narrowed"), /bg-accent-tint border border-accent/);
  assert.match(chipClass("locked"), /bg-surface-tint border border-transparent/);
  assert.match(chipClass("default"), /bg-surface border border-rule-strong/);
  // 4px corners (round 3, "sharper"): no pill. 32px tall, 30px in fit mode so the one-screen grid
  // keeps its height.
  for (const s of ["default", "narrowed", "locked"]) {
    assert.match(chipClass(s), /\bh-8 fit:h-\[30px\]/);
    assert.match(chipClass(s), /\brounded-control\b/);
    assert.doesNotMatch(chipClass(s), /rounded-full|coral/);
  }
});
