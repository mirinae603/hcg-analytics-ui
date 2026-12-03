// The Consumption and MNC products tabs' shapes (src/components/portfolio/formulary/consumption.ts).
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import {
  CONSUMABLES, READING_NOTE, columnGroups, drillGroups, headlineCards, listedPlaces, readingNote,
  regionGroups, segmentBars, tableColumns,
} from "../../src/components/portfolio/formulary/consumption.ts";

const block = (o) => ({ lines: 1, ...o });
const split = (all, ip, op) => ({ ...block(all), ip: block(ip), op: block(op) });

const COLUMNS = [
  { key: "formulary", label: "Formulary" },
  { key: "non_formulary", label: "Non-formulary" },
  { key: "out_of_formulary", label: "Out of formulary" },
  { key: CONSUMABLES, label: "Consumables" },
];
const HEADLINE = split(
  { formulary: 100, non_formulary: 10, out_of_formulary: 5, consumables: 20, drugs: 115, total: 135 },
  { formulary: 90, non_formulary: 8, out_of_formulary: 4, consumables: 15, drugs: 102, total: 117 },
  { formulary: 10, non_formulary: 2, out_of_formulary: 1, consumables: 5, drugs: 13, total: 18 },
);

test("a card per column the answer shows, then the total, each with IP and OP", () => {
  const cards = headlineCards({ columns: COLUMNS, headline: HEADLINE });
  assert.deepEqual(cards.map((c) => c.key), ["formulary", "non_formulary", "out_of_formulary", "consumables", "total"]);
  assert.deepEqual(cards[0], { key: "formulary", label: "Formulary", all: 100, ip: 90, op: 10 });
  assert.deepEqual(cards.at(-1), { key: "total", label: "Total", all: 135, ip: 117, op: 18, total: true });
  // A status picked: the server sends only its column (consumables are out), and so are the cards.
  const oof = headlineCards({ columns: [COLUMNS[2]], headline: split({ out_of_formulary: 5, drugs: 5, total: 5 }, { out_of_formulary: 4, drugs: 4, total: 4 }, { out_of_formulary: 1, drugs: 1, total: 1 }) });
  assert.deepEqual(oof.map((c) => [c.key, c.all]), [["out_of_formulary", 5], ["total", 5]]);
});

test("table columns: IP and OP under each part, then Total IP, Total OP and IP + OP", () => {
  const cols = tableColumns(COLUMNS.slice(0, 2));
  assert.deepEqual(cols.map((c) => c.key), ["formulary.ip", "formulary.op", "non_formulary.ip", "non_formulary.op", "total.ip", "total.op", "total"]);
  assert.deepEqual(cols.map((c) => c.get(HEADLINE)), [90, 10, 8, 2, 117, 18, 135]);
  assert.deepEqual(cols.filter((c) => c.first).map((c) => c.key), ["formulary.ip", "non_formulary.ip", "total.ip"]);
  assert.deepEqual(cols.filter((c) => c.strong).map((c) => c.key), ["total"]);
  assert.deepEqual(columnGroups(cols), [{ group: "Formulary", span: 2 }, { group: "Non-formulary", span: 2 }, { group: "Total", span: 3 }]);
});

test("a missing amount reads as 0, never NaN", () => {
  const cols = tableColumns([{ key: "not_in_master", label: "Not in master" }]);
  assert.deepEqual(cols.map((c) => c.get(HEADLINE)), [0, 0, 117, 18, 135]);
});

test("segment bars carry every column's amount and the segment's own total", () => {
  const bars = segmentBars({
    columns: COLUMNS,
    by_segment: [
      { key: "onco", label: "Onco", ...split({ formulary: 60, non_formulary: 4, out_of_formulary: 2, drugs: 66, total: 66 }, {}, {}) },
      { key: "consumables", label: "Consumables", ...split({ consumables: 20, drugs: 0, total: 20 }, {}, {}) },
    ],
  });
  assert.deepEqual(bars[0], { key: "onco", label: "Onco", total: 66, values: { formulary: 60, non_formulary: 4, out_of_formulary: 2, consumables: 0 } });
  assert.deepEqual(bars[1].values, { formulary: 0, non_formulary: 0, out_of_formulary: 0, consumables: 20 }, "consumables: one part");
});

