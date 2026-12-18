// The dashboards' shared filters (src/lib/dashboardFilters.ts): the link they travel in, how a tab
// fits them, the request they become and the words on the strip. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_FILTERS, SEARCH_MAX_PICKS, URL_KEYS, aiListFilters, apiParams, bucketOf, fitFilters, impliedBuckets, isOneUnit, monthValue, monthsWords,
  payerGroupChoices, readFilters, scopeWhere, selectionWords, shownFilters, shownMonths, unitsParam, whereWords, writeFilters,
} from "../../src/lib/dashboardFilters.ts";
import { WHY, formularyApplies, revenueApplies, spendApplies } from "../../src/lib/filterApplicability.ts";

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
  payers: [
    { key: "CASH", label: "Cash" }, { key: "CASH(TPA)", label: "Insurance (TPA)" }, { key: "GOV", label: "GOV" },
    { key: "NOT IN PAYER MASTER", label: "Not in payer master" },
  ],
  // As /formulary/meta sends them: Cash and Not in payer master have one group each, so none.
  payerGroups: [
    { bucket: "CASH(TPA)", key: "CASH(TPA):corporate-psu", label: "Corporate PSU" },
    { bucket: "CASH(TPA)", key: "CASH(TPA):insurance-tpa", label: "Insurance(Tpa)" },
    { bucket: "GOV", key: "GOV:cghs", label: "CGHS" },
    { bucket: "GOV", key: "GOV:corporate-psu", label: "Corporate PSU" },
    { bucket: "GOV", key: "GOV:echs", label: "ECHS" },
  ],
  statuses: [{ key: "formulary", label: "Formulary" }, { key: "non-formulary", label: "Non-formulary" }, { key: "out-of-formulary", label: "Out of formulary" }],
  mnc: [{ key: "mnc-immuno", label: "MNC immunotherapy" }, { key: "not-listed", label: "Not on MNC list" }],
  mncPresets: [{ key: "overall-mnc", label: "Overall MNC products", groups: ["mnc-immuno", "indian-immuno", "mnc-other"] }],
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
    statuses: ["formulary", "not-in-master"], mnc: ["mnc-immuno", "not-listed"], payers: ["GOV", "CASH", "NOT IN PAYER MASTER", "CASH(TPA)"],
  }), OPTIONS);
  assert.deepEqual(fitted.regions, ["Karnataka"], "matched to the option's spelling");
  assert.deepEqual(fitted.units, ["HC05"], "a unit outside the regions picked, or unknown, goes");
  assert.deepEqual(fitted.fys, ["2026-27"], "a year with no month goes");
  assert.equal(fitted.month, "2026-07", "a month outside the year picked goes");
  assert.deepEqual(fitted.statuses, ["formulary"]);
  assert.deepEqual(fitted.mnc, [], "every MNC group = no filter");
  assert.deepEqual(fitted.payers, [], "every payer = no filter");
});

test("the payer groups, the search picks and a generic holding a comma survive the link", () => {
  const f = F({
    payers: ["GOV"], payerGroups: ["GOV:cghs", "CASH(TPA):insurance-tpa"], items: ["101158", "102953"],
    manufacturers: ["PFIZER", "ZYDUS"], generics: ["VITAMIN B1, B6, B12", "PACLITAXEL"],
  });
  const url = new URL("https://app.test/revenue");
  writeFilters(url, f, { latest: "2026-08" });
  assert.equal(url.searchParams.get("pgroup"), "GOV:cghs,CASH(TPA):insurance-tpa");
  assert.equal(url.searchParams.get("mfr"), "PFIZER|ZYDUS", "names travel as a | list");
  assert.equal(url.searchParams.get("generic"), "VITAMIN B1, B6, B12|PACLITAXEL", "a comma inside a name stays in the name");
  assert.deepEqual({ ...F(), ...readFilters(url.search) }, f);
});

