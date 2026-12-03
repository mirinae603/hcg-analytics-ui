// The dashboards' shared filters (src/lib/dashboardFilters.ts): the link they travel in, how a tab
// fits them, the request they become and the words on the strip. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_FILTERS, aiListFilters, apiParams, fitFilters, isOneUnit, monthValue, monthsWords, readFilters, scopeWhere, selectionWords,
  shownFilters, shownMonths, unitsParam, whereWords, writeFilters,
} from "../../src/lib/dashboardFilters.ts";
import { formularyApplies, revenueApplies, spendApplies } from "../../src/lib/filterApplicability.ts";

const OPTIONS = {
  units: [
    { plant: "HC05", name: "KR", his_name: "HCG KR, Bangalore", region: "Karnataka" },
    { plant: "HC06", name: "DR", his_name: "HCG DR, Bangalore", region: "Karnataka" },
    { plant: "HS01", name: "Rajkot", his_name: "HCG Rajkot", region: "Gujrath" },
    { plant: "HO02", name: "Ratlam", his_name: null, region: "Not assigned" },
  ],
  regions: [
    { key: "Gujrath", label: "Gujrath", units: ["HS01"] },
    { key: "Karnataka", label: "Karnataka", units: ["HC05", "HC06"] },
    { key: "Not assigned", label: "Not assigned", units: ["HO02"] },
  ],
  months: ["2026-02", "2026-03", "2026-06", "2026-07", "2026-08"],
  monthLabels: { "2026-02": "Feb-26", "2026-03": "Mar-26", "2026-06": "Jun-26", "2026-07": "Jul-26", "2026-08": "Aug-26" },
  segments: [{ key: "onco", label: "Onco" }, { key: "non-onco", label: "Non-Onco" }, { key: "consumables", label: "Consumables" }],
  payers: [{ key: "CASH", label: "Cash" }, { key: "CASH(TPA)", label: "Insurance (TPA)" }, { key: "GOV", label: "GOV" }],
  statuses: [{ key: "formulary", label: "Formulary" }, { key: "non-formulary", label: "Non-formulary" }, { key: "out-of-formulary", label: "Out of formulary" }],
  mnc: [{ key: "mnc-immuno", label: "MNC immunotherapy" }, { key: "not-listed", label: "Not on MNC list" }],
};
const F = (patch = {}) => ({ ...EMPTY_FILTERS, ...patch });

test("every filter survives the round trip through a link", () => {
  const f = F({
    units: ["HC05", "HC06"], regions: ["Karnataka", "Not assigned"], fys: ["2026-27"], month: "2026-07,2026-08", type: "IP",
    segments: ["onco", "consumables"], payers: ["CASH", "CASH(TPA)"], statuses: ["out-of-formulary"], mnc: ["mnc-immuno"],
  });
  const url = new URL("https://app.test/formulary?view=items");
  writeFilters(url, f, { latest: "2026-08" });
  assert.equal(url.searchParams.get("view"), "items", "the page's own parameters stay");
  assert.equal(url.searchParams.get("unit"), "HC05,HC06");
  assert.equal(url.searchParams.get("region"), "Karnataka,Not assigned");
  assert.deepEqual({ ...F(), ...readFilters(url.search) }, f);
});

test("defaults leave no parameter; the latest month alone is left out, but not inside a year", () => {
  const url = new URL("https://app.test/spend?section=cash&unit=HC05&month=2026-07&type=OP");
  writeFilters(url, F({ month: "2026-08" }), { latest: "2026-08" });
  assert.equal(url.search, "?section=cash");
  writeFilters(url, F({ fys: ["2026-27"], month: "2026-08" }), { latest: "2026-08" });
  assert.equal(url.searchParams.get("month"), "2026-08");
  writeFilters(url, F({ month: "ALL" }), { latest: "2026-08" });
  assert.equal(url.searchParams.get("month"), "ALL");
});

test("the Executive overview's old drill links parse unchanged", () => {
  assert.deepEqual(readFilters("?month=2026-08&type=IP&segment=onco"), { month: "2026-08", type: "IP", segments: ["onco"] });
  assert.deepEqual(readFilters("?month=all&type=both"), { month: "ALL" });
  assert.deepEqual(readFilters("?view=doctors"), {});
});

test("a link's values are read in the options' spelling; nonsense is dropped", () => {
  assert.deepEqual(readFilters("?unit=hc05,%20HC06,HC05,bad&fy=FY%202026-27,2026-28&month=2026-08,2026-13,2026-06&payer=cash(tpa)&status=Out-Of-Formulary"), {
    units: ["HC05", "HC06"], fys: ["2026-27"], month: "2026-06,2026-08", payers: ["CASH(TPA)"], statuses: ["out-of-formulary"],
  });
});

