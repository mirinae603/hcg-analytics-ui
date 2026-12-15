// lib/money: lakhs, exact rupees, and one unit per column. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { columnScale, compactRupees, exactRupees, fmtInScale, headerWithUnit, lakhs, rupeeScale } from "../../src/lib/money.ts";

test("lakhs: whole lakhs from a crore, two decimals from a lakh, whole rupees below", () => {
  assert.equal(lakhs(10.2061e7), "₹ 1,021 L");
  assert.equal(lakhs(16.39e5), "₹ 16.39 L");
  assert.equal(lakhs(31030), "₹ 31,030");
  assert.equal(lakhs(99999.6), "₹ 1.00 L", "the band follows the printed value");
  assert.equal(lakhs(-4.3e6), "−₹ 43.00 L");
  assert.equal(lakhs(null), "—");
});

test("exact rupees with Indian grouping and paise", () => {
  assert.equal(exactRupees(102061364.55), "₹10,20,61,364.55");
  assert.equal(exactRupees(-12.5), "−₹12.50");
  assert.equal(exactRupees(-0.001), "₹0.00", "no minus on a figure that prints as zero");
  assert.equal(exactRupees(undefined), "—");
});

test("a column with ₹12.88 Cr and ₹98.50 L picks Cr and prints 12.88 and 0.99", () => {
  const s = columnScale([12.88e7, 98.5e5, null, "n/a"]);
  assert.deepEqual(s, { unit: "Cr", divisor: 1e7 });
  assert.equal(fmtInScale(12.88e7, s), "12.88");
  assert.equal(fmtInScale(98.5e5, s), "0.99");
  assert.equal(headerWithUnit("Total spend", s), "Total spend (₹ Cr)");
});

test("a column picks lakh, thousand or plain rupees from its largest value", () => {
  assert.equal(columnScale([98.5e5, 1e3]).unit, "L");
  assert.equal(columnScale([64250]).unit, "K");
  const r = columnScale([640, -820]);
  assert.equal(r.unit, "");
  assert.equal(headerWithUnit("Spend", r), "Spend (₹)");
  assert.equal(fmtInScale(640.4, r), "640");
  assert.equal(columnScale([]).unit, "");
});

test("a chart label's short figure takes the unit its own size calls for", () => {
  assert.equal(compactRupees(12.88e7), "₹12.9Cr");
  assert.equal(compactRupees(123.4e7), "₹123Cr", "whole crores from ₹100 Cr");
  assert.equal(compactRupees(98.5e5), "₹98.5L");
  assert.equal(compactRupees(64250), "₹64K");
  assert.equal(compactRupees(999.6), "₹1000");
  assert.equal(compactRupees(-4.3e6), "−₹43.0L");
  assert.equal(compactRupees(Number.NaN), "₹0");
  assert.equal(compactRupees(-0.4), "₹0", "a figure that rounds to zero never shows a minus");
  assert.equal(compactRupees(-400), "−₹400");
});

test("a figure too small for the column's unit prints <0.01; negatives take a minus sign", () => {
  const cr = rupeeScale(5e7);
  assert.equal(fmtInScale(8800, cr), "<0.01");
  assert.equal(fmtInScale(0, cr), "0.00");
  assert.equal(fmtInScale(-1.234e7, cr), "−1.23");
  assert.equal(fmtInScale(-0.0001, cr), "−<0.01", "a small loss never reads as a small gain");
  assert.equal(fmtInScale(-8800, cr), "−<0.01");
  assert.equal(fmtInScale(null, cr), "—");
  assert.equal(fmtInScale(12345678.9, columnScale([1e8])), "1.23");
  assert.equal(fmtInScale(1234567e7, cr), "12,34,567.00", "Indian grouping inside a unit");
});

test("a KPI page's figure takes the unit its own size calls for, spaced (inrAbbr, kpiFormat inr)", async () => {
  const { inrAbbr } = await import("../../src/lib/money.ts");
  const { inr, countAbbr, catName } = await import("../../src/lib/kpiFormat.ts");
  assert.equal(inrAbbr(12.88e7), "₹12.88 Cr");
  assert.equal(inrAbbr(98.5e5), "₹98.50 L");
  assert.equal(inrAbbr(64321), "₹64.3 K");
  assert.equal(inrAbbr(640.4), "₹640");
  assert.equal(inrAbbr(-1.2e7), "−₹1.20 Cr", "a minus sign, before the ₹");
  assert.equal(inrAbbr(null), "—");
  assert.equal(inr(60.47e7), "₹60.47 Cr", "Home's stock value prints as it always did");
  assert.equal(inr("1500"), "₹1.5 K", "a figure sent as text is read as its number");
  assert.equal(inr(undefined), "—");
  assert.equal(countAbbr(3416), "3,416");
  assert.equal(countAbbr(250400), "250k");
  assert.equal(countAbbr(1.25e6), "1.3M");
  assert.equal(catName("M01-Drugs"), "Drugs");
});
