// The searchable multi-select's logic (src/components/common/multiSelect.ts). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import {
  SEARCH_FROM, applyPreset, chipText, committed, draftOf, filterOptions, isPreset, normalise, selectAllState, toggleAllVisible, toggleOne,
} from "../../src/components/common/multiSelect.ts";

const UNITS = [
  { key: "HC05", label: "HCG KR, Bangalore", hint: "HC05" },
  { key: "HC06", label: "HCG DR, Bangalore", hint: "HC06" },
  { key: "HS01", label: "HCG Rajkot", hint: "HS01" },
  { key: "HO02", label: "HCG Ratlam", hint: "HO02", disabled: true },
];

test("search matches the label, the code and the hint, whatever the case", () => {
  assert.deepEqual(filterOptions(UNITS, "bangalore").map((o) => o.key), ["HC05", "HC06"]);
  assert.deepEqual(filterOptions(UNITS, " hs01 ").map((o) => o.key), ["HS01"]);
  assert.deepEqual(filterOptions(UNITS, "").map((o) => o.key), ["HC05", "HC06", "HS01", "HO02"]);
  assert.deepEqual(filterOptions(UNITS, "nowhere"), []);
  assert.equal(SEARCH_FROM, 8);
});

test("Select All acts on the options the search shows, never a disabled one", () => {
  const visible = filterOptions(UNITS, "bangalore");
  assert.deepEqual(toggleAllVisible(["HS01"], visible), ["HS01", "HC05", "HC06"]);
  assert.deepEqual(toggleAllVisible(["HS01", "HC05", "HC06"], visible), ["HS01"], "all shown picked: unpicks them only");
  assert.deepEqual(toggleAllVisible([], UNITS), ["HC05", "HC06", "HS01"], "the disabled one is left out");
  assert.deepEqual(toggleOne(["HC05"], "HC06"), ["HC05", "HC06"]);
  assert.deepEqual(toggleOne(["HC05", "HC06"], "HC05"), ["HC06"]);
});

test("the Select All box is checked, mixed or empty over what is shown", () => {
  assert.equal(selectAllState([], UNITS), "none");
  assert.equal(selectAllState(["HC05"], UNITS), "some");
  assert.equal(selectAllState(["HC05", "HC06", "HS01"], UNITS), "all");
  assert.equal(selectAllState(["HC05", "HC06"], filterOptions(UNITS, "bangalore")), "all");
});

test("normalise: options' order, unknown and disabled keys out, every option = []", () => {
  assert.deepEqual(normalise(["HS01", "HC05"], UNITS), ["HC05", "HS01"]);
  assert.deepEqual(normalise(["HC05", "XX99", "HO02"], UNITS), ["HC05"]);
  assert.deepEqual(normalise(["HS01", "HC06", "HC05"], UNITS), []);
  assert.deepEqual(draftOf([], UNITS), ["HC05", "HC06", "HS01"], "the panel opens with everything ticked for all");
  assert.deepEqual(draftOf(["HC06"], UNITS), ["HC06"]);
});

test("where [] is nothing picked (the Year), a whole pick stays and the panel opens empty", () => {
  const YEARS = [{ key: "2026-27", label: "FY 2026-27" }];
  assert.deepEqual(normalise(["2026-27"], YEARS, false), ["2026-27"]);
  assert.deepEqual(normalise(["2026-27"], YEARS), [], "the default: every option = []");
  assert.deepEqual(draftOf([], YEARS, false), []);
  assert.deepEqual(draftOf([], YEARS), ["2026-27"]);
});

test("closing the panel without a change commits nothing, whatever order the value is in", () => {
  // the Year chip: the page holds the years oldest first, the options are newest first; a close
  // with both still picked must not reach the page (its onChange resets the months)
  const YEARS = [{ key: "2026-27", label: "FY 2026-27" }, { key: "2025-26", label: "FY 2025-26" }];
  const value = ["2025-26", "2026-27"];
  assert.equal(committed(draftOf(value, YEARS, false), value, YEARS, false), null);
  assert.deepEqual(committed(["2025-26"], value, YEARS, false), ["2025-26"]);
  assert.deepEqual(committed([], value, YEARS, false), [], "the Year may be applied empty");
  // where [] is every option: nothing ticked cannot be applied, every option ticked is [] (no change from [])
  assert.equal(committed([], [], UNITS), null);
  assert.equal(committed(["HS01", "HC06", "HC05"], [], UNITS), null);
  assert.deepEqual(committed(["HS01", "HC05"], [], UNITS), ["HC05", "HS01"]);
});

test("the chip says all, one name, or how many", () => {
  assert.equal(chipText([], UNITS, "All units", "units"), "All units");
  assert.equal(chipText(["HC06"], UNITS, "All units", "units"), "HCG DR, Bangalore");
  assert.equal(chipText(["HC05", "HS01", "HC06"], UNITS, "All units", "units"), "3 units");
  assert.equal(chipText(["ZZ01"], UNITS, "All units", "units"), "ZZ01");
});

test("a preset sets the pick to its groups that can be picked, in the options' order, and shows pressed while the pick is it", () => {
  const MNC = [
    { key: "mnc-immuno", label: "MNC immunotherapy" }, { key: "indian-immuno", label: "Indian immunotherapy" },
    { key: "mnc-other", label: "MNC non-immunotherapy" }, { key: "not-listed", label: "Not on MNC list" },
  ];
  const overall = { key: "overall-mnc", label: "Overall MNC products", keys: ["mnc-other", "mnc-immuno", "indian-immuno"] };
  const immuno = { key: "immuno-all", label: "Overall immunotherapy", keys: ["mnc-immuno", "indian-immuno", "gone"] };
  assert.deepEqual(applyPreset(overall, MNC), ["mnc-immuno", "indian-immuno", "mnc-other"]);
  assert.deepEqual(applyPreset(immuno, MNC), ["mnc-immuno", "indian-immuno"], "a key the list does not offer is left out");
  assert.equal(isPreset(["indian-immuno", "mnc-immuno"], immuno, MNC), true, "in any order");
  assert.equal(isPreset(["mnc-immuno", "indian-immuno", "mnc-other"], immuno, MNC), false);
  assert.equal(isPreset(applyPreset(overall, MNC), overall, MNC), true);
  // Applied, the preset is a pick like any other: committed as the filter's value.
  assert.deepEqual(committed(applyPreset(overall, MNC), [], MNC), ["mnc-immuno", "indian-immuno", "mnc-other"]);
});