test("a link's payer groups and search picks are read in their spelling; nonsense is dropped", () => {
  assert.deepEqual(readFilters("?pgroup=gov:CGHS,cash(tpa):Insurance-Tpa,nogroup,GOV:"), { payerGroups: ["GOV:cghs", "CASH(TPA):insurance-tpa"] });
  assert.deepEqual(readFilters("?item=101158,abc,12,101158"), { items: ["101158"] });
  assert.deepEqual(readFilters("?mfr=%20PFIZER%20%20LTD%20||ZYDUS"), { manufacturers: ["PFIZER LTD", "ZYDUS"] });
  const many = Array.from({ length: SEARCH_MAX_PICKS + 5 }, (_, i) => String(100000 + i)).join(",");
  assert.equal(readFilters(`?item=${many}`).items.length, SEARCH_MAX_PICKS, "at most the backend's limit");
  assert.equal(bucketOf("CASH(TPA):insurance-tpa"), "CASH(TPA)");
});

test("payer groups are offered within the payers in play; with none, the chip waits for a payer", () => {
  const ov = formularyApplies("overview");
  assert.deepEqual(payerGroupChoices(OPTIONS, F(), ov), { options: [], locked: WHY.payerGroupNeedsPayer, shows: "Pick a payer first" });
  assert.deepEqual(payerGroupChoices(OPTIONS, F({ payers: ["GOV"] }), ov).options.map((o) => [o.key, o.hint]),
    [["GOV:cghs", "GOV"], ["GOV:corporate-psu", "GOV"], ["GOV:echs", "GOV"]]);
  // Corporate PSU sits under both payers: one option under each.
  assert.deepEqual(payerGroupChoices(OPTIONS, F({ payers: ["CASH(TPA)", "GOV"] }), ov).options.filter((o) => o.label === "Corporate PSU").map((o) => o.hint),
    ["Insurance (TPA)", "GOV"]);
  // Cash and Not in payer master are one group each: nothing to pick.
  assert.deepEqual(payerGroupChoices(OPTIONS, F({ payers: ["CASH", "NOT IN PAYER MASTER"] }), ov), { options: [], locked: WHY.payerGroupOneGroup, shows: "One group" });
  // A tab with fixed payers offers theirs: the scheme views GOV, Cash & TPA the TPA groups.
  assert.deepEqual(impliedBuckets(F(), formularyApplies("scheme")), ["GOV"]);
  assert.deepEqual(impliedBuckets(F(), spendApplies("scheme")), ["GOV"]);
  assert.deepEqual(payerGroupChoices(OPTIONS, F(), spendApplies("cash")).options.map((o) => o.key), ["CASH(TPA):corporate-psu", "CASH(TPA):insurance-tpa"]);
  assert.deepEqual(impliedBuckets(F({ payers: ["CASH"] }), spendApplies("cash")), ["CASH"], "a payer picked wins over the fixed ones");
  assert.deepEqual(impliedBuckets(F(), revenueApplies()), [], "no payer picked and none fixed");
});

test("fitFilters keeps payer groups under the payers in play, and a payer with every group picked is whole", () => {
  const ov = formularyApplies("overview");
  const fit = (patch, applies = ov) => fitFilters(F(patch), OPTIONS, applies).payerGroups;
  assert.deepEqual(fit({ payers: ["GOV"], payerGroups: ["CASH(TPA):insurance-tpa", "GOV:echs", "GOV:cghs", "GOV:gone"] }), ["GOV:cghs", "GOV:echs"],
    "a group under a payer not picked, or no longer offered, goes; the options' order");
  assert.deepEqual(fit({ payers: ["GOV"], payerGroups: [] }), []);
  assert.deepEqual(fit({ payerGroups: ["GOV:cghs"] }), [], "no payer picked on a tab without fixed payers: no group");
  assert.deepEqual(fit({ payers: ["GOV", "CASH(TPA)"], payerGroups: ["GOV:cghs", "GOV:corporate-psu", "GOV:echs", "CASH(TPA):insurance-tpa"] }),
    ["CASH(TPA):insurance-tpa"], "every GOV group picked = GOV whole");
  assert.deepEqual(fit({ payerGroups: ["GOV:cghs", "CASH(TPA):insurance-tpa"] }, formularyApplies("scheme")), ["GOV:cghs"], "the scheme views take GOV's");
  // A tab that does not apply the payer group keeps the page's pick for the tabs that do.
  assert.deepEqual(fit({ payerGroups: ["GOV:cghs"] }, formularyApplies("rules")), ["GOV:cghs"]);
  assert.deepEqual(shownFilters(F({ payerGroups: ["GOV:cghs"] }), OPTIONS, formularyApplies("rules")).payerGroups, []);
});

