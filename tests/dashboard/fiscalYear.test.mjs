// HCG's financial year (src/lib/fiscalYear.ts): April to March. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { fyLabel, fyOf, fyOptions, monthsIn, parseFy } from "../../src/lib/fiscalYear.ts";

test("March belongs to the year before, April starts the new one", () => {
  assert.equal(fyOf("2026-03"), "2025-26");
  assert.equal(fyOf("2026-04"), "2026-27");
  assert.equal(fyOf("2026-12"), "2026-27");
  assert.equal(fyOf("2027-01"), "2026-27");
  assert.equal(fyOf("1999-06"), "1999-00", "the century turns");
  assert.equal(fyOf("2026-13"), "");
  assert.equal(fyOf("Aug-26"), "");
});

test("labels and the spellings a link may carry", () => {
  assert.equal(fyLabel("2026-27"), "FY 2026-27");
  assert.equal(parseFy("2026-27"), "2026-27");
  assert.equal(parseFy("FY 2026-27"), "2026-27");
  assert.equal(parseFy("fy2026-27"), "2026-27");
  assert.equal(parseFy(" FY  2025-26 "), "2025-26");
  assert.equal(parseFy("2026-28"), null, "the two years must follow each other");
  assert.equal(parseFy("2026"), null);
  assert.equal(parseFy("26-27"), null);
});

test("fyOptions groups months by year, newest year first, months oldest first", () => {
  const months = ["2026-08", "2025-12", "2026-01", "2026-03", "2026-04", "2026-06"];
  assert.deepEqual(fyOptions(months), [
    { key: "2026-27", label: "FY 2026-27", months: ["2026-04", "2026-06", "2026-08"] },
    { key: "2025-26", label: "FY 2025-26", months: ["2025-12", "2026-01", "2026-03"] },
  ]);
  assert.deepEqual(fyOptions([]), []);
});

test("monthsIn keeps the months of the years picked, in their order; all with no year", () => {
  const months = ["2025-12", "2026-03", "2026-04", "2026-08"];
  assert.deepEqual(monthsIn(months, ["2026-27"]), ["2026-04", "2026-08"]);
  assert.deepEqual(monthsIn(months, ["2025-26", "2026-27"]), months);
  assert.deepEqual(monthsIn(months, []), months);
  assert.deepEqual(monthsIn(months, ["2024-25"]), []);
});