// ── MNC ──────────────────────────────────────────────────────────────────────
const MEASURES = [
  { key: "mnc-immuno", label: "MNC Immunotherapy", groups: ["mnc-immuno"] },
  { key: "indian-immuno", label: "Indian Immunotherapy", groups: ["indian-immuno"] },
  { key: "immuno-all", label: "Overall Immunotherapy", groups: ["mnc-immuno", "indian-immuno"] },
  { key: "mnc-incl-immuno", label: "Overall MNC (incl. MNC immunotherapy)", groups: ["mnc-immuno", "mnc-other"], to_confirm: true },
  { key: "mnc-excl-immuno", label: "MNC (excl. immunotherapy)", groups: ["mnc-other"], to_confirm: true },
];
const GROUPS = [
  { key: "mnc-immuno", label: "MNC immunotherapy" },
  { key: "indian-immuno", label: "Indian immunotherapy" },
  { key: "mnc-other", label: "MNC non-immunotherapy" },
  { key: "not-listed", label: "Not on MNC list" },
];

test("both readings of 'Overall MNC' say HCG is to confirm, as the answer flags them; the others say nothing", () => {
  assert.deepEqual(MEASURES.filter((m) => readingNote(m)).map((m) => m.key), ["mnc-incl-immuno", "mnc-excl-immuno"]);
  assert.equal(readingNote(MEASURES[4]), READING_NOTE);
  assert.equal(readingNote({ to_confirm: false }), null);
  assert.equal(readingNote({}), null, "an answer without the flag says nothing");
});

test("groups are coloured by their place on HCG's list, whatever their keys; the rest has no place", () => {
  assert.deepEqual(listedPlaces({ measures: MEASURES, groups: GROUPS }),
    { "mnc-immuno": 0, "indian-immuno": 1, "mnc-other": 2, "not-listed": null });
  const renamed = GROUPS.map((g) => ({ ...g, key: `x-${g.key}` }));
  const measures = MEASURES.map((m) => ({ ...m, groups: m.groups.map((k) => `x-${k}`) }));
  assert.deepEqual(Object.values(listedPlaces({ measures, groups: renamed })), [0, 1, 2, null]);
});

test("a measure opens on its groups, narrowed to the MNC filter's; nothing when none is left", () => {
  assert.deepEqual(drillGroups(["mnc-immuno", "indian-immuno"], []), ["mnc-immuno", "indian-immuno"]);
  assert.deepEqual(drillGroups(["mnc-immuno", "mnc-other"], ["mnc-other", "not-listed"]), ["mnc-other"]);
  assert.equal(drillGroups(["indian-immuno"], ["mnc-immuno"]), null);
});

test("a region's four groups: the single-group measures, and the rest of its total not on the list", () => {
  const row = { measures: { "mnc-immuno": 30, "indian-immuno": 12, "immuno-all": 42, "mnc-incl-immuno": 38, "mnc-excl-immuno": 8 }, total: 100 };
  const g = regionGroups({ measures: MEASURES, groups: GROUPS }, row);
  assert.deepEqual(g, { "mnc-immuno": 30, "indian-immuno": 12, "mnc-other": 8, "not-listed": 50 });
  assert.equal(Object.values(g).reduce((a, b) => a + b, 0), row.total, "the four add up to the region's total");
  // The MNC filter picks only listed groups: the region's total is theirs, nothing is left over.
  const only = regionGroups({ measures: MEASURES, groups: GROUPS }, { measures: { "mnc-immuno": 30, "indian-immuno": 0, "immuno-all": 30, "mnc-incl-immuno": 30, "mnc-excl-immuno": 0 }, total: 30 });
  assert.equal(only["not-listed"], 0);
});
