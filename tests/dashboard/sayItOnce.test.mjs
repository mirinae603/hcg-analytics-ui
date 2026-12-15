// The declutter helpers (DESIGN.md "The Say It Once Rule"): a % line over month bars labels every
// point up to six months, then only the selected, highest and lowest; a budget every bullet row
// shares is said once; a panel's context fits whole or warns while building. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sources } from "./_sources.mjs";
import { RATE_LABEL_ALL, clampCentre, fitAxisLabels, rateLabelIndices, sharedPriorLabel, sharedTarget, textW } from "../../src/components/portfolio/ledger/scale.ts";

test("up to six points, every point with a value is labelled", () => {
  assert.equal(RATE_LABEL_ALL, 6);
  assert.deepEqual(rateLabelIndices([90, 91, null, 93, 94, 95], 5), [0, 1, 3, 4, 5]);
  assert.deepEqual(rateLabelIndices([], null), []);
});

test("past six, the selected month, the highest and the lowest", () => {
  const v = [92, 95, 91, 93, 97, 94, 96, 90, 93, 94, 95, 92];
  assert.deepEqual(rateLabelIndices(v, 11), [4, 7, 11]);
  assert.deepEqual(rateLabelIndices(v, 4), [4, 7], "the selected month can be the highest");
  assert.deepEqual(rateLabelIndices(v, null), [4, 7]);
  assert.deepEqual(rateLabelIndices([...v.slice(0, 11), null], 11), [4, 7], "a selected month with no value has no label");
});

test("a target every row shares is said once; differing or missing targets are not", () => {
  assert.equal(sharedTarget([{ target: 95 }, { target: 95 }, { target: null }]), 95);
  assert.equal(sharedTarget([{ target: 95 }, { target: 98 }]), null);
  assert.equal(sharedTarget([{}, { target: null }]), null);
});

test("a bridge's axis prints its ends only where they do not overprint each other", () => {
  const ends = [{ text: "₹ 1,500 L", at: 100 }, { text: "₹ 0", at: 0 }];
  const room = Math.ceil(textW("₹ 1,500 L", 11) + textW("₹ 0", 11)) + 8;
  assert.deepEqual(fitAxisLabels(ends, room, 11).map((l) => [l.text, l.anchor]), [["₹ 0", "start"], ["₹ 1,500 L", "end"]]);
  assert.deepEqual(fitAxisLabels(ends, room - 2, 11).map((l) => l.text), ["₹ 1,500 L"], "too narrow: the far end alone, it gives the scale");
  const dip = [{ text: "₹ 900 L", at: 100 }, { text: "−₹ 300 L", at: 0 }, { text: "₹ 0", at: 25 }];
  assert.deepEqual(fitAxisLabels(dip, 400, 11).map((l) => l.anchor), ["start", "middle", "end"]);
  assert.deepEqual(fitAxisLabels(dip, 120, 11).map((l) => l.text), ["−₹ 300 L", "₹ 900 L"], "₹ 0 gives way first");
});

test("a month before every row shares is named once, by the legend, not under each row", () => {
  const p = (value, label = "Oct-26") => ({ prior: { value, label } });
  assert.equal(sharedPriorLabel([p(85.05), p(91.2), {}]), "Oct-26");
  assert.equal(sharedPriorLabel([p(85.05), p(91.2, "Sep-26")]), null, "two months: each row names its own");
  assert.equal(sharedPriorLabel([p(null), {}]), null, "no month before: nothing to name");
});

test("a month chart's end labels slide inward to stay whole", () => {
  assert.equal(clampCentre(340, 50, 30, 344), 319, "the last % box ends at the plot's edge");
  assert.equal(clampCentre(40, 30, 30, 344), 45, "the first month's name starts at the plot's start");
  assert.equal(clampCentre(200, 50, 30, 344), 200, "a label with room stays on its mark");
  assert.equal(clampCentre(10, 80, 0, 60), 30, "wider than the plot: centred on it");
});

test("a panel context built from data never carries a hospital's name, and a dropped one warns", () => {
  // HIS names run to 45 characters ("HCG Curie- AR Ansari Cancer Institute, Ranchi"): over the
  // 28 a context may have, such a context would never show. The strip names the hospital.
  const ctx = /\bcontext=\{[^`{}\n]*`[^`\n]*\$\{[^}]*(nameOf\(|his_name|\.name\b)/;
  const bad = sources().filter(([p, t]) => /\.tsx$/.test(p) && ctx.test(t)).map(([p]) => p);
  assert.deepEqual(bad, []);
  const panel = readFileSync(new URL("../../src/components/portfolio/ledger/panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /contextTooLong = context != null && context\.length > CONTEXT_MAX/);
  assert.match(panel, /console\.warn\(`ChartPanel/, "a context too long to show says so in development");
});
