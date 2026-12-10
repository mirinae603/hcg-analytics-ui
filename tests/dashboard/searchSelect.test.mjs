// The search filters' typeahead logic (src/components/common/searchSelect.ts): Item, Manufacturer
// and Generic, whose options the server searches. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { canPick, chipWords, keysNeedingLabels, mergePicked } from "../../src/components/common/searchSelect.ts";

const labels = new Map([
  ["101158", { key: "101158", label: "OPDYTA 100MG INJ VIAL", hint: "BMS · NIVOLUMAB" }],
  ["102953", { key: "102953", label: "TISHTHA 100MG INJ VIAL.", hint: "ZYDUS · NIVOLUMAB" }],
]);

test("the picks lead the list, ticked whatever the search shows, then the results not picked", () => {
  const results = [{ key: "101159", label: "OPDYTA 40MG INJ VIAL" }, { key: "102953", label: "TISHTHA 100MG INJ VIAL." }];
  assert.deepEqual(mergePicked(["102953", "999999"], labels, results).map((o) => [o.key, o.label]), [
    ["102953", "TISHTHA 100MG INJ VIAL."],
    ["999999", "999999"],
    ["101159", "OPDYTA 40MG INJ VIAL"],
  ], "a pick whose name has not arrived shows its key; a result already picked is not listed twice");
  assert.deepEqual(mergePicked([], labels, results), results);
});

test("the chip names one pick, counts several, and says the all-label for none", () => {
  assert.equal(chipWords([], labels, "items", "All items"), "All items");
  assert.equal(chipWords(["101158"], labels, "items", "All items"), "OPDYTA 100MG INJ VIAL");
  assert.equal(chipWords(["555555"], labels, "items", "All items"), "555555");
  assert.equal(chipWords(["101158", "102953"], labels, "items", "All items"), "2 items");
});

test("only picks without a known name are asked for", () => {
  assert.deepEqual(keysNeedingLabels(["101158", "555555", "666666"], labels), ["555555", "666666"]);
  assert.deepEqual(keysNeedingLabels(["101158"], labels), []);
});

test("no more than the limit can be ticked, and a pick can always be unticked", () => {
  assert.equal(canPick(["a", "b"], "c", 3), true);
  assert.equal(canPick(["a", "b", "c"], "d", 3), false);
  assert.equal(canPick(["a", "b", "c"], "b", 3), true);
});

test("a link's picks the data no longer holds are dropped; the rest take the server's spelling", async () => {
  const { reconcilePicks, droppedWords } = await import("../../src/components/common/searchSelect.ts");
  // asked: the two picks without a name; the server knows one, in its own spelling
  assert.deepEqual(reconcilePicks(["PFIZER", "pfizer  ltd", "GONE PHARMA"], ["pfizer  ltd", "GONE PHARMA"], [{ key: "PFIZER LTD", label: "PFIZER LTD" }]),
    { next: ["PFIZER", "PFIZER LTD"], dropped: ["GONE PHARMA"] });
  assert.deepEqual(reconcilePicks(["101158", "99999999"], ["101158", "99999999"], [{ key: "101158", label: "OPDYTA" }]),
    { next: ["101158"], dropped: ["99999999"] });
  // two spellings of one name become one pick
  assert.deepEqual(reconcilePicks(["zydus", "ZYDUS "], ["zydus", "ZYDUS "], [{ key: "ZYDUS", label: "ZYDUS" }]).next, ["ZYDUS"]);
  assert.deepEqual(reconcilePicks(["101158"], ["101158"], [{ key: "101158", label: "OPDYTA" }]), { next: ["101158"], dropped: [] });
  assert.equal(droppedWords(1, "items", "item").short, "1 item dropped");
  assert.match(droppedWords(2, "manufacturers", "manufacturer").full, /^2 manufacturers from the link are no longer in the data/);
});