test("on a tab that locks Payer, a payer held for other tabs never decides the payer groups", () => {
  for (const scheme of [formularyApplies("scheme"), spendApplies("scheme")]) {
    // a non-GOV payer held from Overview: a GOV group picked here is kept, shown and sent
    const f = F({ payers: ["CASH(TPA)"], payerGroups: ["GOV:cghs"] });
    const shown = shownFilters(f, OPTIONS, scheme);
    assert.deepEqual(shown.payerGroups, ["GOV:cghs"]);
    assert.ok(payerGroupChoices(OPTIONS, shown, scheme).options.some((o) => o.key === "GOV:cghs"));
    assert.equal(apiParams(shown).PayerGroup, "GOV:cghs");
  }
  // a TPA group held from Overview is not shown nor sent on a GOV-only tab
  const shown = shownFilters(F({ payers: ["CASH(TPA)"], payerGroups: ["CASH(TPA):insurance-tpa"] }), OPTIONS, formularyApplies("scheme"));
  assert.deepEqual(shown.payerGroups, []);
  assert.equal(apiParams(shown).PayerGroup, undefined);
});

test("every payer picked is no payer filter: no group is offered or sent, and the lock says why", () => {
  const items = formularyApplies("items");
  const shown = shownFilters(F({ payers: OPTIONS.payers.map((p) => p.key), payerGroups: ["CASH(TPA):insurance-tpa"] }), OPTIONS, items);
  assert.deepEqual([shown.payers, shown.payerGroups], [[], []]);
  assert.match(payerGroupChoices(OPTIONS, shown, items).locked, /not all of them/);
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

test("apiParams sends the payer groups the tab's payers take and the search picks it applies", () => {
  const f = F({
    payers: ["GOV"], payerGroups: ["GOV:cghs"], items: ["101158"], manufacturers: ["PFIZER", "A, B LTD"], generics: ["VITAMIN B1, B6, B12"],
  });
  assert.deepEqual(apiParams(shownFilters(f, OPTIONS, revenueApplies())), {
    Month: "2026-08", Payer: "GOV", PayerGroup: "GOV:cghs", Item: "101158", Manufacturer: "PFIZER|A, B LTD", Generic: "VITAMIN B1, B6, B12",
  });
  // The Overview is kept per unit and month: no search; its payer group applies.
  assert.deepEqual(apiParams(shownFilters(f, OPTIONS, formularyApplies("overview"))), { Month: "2026-08", Payer: "GOV", PayerGroup: "GOV:cghs" });
  // Cash & TPA: a GOV group is not one of its payers'; the Item chip is the Brand filter there.
  const cash = F({ payerGroups: ["GOV:cghs", "CASH(TPA):insurance-tpa"], items: ["101158"], manufacturers: ["PFIZER"] });
  assert.deepEqual(apiParams(shownFilters(cash, OPTIONS, spendApplies("cash"))), { Month: "2026-08", PayerGroup: "CASH(TPA):insurance-tpa", Manufacturer: "PFIZER" });
  // With a rule, a group under a payer the tab does not take is left out.
  assert.deepEqual(apiParams(cash, spendApplies("scheme")), { PayerGroup: "GOV:cghs", Manufacturer: "PFIZER" });
  // Purchases: no payer group; manufacturers and molecules still apply.
  assert.deepEqual(apiParams(shownFilters(cash, OPTIONS, spendApplies("prices"))), { Month: "2026-08", Manufacturer: "PFIZER" });
});

test("Duplicate molecules sends every payer, its groups, drug segments and the Item pick, never a status", () => {
  const f = F({
    payers: ["GOV", "NOT IN PAYER MASTER"], payerGroups: ["GOV:cghs"], segments: ["onco", "consumables"], statuses: ["formulary"],
    items: ["101158"], generics: ["NIVOLUMAB"],
  });
  const dup = spendApplies("duplicates");
  assert.deepEqual(apiParams(shownFilters(f, OPTIONS, dup), dup), {
    Month: "2026-08", Segment: "onco", Payer: "GOV,NOT IN PAYER MASTER", PayerGroup: "GOV:cghs", Item: "101158", Generic: "NIVOLUMAB",
  });
  // The tabs with a brand switch keep their Brand filter as the item pick: the Item chip is not sent.
  assert.equal(apiParams(shownFilters(f, OPTIONS, spendApplies("scheme")), spendApplies("scheme")).Item, undefined);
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
  const none = { pgroup: undefined, status: undefined, mnc: undefined, fy: undefined, item: undefined, mfr: undefined, generic: undefined };
  assert.deepEqual(aiListFilters(f), { ...none, segment: "onco,consumables", payer: "CASH,GOV", region: "Karnataka" });
  assert.deepEqual(aiListFilters(F({ payers: ["GOV"] })), { ...none, segment: "ALL", payer: "GOV", region: undefined });
  assert.deepEqual(aiListFilters(F({ payerGroups: ["GOV:cghs", "GOV:echs"], items: ["101158"], manufacturers: ["PFIZER", "A, B LTD"], generics: ["PACLITAXEL"] })),
    { ...none, segment: "ALL", payer: "ALL", region: undefined, pgroup: "GOV:cghs,GOV:echs", item: "101158", mfr: "PFIZER|A, B LTD", generic: "PACLITAXEL" });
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
  const g = shownFilters(F({ payers: ["GOV"], payerGroups: ["GOV:cghs"], items: ["101158", "102953"], manufacturers: ["PFIZER"], generics: ["A", "B", "C"] }), OPTIONS);
  assert.equal(selectionWords(g, OPTIONS, revenueApplies()), "All hospitals · Aug-26 · GOV · Payer group: CGHS · 2 items · PFIZER · 3 molecules");
  const three = shownFilters(F({ payers: ["GOV"], payerGroups: ["GOV:cghs", "GOV:echs"] }), OPTIONS);
  assert.equal(selectionWords(three, OPTIONS, revenueApplies()), "All hospitals · Aug-26 · GOV · Payer group: CGHS + ECHS");
  assert.equal(selectionWords(g, OPTIONS, formularyApplies("overview")), "All hospitals · Aug-26 · GOV · Payer group: CGHS", "search words only where it applies");
});

// The v10 filter strip moved chips and added Reset, but links already shared must open the same
// view: the address-bar names and the defaults stay exactly as they were.
test("guard: the filters' URL names and defaults are unchanged", () => {
  assert.deepEqual(URL_KEYS, {
    units: "unit", regions: "region", fys: "fy", month: "month", type: "type",
    segments: "segment", payers: "payer", payerGroups: "pgroup", statuses: "status", mnc: "mnc",
    items: "item", manufacturers: "mfr", generics: "generic",
  });
  assert.deepEqual(EMPTY_FILTERS, {
    units: [], regions: [], fys: [], month: "", type: "ALL", segments: [], payers: [], payerGroups: [], statuses: [], mnc: [],
    items: [], manufacturers: [], generics: [],
  });
});
