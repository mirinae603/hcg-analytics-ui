// One unit per money column (DESIGN.md "The Unit In The Header Rule"), the same on the screen,
// in a copy, the PDF and Excel: aiFormat.tableLayout picks it from the column's largest value
// and names it in the header; a copied table carries plain numbers a sheet can add up.
// Run: npm run test:chat
import test from "node:test";
import assert from "node:assert/strict";
import { cellText, cellValue, plainText, tableHtml, tableLayout, tableTsv } from "../../src/lib/aiFormat.ts";

const vendors = {
  title: "Spend by vendor",
  columns: [{ key: "vendor_name", kind: "text" }, { key: "vendor_code" }, { key: "total_spend", kind: "inr" }, { key: "share_pct", kind: "pct" }],
  rows: [
    { vendor_name: "Vendor 1", vendor_code: "200101", total_spend: 128_800_000, share_pct: 15.4 },
    { vendor_name: "Vendor 2", vendor_code: "200108", total_spend: 97_400_000, share_pct: 11.6 },
    { vendor_name: "Vendor 3", vendor_code: "200115", total_spend: 9_850_000, share_pct: 1.2 },
    { vendor_name: "Vendor 4", vendor_code: "200122", total_spend: 40_000, share_pct: 0 },
    { vendor_name: "Vendor 5", vendor_code: "200129", total_spend: null, share_pct: null },
  ],
};

test("every figure in a money column is printed in the one unit its header names", () => {
  const l = tableLayout(vendors);
  const i = l.labels.indexOf("Total spend (₹ Cr)");
  assert.ok(i >= 0, l.labels.join(" | "));
  assert.deepEqual(l.rows.map((r) => cellText(l, r, i)), ["12.88", "9.74", "0.99", "<0.01", "—"]);
  for (const r of l.rows) assert.doesNotMatch(cellText(l, r, i), /Cr|L|K|₹/);
});

test("the code column still leads, and other columns keep their own formats", () => {
  const l = tableLayout(vendors);
  assert.equal(l.labels[0], "Vendor code");
  assert.equal(cellText(l, l.rows[0], l.labels.indexOf("Share %")), "15.40%", "a share prints to two places, as the dashboards do");
  assert.equal(l.names[l.labels.indexOf("Total spend (₹ Cr)")], "Total spend", "the CSV's header has no unit: its figures are exact");
});

test("a column under ₹1,000 keeps its paise, in rupees", () => {
  const l = tableLayout({ columns: [{ key: "item", kind: "text" }, { key: "mrp", kind: "inr" }], rows: [{ item: "A", mrp: 2.35 }, { item: "B", mrp: 640 }] });
  assert.equal(l.labels[1], "MRP (₹)");
  assert.deepEqual(l.rows.map((r) => cellText(l, r, 1)), ["2.35", "640.00"]);
});

test("a copied table holds plain numbers in the column's unit, so a sheet can sum them", () => {
  const lines = tableTsv(vendors).split("\n").map((ln) => ln.split("\t"));
  const i = lines[0].indexOf("Total spend (₹ Cr)");
  assert.deepEqual(lines.slice(1).map((c) => c[i]), ["12.88", "9.74", "0.99", "0.004", ""]);
  for (const c of lines.slice(1, 4)) assert.ok(Number.isFinite(Number(c[i])), c[i]);
  const l = tableLayout(vendors);
  assert.equal(cellValue(l, l.rows[0], i), 12.88);
});

test("the HTML copy keeps the printed form, under the same header", () => {
  const html = tableHtml(vendors);
  assert.match(html, />Total spend \(₹ Cr\)</);
  assert.match(html, />12\.88</);
  assert.doesNotMatch(html, /₹12\.88 Cr/, "the unit is in the header, not in each cell");
});

test("a markdown table in an answer becomes tab-separated rows in its plain text", () => {
  const md = "| Month | Net sales |\n|---|---|\n| Mar-26 | ₹3.98 Cr |";
  assert.equal(plainText(md), "Month\tNet sales\nMar-26\t₹3.98 Cr");
  assert.equal(plainText(md, { tables: "drop" }), "");
});