test("fitFilters drops what the tab does not offer and empties a full pick", () => {
  const fitted = fitFilters(F({
    units: ["HS01", "HC05", "ZZ01"], regions: ["karnataka"], fys: ["2024-25", "2026-27"], month: "2026-03,2026-07",
    statuses: ["formulary", "not-in-master"], mnc: ["mnc-immuno", "not-listed"], payers: ["GOV", "CASH", "CASH(TPA)"],
  }), OPTIONS);
  assert.deepEqual(fitted.regions, ["Karnataka"], "matched to the option's spelling");
  assert.deepEqual(fitted.units, ["HC05"], "a unit outside the regions picked, or unknown, goes");
  assert.deepEqual(fitted.fys, ["2026-27"], "a year with no month goes");
  assert.equal(fitted.month, "2026-07", "a month outside the year picked goes");
  assert.deepEqual(fitted.statuses, ["formulary"]);
  assert.deepEqual(fitted.mnc, [], "every MNC group = no filter");
  assert.deepEqual(fitted.payers, [], "every payer = no filter");
});

test("fitFilters keeps months inside the years picked, and an emptied month list is the default", () => {
  assert.equal(fitFilters(F({ fys: ["2026-27"], month: "2026-03,2026-07" }), OPTIONS).month, "2026-07");
  assert.equal(fitFilters(F({ fys: ["2026-27"], month: "2026-03" }), OPTIONS).month, "");
  assert.equal(fitFilters(F({ month: "2025-01" }), OPTIONS).month, "");
  assert.deepEqual(fitFilters(F({ fys: ["2025-26"] }), OPTIONS).fys, ["2025-26"]);
  assert.deepEqual(fitFilters(F({ fys: ["2026-27", "2025-26"] }), OPTIONS).fys, ["2025-26", "2026-27"], "every year is still a pick: their every month");
  assert.equal(monthValue(fitFilters(F({ fys: ["2025-26", "2026-27"] }), OPTIONS), OPTIONS.months), OPTIONS.months.join(","));
});

test("fitFilters follows the tab's rule: consumables off on compliance, both drug types = all drugs", () => {
  const overview = formularyApplies("overview");
  assert.deepEqual(fitFilters(F({ segments: ["consumables"] }), OPTIONS, overview).segments, []);
  assert.deepEqual(fitFilters(F({ segments: ["onco", "consumables"] }), OPTIONS, overview).segments, ["onco"]);
  assert.deepEqual(fitFilters(F({ segments: ["onco", "non-onco"] }), OPTIONS, overview).segments, []);
  assert.deepEqual(fitFilters(F({ segments: ["onco", "non-onco"] }), OPTIONS, formularyApplies("consumption")).segments, ["onco", "non-onco"]);
  // A filter the tab does not apply keeps its value for the tabs that do.
  assert.deepEqual(fitFilters(F({ statuses: ["formulary"] }), OPTIONS, overview).statuses, ["formulary"]);
});

test("the months a selection covers: latest, a year, all, a pick", () => {
  const m = OPTIONS.months;
  assert.deepEqual(shownMonths(F(), m), ["2026-08"]);
  assert.deepEqual(shownMonths(F({ fys: ["2025-26"] }), m), ["2026-02", "2026-03"]);
  assert.deepEqual(shownMonths(F({ month: "ALL", fys: ["2026-27"] }), m), ["2026-06", "2026-07", "2026-08"]);
  assert.deepEqual(shownMonths(F({ month: "2026-07,2026-06" }), m), ["2026-06", "2026-07"]);
  assert.deepEqual(shownMonths(F({ month: "2025-01" }), m), ["2026-08"], "a month the tab lacks: its latest");
  assert.equal(monthValue(F(), m), "2026-08");
  assert.equal(monthValue(F({ month: "ALL" }), m), "ALL");
  assert.equal(monthValue(F({ month: "2026-02,2026-03,2026-06,2026-07,2026-08" }), m), "ALL");
  assert.equal(monthValue(F({ fys: ["2026-27"] }), m), "2026-06,2026-07,2026-08");
  assert.equal(monthValue(F(), []), "");
});

test("apiParams sends only what narrows and what the tab applies", () => {
  const f = shownFilters(F({
    units: ["HC05"], regions: ["Karnataka"], fys: ["2026-27"], type: "OP", segments: ["onco", "consumables"],
    payers: ["GOV"], statuses: ["out-of-formulary"], mnc: ["mnc-immuno"],
  }), OPTIONS);
  assert.deepEqual(apiParams(f, revenueApplies()), {
    Month: "2026-06,2026-07,2026-08", FY: "2026-27", Region: "Karnataka", Type: "OP", Segment: "onco,consumables",
    Payer: "GOV", Status: "out-of-formulary", Mnc: "mnc-immuno",
  });
  // Compliance: consumables leave the material types, status and MNC are locked.
  const ov = shownFilters(F({ segments: ["onco", "consumables"], statuses: ["formulary"], mnc: ["mnc-immuno"] }), OPTIONS, formularyApplies("overview"));
  assert.deepEqual(apiParams(ov, formularyApplies("overview")), { Month: "2026-08", Segment: "onco" });
  // Purchases: no patient type, no payer; Cash & TPA: GOV is not one of its payers.
  const p = shownFilters(F({ type: "IP", payers: ["GOV", "CASH"] }), OPTIONS);
  assert.deepEqual(apiParams(p, spendApplies("prices")), { Month: "2026-08" });
  assert.deepEqual(apiParams(p, spendApplies("cash")), { Month: "2026-08", Type: "IP", Payer: "CASH" });
  assert.deepEqual(apiParams(shownFilters(F(), OPTIONS), revenueApplies()), { Month: "2026-08" });
});

