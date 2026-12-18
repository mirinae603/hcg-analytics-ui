// One money style on the three dashboards (DESIGN.md "The Unit In The Header Rule"): every money
// column of a Formulary, Spend or Revenue table is in lakhs, the unit named once in its heading
// ("Value (₹ L)"), as the charts print the same figure ("₹ 1,234 L" on a panel is 1,234 under
// "(₹ L)"); a price or margin per unit stays in rupees and says so; exact rupees are for drawers
// and downloads. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { sources } from "./_sources.mjs";
import { LAKH_SCALE, headerWithUnit, lakhFigure, lakhs } from "../../src/lib/money.ts";
import { measureFor } from "../../src/components/portfolio/formulary/measure.ts";

const DASHBOARDS = /^src\/components\/portfolio\/(formulary|spend|margin)\//;
const files = sources().filter(([path]) => DASHBOARDS.test(path));

/** Every KpiTable column written as a literal: { field: "cost", label: "Value", kind: "lakhs" }. */
const columns = files.flatMap(([path, text]) => [...text.matchAll(/\{ field: "([a-z_0-9]+)", label: ("[^"]*"|`[^`]*`), kind: "([a-z0-9]+)" \}/g)]
  .map(([, field, label, kind]) => ({ path, field, label: label.slice(1, -1), kind })));

/** A column holding an amount of rupees (a total over its rows' lines), by its field's name. */
const AMOUNT = /(^|_)(cost|value|spend|margin|mrp|revenue|saving|paid|loss|indicative)(_|$)/;
/** A figure per unit or a rate: never an amount, whatever its name holds. */
const PER_UNIT_OR_RATE = /pct|price|per_unit|_index|ratio|qty|lines/;
const perUnit = (c) => (/price|per_unit/.test(c.field) && !/_index/.test(c.field)) || /per unit/.test(c.label)
  || ["used_margin", "suggested_margin", "margin_gap", "sug_mrp"].includes(c.field);

test("the scan finds the dashboards' table columns", () => {
  assert.ok(files.length > 30, "formulary/, spend/ and margin/ sources");
  assert.ok(columns.length > 60, `${columns.length} columns`);
});

test("every money column on the three dashboards declares the lakh unit", () => {
  const amounts = columns.filter((c) => AMOUNT.test(c.field) && !PER_UNIT_OR_RATE.test(c.field) && !perUnit(c));
  assert.ok(amounts.length > 30, `${amounts.length} amount columns`);
  const wrong = amounts.filter((c) => c.kind !== "lakhs").map((c) => `${c.path}: ${c.field} is "${c.kind}"`);
  assert.deepEqual(wrong, []);
  assert.deepEqual(columns.filter((c) => c.kind === "inr").map((c) => `${c.path}: ${c.field}`), [], "no column picks its own unit here");
});

test("a price or margin per unit stays in rupees and names its unit", () => {
  const unitCols = columns.filter(perUnit);
  assert.ok(unitCols.length >= 8, `${unitCols.length} per-unit columns`);
  for (const c of unitCols) {
    assert.notEqual(c.kind, "lakhs", `${c.path}: ${c.field} is a price per unit, not an amount`);
    assert.match(c.label, /₹/, `${c.path}: ${c.field}'s heading names the rupee`);
  }
});

test("no use of kpiFormat's own-unit rupee formatter remains on the dashboards", () => {
  const users = files.filter(([, text]) => /import\s*\{[^}]*\binr\b[^}]*\}\s*from\s*"@\/lib\/kpiFormat"/.test(text)).map(([path]) => path);
  assert.deepEqual(users, []);
});

test("a figure on a panel and in its table are the same lakhs", () => {
  for (const v of [12_34_56_789, 16_39_000]) assert.equal(lakhs(v), `₹ ${lakhFigure(v)} L`);
  assert.equal(lakhs(12_34_56_789), "₹ 1,235 L");
  assert.equal(lakhFigure(12_34_56_789), "1,235");
  assert.equal(headerWithUnit("Value", LAKH_SCALE), "Value (₹ L)");
});

test("below a lakh a panel prints rupees and its table the same amount in lakhs, signed", () => {
  assert.equal(lakhs(31_030), "₹ 31,030");
  assert.equal(lakhFigure(31_030), "0.31", "₹ 31,030 is 0.31 under (₹ L)");
  assert.equal(lakhFigure(-31_030), "−0.31");
  assert.equal(lakhFigure(400), "<0.01");
  assert.equal(lakhFigure(-400), "−<0.01", "a small negative missed figure keeps its sign");
  assert.equal(lakhFigure(-0.4), "−<0.01");
  assert.equal(lakhFigure(0), "0.00");
});

test("the hand-built tables (Consumption, MNC) print the measure's table figure under its unit", () => {
  const value = measureFor("value"), qty = measureFor("qty");
  assert.equal(value.head("Formulary"), "Formulary (₹\u00a0L)", "the unit never splits across lines");
  assert.equal(value.cell(12_34_56_789), "1,235");
  assert.equal(value.short(12_34_56_789), "₹ 1,235 L", "the chart's figure for the same amount");
  assert.equal(qty.head("Formulary"), "Formulary (units)");
  assert.equal(qty.cell(519779), "5,19,779");
});
