// The AI answer's colours (answerColours.ts, DESIGN.md "AI chat: colour"), round 4 (15-12-2026):
// "the AI chat cards and tables are orange only, make it also more colours". Colour by meaning
// where the name carries one; otherwise the answer series in order, never coral; coral only for a
// measure that means bad. The same rules colour a chart's series, its categories and slices, the
// table's data bars and the key figures; every fill keeps ink readable and every edge marks, and
// neighbouring hues stay apart for colour-blind readers. Run: npm run test:chat
import test from "node:test";
import assert from "node:assert/strict";
import {
  ANSWER_SERIES, KEY_FIGURE_WASH, MAX_CATEGORY_HUES, dataBars, familiesFor, figureSlotCh, huePerCategory, isTimeAxis,
  keyFigureColours, keyFigures, leadMeasure, meansBad, meaningOf,
} from "../../src/components/ai/answerColours.ts";
import { contrast as onCard, tint } from "../../src/components/portfolio/ledger/ink.ts";
import { themed, themedLayout } from "../../src/components/ai/plotlyTheme.ts";
import { CHART_FAMILIES, COLORS, FAMILY, SERIES_NAMES } from "../../src/styles/tokens.ts";
import { VISIONS, contrast, neighbours, worst } from "../dashboard/_color.mjs";

const fam = (name) => meaningOf(name)?.family ?? null;
const PALETTE = ["#3b5bdb", "#12b886", "#e0992f", "#e8604a", "#7048e8", "#0ea5e9"];

test("a name carrying a meaning wears the dashboards' family for it", () => {
  const cases = {
    formulary: "sage", "Formulary spend": "sage", formulary_spend: "sage",
    "Out of formulary": "coral", out_of_formulary_spend: "coral", oof: "coral",
    "Non-formulary": "stone", nf: "stone", consumables: "lavender",
    IP: "sky", ip_revenue: "sky", Inpatients: "sky", OP: "apricot", op_mrp: "apricot", outpatient_revenue: "apricot",
    "Cash & TPA": "aqua", tpa: "aqua", insurance: "aqua", scheme: "rose", gov: "rose",
    generic: "aqua", branded: "rose", margin: "sage", gross_margin: "sage", cost: "stone",
    // A rate keeps its meaning: margin % is sage, an out-of-formulary share coral.
    margin_pct: "sage", "Margin %": "sage", oof_share_pct: "coral", cash_share: "aqua",
  };
  for (const [name, f] of Object.entries(cases)) assert.equal(fam(name), f, name);
  assert.equal(meaningOf("Non-formulary").hatched, true, "non-formulary is hatched, as on the Formulary page");
  assert.equal(meaningOf("formulary").hatched, undefined);
  for (const name of ["purchase_value", "Vendor 1", "units_sold", "po_lines", "compliance_pct", "Unit A", 42, null]) assert.equal(meaningOf(name), null, String(name));
});

test("money missed is coral; coral is never given to anything else", () => {
  for (const name of ["margin_loss", "Margin missed", "saving_missed", "expired_value", "revenue_leakage", "wastage", "oof_spend", "Out-of-formulary spend by unit"]) {
    assert.ok(meansBad(name), name);
    assert.equal(fam(name), "coral", name);
  }
  for (const name of ["purchase_value", "margin", "formulary", "net_sales", "stock_value", "savings"]) assert.ok(!meansBad(name), name);
  // No family outside a meaning is ever coral.
  assert.ok(!ANSWER_SERIES.includes("coral"));
  const many = familiesFor(Array.from({ length: 12 }, (_, i) => `vendor_${i + 1}`));
  assert.ok(many.every((s) => s.family !== "coral"));
});

test("the answer series: the eight non-coral families, sky first, each once", () => {
  assert.deepEqual([...ANSWER_SERIES], ["sky", "apricot", "aqua", "rose", "butter", "sage", "lavender", "stone"]);
  assert.equal(new Set(ANSWER_SERIES).size, ANSWER_SERIES.length);
  assert.deepEqual([...ANSWER_SERIES].sort(), CHART_FAMILIES.filter((f) => f !== "coral" && f !== "mist").sort());
  // SERIES is the dashboards' order and keeps coral; the answer series is its own, validated below.
  assert.ok(SERIES_NAMES.includes("coral"));
});