test("a tab's shown filters clear what it does not apply, and keep the page's own fields", () => {
  const f = { ...F({ statuses: ["formulary"], mnc: ["mnc-immuno"], payers: ["GOV"], type: "IP", segments: ["consumables"] }), method: "mean" };
  const ov = shownFilters(f, OPTIONS, formularyApplies("overview"));
  assert.deepEqual([ov.statuses, ov.mnc, ov.payers, ov.type, ov.segments, ov.method], [[], [], ["GOV"], "IP", [], "mean"]);
  const oof = shownFilters(f, OPTIONS, spendApplies("oof"));
  assert.deepEqual([oof.type, oof.payers, oof.statuses, oof.mnc], ["ALL", [], [], ["mnc-immuno"]]);
  assert.deepEqual(apiParams(oof), { Month: "2026-08", Mnc: "mnc-immuno" }, "shown filters need no rule to be sent");
});

test("the AI page context carries a list of payers or material types, never undefined", () => {
  // two payers of three: the chat must hear both (app/ai/page_context.py names a list as a screen
  // filter), not nothing, which it would read as every payer
  const f = F({ payers: ["CASH", "GOV"], segments: ["onco", "consumables"], regions: ["Karnataka"] });
  assert.deepEqual(aiListFilters(f), {
    segment: "onco,consumables", payer: "CASH,GOV", region: "Karnataka", status: undefined, mnc: undefined, fy: undefined,
  });
  assert.deepEqual(aiListFilters(F({ payers: ["GOV"] })), {
    segment: "ALL", payer: "GOV", region: undefined, status: undefined, mnc: undefined, fy: undefined,
  });
});

test("units as one Plant= value, and an answer's units in words", () => {
  assert.equal(unitsParam([]), "ALL");
  assert.equal(unitsParam(["HC05"]), "HC05");
  assert.equal(unitsParam(["HC05", "HC06"]), "HC05,HC06");
  assert.equal(isOneUnit("HC05"), true);
  assert.equal(isOneUnit("HC05,HC06"), false);
  assert.equal(isOneUnit("ALL"), false);
  assert.equal(isOneUnit(null), false);
  assert.equal(scopeWhere({ plant: "HC05", plant_name: "KR", his_name: "HCG KR, Bangalore" }), "HCG KR, Bangalore");
  assert.equal(scopeWhere({ plant: "HC05,HC06", plant_name: "2 hospitals", his_name: null }), "2 hospitals");
  assert.equal(scopeWhere({ plant: "ALL", regions: ["Karnataka"] }), "Karnataka");
  assert.equal(scopeWhere({ plant: "ALL", regions: ["AP", "MP", "Karnataka"] }), "3 regions");
  assert.equal(scopeWhere({ plant: "ALL" }), "All hospitals");
  assert.equal(scopeWhere(null), "All hospitals");
});

test("the selection in words", () => {
  assert.equal(whereWords(F({ units: ["HC06"] }), OPTIONS), "HCG DR, Bangalore");
  assert.equal(whereWords(F({ regions: ["Karnataka"], units: ["HC05", "HC06"] }), OPTIONS), "Karnataka · 2 units");
  assert.equal(whereWords(F(), OPTIONS), "All hospitals");
  assert.equal(monthsWords(["2026-06", "2026-07", "2026-08"], OPTIONS), "Jun-26 – Aug-26");
  assert.equal(monthsWords(["2026-03", "2026-07"], OPTIONS), "Mar-26, Jul-26");
  assert.equal(monthsWords(["2026-02", "2026-03", "2026-06", "2026-08"], OPTIONS), "4 months");
  const f = shownFilters(F({ regions: ["Karnataka"], units: ["HC05", "HC06"], fys: ["2026-27"], type: "IP", segments: ["onco"], statuses: ["out-of-formulary"], mnc: ["mnc-immuno"] }), OPTIONS);
  assert.equal(selectionWords(f, OPTIONS, revenueApplies(), ["₹ in lakhs"]),
    "Karnataka · FY 2026-27: Jun-26 – Aug-26 · IP only · Onco · Out of formulary · MNC immunotherapy · ₹ in lakhs");
  // Every Karnataka unit picked is every unit of the region: no unit count.
  assert.equal(selectionWords(f, OPTIONS, formularyApplies("overview")), "Karnataka · FY 2026-27: Jun-26 – Aug-26 · IP only · Onco");
});
