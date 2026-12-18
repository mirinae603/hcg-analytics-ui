// Which filter each dashboard tab applies, and why not (src/lib/filterApplicability.ts).
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { DRUG_SEGMENTS, WHY, formularyApplies, leavesNothing, revenueApplies, spendApplies } from "../../src/lib/filterApplicability.ts";

const KEYS = ["year", "month", "region", "unit", "type", "segment", "payer", "payerGroup", "status", "mnc", "item", "manufacturer", "generic"];
/** The three search filters, all with one rule. */
const search = (rule) => ({ item: rule, manufacturer: rule, generic: rule });

/** The tab's rule per filter: "on", "drugs" (on, consumables off) or the locked reason. */
function row(a) {
  const out = {};
  for (const k of KEYS) {
    const r = a[k];
    out[k] = !r.applies ? r.why : r.only ? (r.only.join("+") === DRUG_SEGMENTS.join("+") ? "drugs" : r.only.join("+")) : "on";
  }
  return out;
}
const on = (patch = {}) => ({ ...Object.fromEntries(KEYS.map((k) => [k, "on"])), ...patch });

test("Formulary: compliance tabs are drugs only and lock status, MNC and the search with their reasons", () => {
  const notItems = search(WHY.searchNotItems);
  assert.deepEqual(row(formularyApplies("overview")), on({ segment: "drugs", status: WHY.statusCompliance, mnc: WHY.mncNotItems, ...notItems }));
  assert.deepEqual(row(formularyApplies("doctors")), on({ segment: "drugs", status: WHY.statusDoctors, mnc: WHY.mncNotItems, ...notItems }));
  assert.deepEqual(row(formularyApplies("scheme")), on({ segment: "drugs", payer: WHY.payerScheme, payerGroup: "GOV", status: WHY.statusScheme, mnc: WHY.mncNotItems, ...notItems }));
  assert.deepEqual(row(formularyApplies("rules")), on({
    segment: "drugs", payer: WHY.payerRules, payerGroup: WHY.payerGroupRules, status: WHY.statusRules, mnc: WHY.mncRules, ...search(WHY.searchRules),
  }));
});

test("Formulary: Items takes status and MNC; Consumption and MNC products take everything", () => {
  assert.deepEqual(row(formularyApplies("items")), on({ segment: "drugs" }));
  assert.equal(formularyApplies("items").segment.whyNot, WHY.consumablesItems);
  assert.equal(formularyApplies("overview").segment.whyNot, WHY.consumablesCompliance);
  assert.deepEqual(row(formularyApplies("consumption")), on());
  assert.deepEqual(row(formularyApplies("mnc")), on());
});

test("Formulary's item-level tabs and Revenue take the payer group and every search filter", () => {
  for (const v of ["consumption", "mnc", "items"]) {
    const a = formularyApplies(v);
    for (const k of ["payerGroup", "item", "manufacturer", "generic"]) assert.deepEqual(a[k], { applies: true }, `${v}: ${k}`);
  }
});

test("Revenue applies every filter, on every view (Overview, Items, Molecule margin)", () => {
  assert.deepEqual(row(revenueApplies()), on());
});

test("Spend's Duplicate molecules: every payer, drugs only, no status, and the Item chip is its item pick", () => {
  const a = spendApplies("duplicates");
  assert.deepEqual(row(a), on({ segment: "drugs", status: WHY.statusSpend }));
  assert.equal(a.segment.whyNot, WHY.consumablesDuplicates);
  assert.match(WHY.consumablesDuplicates, /strength and form/);
  // the other Spend tabs keep the Brand filter as their item pick
  for (const s of ["summary", "scheme", "cash", "oof", "prices", "generic"]) assert.equal(spendApplies(s).item.applies, false, s);
});

test("Spend: no tab takes a status, and the Brand filter is its item pick", () => {
  const spend = { status: WHY.statusSpend, item: WHY.itemSpendBrand };
  assert.deepEqual(row(spendApplies("summary")), on({ ...spend, payer: WHY.payerSpendSummary, payerGroup: WHY.payerGroupSummary }));
  assert.deepEqual(row(spendApplies("scheme")), on({ ...spend, payer: WHY.payerSpendScheme, payerGroup: "GOV" }));
  assert.deepEqual(row(spendApplies("cash")), on({ ...spend, payer: "CASH+CASH(TPA)", payerGroup: "CASH+CASH(TPA)" }));
  for (const s of ["oof", "prices", "generic"]) {
    assert.deepEqual(row(spendApplies(s)), on({ ...spend, type: WHY.patientPurchases, segment: "drugs", payer: WHY.payerPurchases, payerGroup: WHY.payerGroupPurchases }));
    assert.equal(spendApplies(s).segment.whyNot, WHY.consumablesPurchases);
  }
  assert.match(WHY.patientPurchases, /not linked to a patient/);
  assert.match(WHY.payerPurchases, /not linked to a patient/);
  assert.match(WHY.consumablesPurchases, /drug purchases; consumables are counted in Scheme brands and Cash & TPA/);
});

test("consumables are allowed only on the tabs that list them", () => {
  const allows = (a) => !a.segment.only || a.segment.only.includes("consumables");
  const where = [
    ...["overview", "consumption", "mnc", "doctors", "items", "scheme", "rules"].filter((v) => allows(formularyApplies(v))).map((v) => `formulary:${v}`),
    ...(allows(revenueApplies()) ? ["revenue"] : []),
    ...["summary", "scheme", "cash", "oof", "prices", "generic", "duplicates"].filter((s) => allows(spendApplies(s))).map((s) => `spend:${s}`),
  ];
  assert.deepEqual(where, ["formulary:consumption", "formulary:mnc", "revenue", "spend:summary", "spend:scheme", "spend:cash"]);
});

test("a pick of none a tab takes leaves that tab out (the Spend Summary's out-of-formulary part)", () => {
  // Consumables on the Summary: Scheme and Cash & TPA take it; out of formulary is drug purchases
  // only, so it has nothing for it (oofLeftOutBySegment), never every drug
  const oof = spendApplies("oof").segment;
  assert.equal(leavesNothing(oof, ["consumables"]), true);
  assert.equal(leavesNothing(oof, ["onco", "consumables"]), false);
  assert.equal(leavesNothing(oof, []), false);
  assert.equal(leavesNothing(spendApplies("scheme").segment, ["consumables"]), false);
  assert.equal(leavesNothing(spendApplies("oof").payer, ["GOV"]), false, "a filter not applied leaves the tab whole");
});

test("every locked chip shows a word and gives a reason", () => {
  const tabs = [
    ...["overview", "consumption", "mnc", "doctors", "items", "scheme", "rules"].map(formularyApplies),
    revenueApplies(),
    ...["summary", "scheme", "cash", "oof", "prices", "generic", "duplicates"].map(spendApplies),
  ];
  for (const a of tabs) for (const k of KEYS) if (!a[k].applies) { assert.ok(a[k].why.length > 20); assert.ok(a[k].shows.length > 0); }
});