test("names without a meaning take the answer series in order, skipping families a meaning took", () => {
  assert.deepEqual(familiesFor(["vendor_1", "vendor_2", "vendor_3"]).map((s) => s.family), ["sky", "apricot", "aqua"]);
  // IP takes sky and OP apricot: the unnamed third takes aqua, never a repeat.
  assert.deepEqual(familiesFor(["ip_revenue", "op_revenue", "other"]).map((s) => s.family), ["sky", "apricot", "aqua"]);
  assert.deepEqual(familiesFor(["value", "ip"]).map((s) => s.family), ["apricot", "sky"]);
  const eight = familiesFor(Array.from({ length: 8 }, (_, i) => `s${i}`)).map((s) => s.family);
  assert.equal(new Set(eight).size, 8, "eight series, eight families");
  assert.equal(familiesFor(Array.from({ length: 10 }, (_, i) => `s${i}`)).at(-1).family, "stone", "past the end: the last again, never cycled to sky");
});

test("time axes and long rankings keep one hue; a few named categories get one each", () => {
  for (const xs of [["Apr-26", "May-26"], ["2026-04", "2026-05"], ["April 2026", "May 2026"], ["Q1", "Q2"], [2025, 2026], ["2026-04-01", "2026-05-01"]]) {
    assert.ok(isTimeAxis(xs), JSON.stringify(xs));
    assert.ok(!huePerCategory(xs));
  }
  assert.ok(isTimeAxis(["Unit A"], "date"));
  for (const xs of [["Unit A", "Unit B"], ["Vendor 1", "Vendor 2", "Vendor 3"], ["Marketing", "Junior"]]) {
    assert.ok(!isTimeAxis(xs), JSON.stringify(xs));
    assert.ok(huePerCategory(xs));
  }
  assert.equal(MAX_CATEGORY_HUES, 8);
  assert.ok(huePerCategory(Array.from({ length: 8 }, (_, i) => `Vendor ${i}`)));
  assert.ok(!huePerCategory(Array.from({ length: 9 }, (_, i) => `Vendor ${i}`)), "a long ranking is one calm family");
  assert.ok(!huePerCategory(["Unit A"]), "one bar is one hue");
});

// Shaped as charts.py builds them: its default PALETTE.
const bar = (name, x, color = PALETTE[0], extra = {}) => ({ type: "bar", name, x, y: x.map((_, i) => 10 - i), marker: { color, cornerradius: 7 }, ...extra });

test("charts: one series over a few vendors gets a family per bar, outlined in its edge", () => {
  const vendors = ["Vendor 1", "Vendor 2", "Vendor 3", "Vendor 4"];
  const [t] = themed([bar("purchase_value", vendors)]);
  assert.deepEqual(t.marker.color, ["sky", "apricot", "aqua", "rose"].map((f) => FAMILY[f].fill));
  assert.deepEqual(t.marker.line.color, ["sky", "apricot", "aqua", "rose"].map((f) => FAMILY[f].edge));
  // Horizontal: the categories are on y.
  const [h] = themed([{ ...bar("purchase_value", []), orientation: "h", x: [3, 2, 1], y: vendors.slice(0, 3) }]);
  assert.deepEqual(h.marker.color, ["sky", "apricot", "aqua"].map((f) => FAMILY[f].fill));
});

test("charts: a trend, a long ranking and an unnamed histogram are sky; money missed is coral on every bar", () => {
  const months = ["Apr-26", "May-26", "Jun-26"];
  assert.equal(themed([bar("purchase_value", months)])[0].marker.color, FAMILY.sky.fill);
  const twelve = Array.from({ length: 12 }, (_, i) => `Item 1002${String(i).padStart(2, "0")}`);
  assert.equal(themed([bar("consumption_value", twelve)])[0].marker.color, FAMILY.sky.fill);
  assert.equal(themed([{ type: "histogram", x: [1, 2, 3], marker: { color: PALETTE[0] } }])[0].marker.color, FAMILY.sky.fill);
  // A category axis the backend typed as dates is time.
  assert.equal(themed([bar("value", ["A", "B"])], { layout: { xaxis: { type: "date" } } })[0].marker.color, FAMILY.sky.fill);
  const [oof] = themed([bar("oof_spend", ["Unit A", "Unit B", "Unit C"])]);
  assert.equal(oof.marker.color, FAMILY.coral.fill, "out of formulary by unit stays coral: it means bad");
  const [loss] = themed([bar("margin_loss", months)]);
  assert.equal(loss.marker.color, FAMILY.coral.fill);
});

test("charts: IP vs OP by month keep their meanings; several unnamed series one family each", () => {
  const months = ["Apr-26", "May-26"];
  const [ip, op] = themed([bar("ip_revenue", months, PALETTE[0]), bar("op_revenue", months, PALETTE[1])]);
  assert.deepEqual([ip.marker.color, op.marker.color], [FAMILY.sky.fill, FAMILY.apricot.fill]);
  const three = themed([bar("unit_a", months, PALETTE[0]), bar("unit_b", months, PALETTE[1]), bar("unit_c", months, PALETTE[2])]);
  assert.deepEqual(three.map((t) => t.marker.color), ["sky", "apricot", "aqua"].map((f) => FAMILY[f].fill));
});

test("charts: a trace with no colour at all is themed too; a chosen colour stays", () => {
  const [none] = themed([{ type: "bar", name: "spend", x: ["Apr-26", "May-26"], y: [1, 2] }]);
  assert.equal(none.marker.color, FAMILY.sky.fill);
  const [kept] = themed([bar("spend", ["Unit A", "Unit B"], "#123456")]);
  assert.equal(kept.marker.color, "#123456");
});

test("charts: a formulary split's slices by meaning, non-formulary hatched; the legend gives way to labels", () => {
  const pie = { type: "pie", labels: ["Formulary", "Out of formulary", "Non-formulary"], values: [74, 18, 8], marker: { colors: PALETTE.slice(0, 3) }, textinfo: "label+percent" };
  const [p] = themed([pie]);
  assert.deepEqual(p.marker.colors, [FAMILY.sage.fill, FAMILY.coral.fill, FAMILY.stone.fill]);
  assert.deepEqual(p.marker.pattern.shape, ["", "", "/"]);
  assert.deepEqual(p.marker.pattern.fgcolor, [FAMILY.sage.edge, FAMILY.coral.edge, FAMILY.stone.edge]);
  assert.equal(themedLayout({ data: [pie], layout: { showlegend: true } }).showlegend, false);
  // Unnamed slices take the answer series, past the eighth a paler step.
  const [many] = themed([{ type: "pie", labels: Array.from({ length: 10 }, (_, i) => `Group ${i}`), values: Array(10).fill(1) }]);
  assert.deepEqual(many.marker.colors.slice(0, 8), ANSWER_SERIES.map((f) => FAMILY[f].fill));
  assert.match(many.marker.colors[8], /^rgb\(/);
  assert.equal(many.marker.pattern, undefined, "no hatch without a non-formulary slice");
});

test("payers: Cash and TPA drawn apart never share a colour (TPA takes sky); together they stay aqua", () => {
  assert.deepEqual(familiesFor(["Cash", "TPA", "Scheme", "Corporate"]).map((s) => s.family), ["aqua", "sky", "rose", "apricot"],
    "the rest rotate past sky, which TPA took");
  assert.deepEqual(familiesFor(["cash_revenue", "insurance_revenue"]).map((s) => s.family), ["aqua", "sky"]);
  assert.deepEqual(familiesFor(["Cash & TPA", "Scheme"]).map((s) => s.family), ["aqua", "rose"], "the combined bucket is aqua");
  assert.deepEqual(familiesFor(["TPA", "Scheme"]).map((s) => s.family), ["aqua", "rose"], "TPA alone keeps its bucket's aqua");
  // One revenue series over the payers: a family per bar, the first two apart.
  const [t] = themed([{ type: "bar", name: "revenue", x: ["Cash", "TPA", "Scheme", "Corporate"], y: [4, 3, 2, 1], marker: { color: PALETTE[0] } }]);
  assert.deepEqual(t.marker.color, ["aqua", "sky", "rose", "apricot"].map((f) => FAMILY[f].fill));
});

const cols = [
  { key: "vendor_name", label: "Vendor" }, { key: "purchase_value", label: "Purchase value" }, { key: "po_lines", label: "PO lines" }, { key: "change", label: "Change" },
];
const rows = [
  { vendor_name: "Vendor 1", purchase_value: 2.8e6, po_lines: 412, change: 4 },
  { vendor_name: "Vendor 2", purchase_value: 2.3e6, po_lines: 380, change: -2 },
  { vendor_name: "Vendor 3", purchase_value: 1.9e6, po_lines: 295, change: 1 },
];
const kinds = ["text", "inr", "num", "num"];

test("table: every money or count column gets a data bar in its own family, in column order", () => {
  const bars = dataBars(cols, rows, kinds);
  assert.equal(bars[0], null, "text never gets a bar");
  assert.deepEqual(bars[1], { family: "sky", max: 2.8e6 });
  assert.deepEqual(bars[2], { family: "apricot", max: 412 });
  assert.equal(bars[3], null, "a signed column is a change, not a magnitude");
  assert.equal(leadMeasure(bars, kinds), 1, "a narrow table shows the money column next");
  assert.deepEqual(dataBars(cols, rows.slice(0, 2), kinds), [null, null, null, null], "two rows compare fine unaided");
  // Meanings win: formulary sage, out of formulary coral, non-formulary hatched stone.
  const split = dataBars(
    [{ key: "unit" }, { key: "formulary_spend" }, { key: "out_of_formulary_spend" }, { key: "non_formulary_spend" }, { key: "lines" }],
    rows.map((_, i) => ({ unit: `Unit ${i}`, formulary_spend: 5 + i, out_of_formulary_spend: 1 + i, non_formulary_spend: i + 0.5, lines: 9 })),
    ["text", "inr", "inr", "inr", "num"],
  );
  assert.deepEqual(split.slice(1).map((b) => b.family), ["sage", "coral", "stone", "sky"]);
  assert.equal(split[3].hatched, true, "non-formulary's bar is hatched");
  assert.equal(split[1].hatched, undefined);
});

test("table: a barred figure sits in a slot as wide as its column's widest, so no bar passes under a digit", () => {
  assert.equal(figureSlotCh(["28.40", "8.70", "123.45"]), 6, "the widest figure sets the slot");
  assert.equal(figureSlotCh(["1,23,456", "412"]), 8, "separators count, so the slot never runs short");
  assert.equal(figureSlotCh(["412", "380", "95"]), 3);
  assert.equal(figureSlotCh([]), 0);
});

test("key figures: a family each, by meaning, else the answer series; coral only for money missed", () => {
  const t = {
    columns: [
      { key: "formulary_spend", label: "Formulary spend", kind: "inr" }, { key: "out_of_formulary_spend", label: "Out-of-formulary spend", kind: "inr" },
      { key: "compliance_pct", label: "Compliance %", kind: "pct" }, { key: "margin_loss", label: "Margin missed", kind: "inr" },
    ],
    rows: [{ formulary_spend: 5_240_000, out_of_formulary_spend: 980_000, compliance_pct: 84.2, margin_loss: 310_000 }],
  };
  const k = keyFigures(t);
  assert.deepEqual(k.map((f) => f.family), ["sage", "coral", "sky", "coral"]);
  assert.deepEqual(k.map((f) => f.value), ["₹52.40 L", "₹9.80 L", "84.20%", "₹3.10 L"]);
  const plain = keyFigures({ columns: [{ key: "value", kind: "inr" }, { key: "qty", kind: "num" }, { key: "items", kind: "num" }], rows: [{ value: 6.3e5, qty: 120, items: 31 }] });
  assert.deepEqual(plain.map((f) => f.family), ["sky", "apricot", "aqua"]);
  assert.equal(keyFigures({ columns: t.columns, rows: [t.rows[0], t.rows[0]] }), null, "two rows are a table");
  assert.equal(keyFigures({ columns: [{ key: "value" }], rows: [{ value: 1 }] }), null, "one figure is a sentence");
});

test("contrast: ink and ink-2 read on every fill; each family's ink reads on its key-figure wash; edges mark on white", () => {
  for (const f of CHART_FAMILIES) {
    const { fill, edge } = FAMILY[f];
    assert.ok(contrast(COLORS.ink, fill) >= 4.5, `ink on ${f}`);
    assert.ok(contrast(COLORS["ink-2"], fill) >= 4.5, `ink-2 on ${f}: ${contrast(COLORS["ink-2"], fill).toFixed(2)}`);
    assert.ok(contrast(edge, COLORS.surface) >= 3, `${f} edge on white`);
    const c = keyFigureColours({ family: f });
    assert.equal(c.background, tint(fill, KEY_FIGURE_WASH));
    // The wash is laid over the white answer: ledger/ink's contrast composites it first.
    assert.ok(onCard(c.label, c.background) >= 4.5, `${f} ink on its wash: ${onCard(c.label, c.background).toFixed(2)}`);
    assert.ok(onCard(COLORS.ink, c.background) >= 4.5, `figure ink on the ${f} wash`);
    assert.equal(c.border, edge, "framed in its edge: a pastel never stands alone");
  }
});

test("colour-blind: neighbouring answer hues stay apart, fills and edges, for every reader", () => {
  for (const key of ["fill", "edge"]) {
    const set = ANSWER_SERIES.map((f) => FAMILY[f][key]);
    for (const v of VISIONS) {
      const d = worst(neighbours(set), v);
      assert.ok(d >= (v === "normal" ? 20 : 8), `${key} ${v}: worst neighbouring pair ${d.toFixed(1)}`);
    }
  }
});
