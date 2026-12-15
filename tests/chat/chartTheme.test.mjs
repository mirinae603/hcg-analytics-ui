// Answer charts in the dashboards' craft (plotlyTheme.ts, DESIGN.md "Charts in answers"): plain
// words for database names, the app's face and tick colour over whatever the backend set, the
// pastel palette by meaning, else the answer series (answerColours.ts), with each mark's edge (bars
// outlined, lines in the edge, pies parted by white, heat-maps on the ramps), coral only for money
// missed, a rate as an ink line, and a chart that fits the pop-up. The colour rules themselves:
// tests/chat/answerColours.test.mjs. Run: npm run test:chat
import test from "node:test";
import assert from "node:assert/strict";
import { FONT_FALLBACK, MAX_SHARE, chartHeight, themed, themedLayout } from "../../src/components/ai/plotlyTheme.ts";
import { ANSWER_SERIES, meaningOf } from "../../src/components/ai/answerColours.ts";
import { COLORS, FAMILY, RAMPS } from "../../src/styles/tokens.ts";

// The answer series' fills and edges, in order (never coral).
const SERIES = ANSWER_SERIES.map((f) => FAMILY[f].fill);
const SERIES_EDGE = ANSWER_SERIES.map((f) => FAMILY[f].edge);

const MUT = "#8a91a3";
const INTER = "Inter, 'Segoe UI', -apple-system, sans-serif";
const combo = {
  data: [
    { type: "bar", name: "net_sales", x: ["Mar-26", "Apr-26"], y: [3.98e7, 4.12e7], marker: { color: "#3b5bdb" }, hovertemplate: "%{x}<br><b>%{customdata}</b><extra>net_sales</extra>" },
    { type: "scatter", mode: "lines+markers+text", name: "compliance_pct", x: ["Mar-26", "Apr-26"], y: [78.4, 80.9], yaxis: "y2", line: { color: "#1a1f36", shape: "spline" }, text: ["78.4%", "80.9%"], textfont: { size: 9.5 } },
  ],
  layout: {
    font: { family: INTER, size: 11.5, color: MUT },
    hoverlabel: { bgcolor: "#ffffff", font: { family: INTER, color: "#1a1f36" } },
    legend: { orientation: "h", y: -0.18, x: 0.5, xanchor: "center", font: { size: 10.5 } },
    showlegend: true,
    xaxis: { tickfont: { size: 10.5, color: MUT } },
    yaxis: { tickfont: { size: 10.5, color: MUT }, title: { text: "₹", font: { color: MUT } } },
    yaxis2: { tickfont: { size: 10.5, color: MUT }, overlaying: "y", side: "right" },
  },
};

test("trace names and the hover box's <extra> part are plain words", () => {
  const [bar, line] = themed(combo.data);
  assert.equal(bar.name, "Net sales");
  assert.match(bar.hovertemplate, /<extra>Net sales<\/extra>$/);
  assert.equal(line.name, "Compliance %");
});

test("a single measure over months is sky (round 4: no longer coral), a rate an ink line drawn straight", () => {
  const [bar, line] = themed(combo.data);
  assert.equal(bar.marker.color, FAMILY.sky.fill);
  assert.deepEqual(bar.marker.line, { color: FAMILY.sky.edge, width: 1 }, "a bar is outlined in its edge");
  assert.equal(line.line.color, COLORS.ink);
  assert.equal(line.line.shape, "linear");
  assert.equal(line.textfont.size, 12, "value labels in the meta role, never 9.5px");
});

test("several series take the answer series in order; a colour the backend chose stays", () => {
  const two = themed([
    { type: "bar", name: "vendor_1", marker: { color: "#3b5bdb" } },
    { type: "bar", name: "vendor_2", marker: { color: "#12b886" } },
    { type: "bar", name: "target", marker: { color: "#123456" } },
  ]);
  assert.deepEqual(two.map((t) => t.marker.color), [SERIES[0], SERIES[1], "#123456"]);
});

test("a series named for a meaning wears that meaning's family, as on the dashboards", () => {
  const [f, oof, nf, ip, op, other] = themed([
    { type: "bar", name: "formulary_spend", marker: { color: "#3b5bdb" } },
    { type: "bar", name: "out_of_formulary", marker: { color: "#12b886" } },
    { type: "bar", name: "non_formulary", marker: { color: "#e0992f" } },
    { type: "bar", name: "IP", marker: { color: "#e8604a" } },
    { type: "bar", name: "op_mrp", marker: { color: "#7048e8" } },
    { type: "bar", name: "unit_count", marker: { color: "#0ea5e9" } },
  ]);
  assert.equal(f.marker.color, FAMILY.sage.fill);
  assert.equal(oof.marker.color, FAMILY.coral.fill);
  assert.equal(nf.marker.color, FAMILY.stone.fill);
  assert.deepEqual(nf.marker.pattern, { shape: "/", fgcolor: FAMILY.stone.edge, fillmode: "overlay", size: 6, solidity: 0.15 }, "non-formulary is hatched");
  assert.equal(f.marker.pattern, undefined);
  assert.deepEqual(nf.marker.line, { color: FAMILY.stone.edge, width: 1 });
  assert.equal(ip.marker.color, FAMILY.sky.fill);
  assert.equal(op.marker.color, FAMILY.apricot.fill);
  // The first answer family no meaning took: sky and apricot are taken, so aqua.
  assert.equal(other.marker.color, FAMILY.aqua.fill);
  assert.equal(meaningOf("cost")?.family, "stone");
  assert.equal(meaningOf("units_sold"), null);
});

test("values print past the bar's end", () => {
  const [bar] = themed([{ type: "bar", name: "spend", text: ["₹1 Cr"], textposition: "inside", marker: { color: "#3b5bdb" } }]);
  assert.equal(bar.textposition, "outside");
  assert.equal(bar.cliponaxis, false);
});

test("the theme's face, hover box and legend win over the backend's", () => {
  const l = themedLayout(combo, { font: FONT_FALLBACK });
  assert.equal(l.font.family, FONT_FALLBACK);
  assert.doesNotMatch(JSON.stringify([l.font, l.hoverlabel, l.legend]), /Inter/);
  // Round 3: a white hover box framed by the rule, its words in ink (as the dashboards' readouts).
  assert.deepEqual([l.hoverlabel.bgcolor, l.hoverlabel.bordercolor, l.hoverlabel.font.color], [COLORS.surface, COLORS.rule, COLORS.ink]);
  assert.deepEqual([l.legend.x, l.legend.xanchor, l.legend.yanchor], [0, "left", "bottom"], "the legend sits above the plot, left");
  assert.deepEqual(l.colorway, SERIES);
  assert.ok(!l.colorway.includes(FAMILY.coral.fill), "coral is never a default hue");
});

test("axis ticks take the backend's size (never under 11px) but never its colour, on every axis", () => {
  const l = themedLayout(combo);
  for (const ax of [l.xaxis, l.yaxis, l.yaxis2]) {
    assert.equal(ax.tickfont.color, COLORS.sub);
    assert.equal(ax.tickfont.size, 11);
  }
  assert.equal(l.yaxis.title.font.color, COLORS.sub);
  assert.equal(themedLayout({ data: [], layout: { xaxis: { tickfont: { size: 13, color: MUT } } } }).xaxis.tickfont.size, 13);
});

const ranking = {
  data: [{ type: "bar", orientation: "h", name: "total_spend", y: Array.from({ length: 10 }, (_, i) => `Vendor ${i + 1}`), x: Array.from({ length: 10 }, (_, i) => 10 - i), marker: { color: "#3b5bdb" } }],
  layout: { xaxis: { tickvals: [0, 2, 4, 6, 8, 10], ticktext: ["0", "2", "4", "6", "8", "10"] }, yaxis: { autorange: "reversed" } },
};

test("in the pop-up a chart stays within 60% of the reading area", () => {
  const room = 440;
  const wide = themedLayout(ranking, { width: 900, room });
  const narrow = themedLayout(ranking, { width: 380, room });
  for (const l of [wide, narrow]) assert.ok(l.height <= room * 0.6, `${l.height}px in a ${room}px area`);
  assert.ok(themedLayout(ranking, { width: 900, room: 728 }).height <= Math.round(728 * MAX_SHARE), "the full page keeps room for the sources line");
  assert.equal(chartHeight(ranking), 370, "with no reading area known, the chart takes what it needs");
});

test("a narrow chart puts its labels above the bars and shows at most four value ticks", () => {
  const l = themedLayout(ranking, { width: 340, room: 600 });
  assert.equal(l.yaxis.showticklabels, false);
  assert.equal(l.annotations.length, 10);
  assert.equal(l.annotations[0].text, "Vendor 1");
  assert.ok(l.xaxis.tickvals.length <= 4);
  assert.equal(l.xaxis.ticktext.length, l.xaxis.tickvals.length);
  assert.equal(themedLayout(ranking, { width: 900 }).annotations, undefined);
});

test("series bars are outlined in their edges; series lines are drawn in them, dots ringed", () => {
  const bars = themed([
    { type: "bar", name: "unit_a", marker: { color: "#3b5bdb" } },
    { type: "bar", name: "unit_b", marker: { color: "#12b886" } },
  ]);
  assert.deepEqual(bars.map((t) => t.marker.line.color), [SERIES_EDGE[0], SERIES_EDGE[1]]);
  const lines = themed([
    { type: "scatter", mode: "lines+markers", name: "unit_a", line: { color: "#3b5bdb" }, marker: { color: "#3b5bdb" }, fill: "tozeroy" },
    { type: "scatter", mode: "lines+markers", name: "unit_b", line: { color: "#12b886" }, marker: { color: "#12b886" } },
  ]);
  assert.deepEqual(lines.map((t) => [t.line.color, t.line.width, t.marker.color, t.marker.line.color]),
    [[SERIES_EDGE[0], 2, SERIES[0], SERIES_EDGE[0]], [SERIES_EDGE[1], 2, SERIES[1], SERIES_EDGE[1]]]);
  assert.equal(lines[0].fillcolor, SERIES[0], "an area is the series fill");
});

test("a pie's slices are parted by white and print their figures in ink", () => {
  const [pie] = themed([{ type: "pie", labels: ["IP", "OP"], values: [2, 1], marker: { colors: ["#3b5bdb", "#12b886"] } }]);
  assert.deepEqual(pie.marker.colors, [SERIES[0], SERIES[1]]);
  assert.deepEqual(pie.marker.line, { color: COLORS.surface, width: 2 });
  assert.equal(pie.textfont.color, COLORS.ink);
});

// The shapes charts.py builds (hcg-analytics-api app/ai/charts.py _funnel, _waterfall, _scatter).
const PALETTE = ["#3b5bdb", "#12b886", "#e0992f", "#e8604a", "#7048e8", "#0ea5e9"];

test("a treemap's tiles by meaning, else the answer series, never the backend's palette; figures in ink", () => {
  // charts.py _treemap: one flat level, marker.colors filled from its PALETTE, a white 2px line.
  const tree = (labels) => ({ type: "treemap", labels, parents: labels.map(() => ""), values: labels.map((_, i) => 10 - i),
    marker: { colors: PALETTE.slice(0, labels.length), line: { width: 2, color: "#fff" } }, texttemplate: "%{label}<br>%{customdata}" });
  const [t] = themed([tree(["Vendor 1", "Vendor 2", "Vendor 3", "Vendor 4"])]);
  assert.deepEqual(t.marker.colors, SERIES.slice(0, 4));
  assert.ok(t.marker.colors.every((c) => !PALETTE.includes(c)), "no backend colour left");
  assert.deepEqual(t.marker.line, { color: COLORS.surface, width: 2 });
  assert.equal(t.textfont.color, COLORS.ink);
  const [split] = themed([tree(["Formulary", "Out of formulary", "Non-formulary"])]);
  assert.deepEqual(split.marker.colors, [FAMILY.sage.fill, FAMILY.coral.fill, FAMILY.stone.fill]);
  assert.deepEqual(split.marker.pattern.shape, ["", "", "/"]);
  const [bare] = themed([{ type: "treemap", labels: ["A", "B"], parents: ["", ""], values: [2, 1] }]);
  assert.deepEqual(bare.marker.colors, SERIES.slice(0, 2), "a treemap sent with no colours is coloured too");
});

test("a rate drawn as bars is coloured as a measure, never left in the backend's blue; a rate line stays ink", () => {
  const units = ["Unit A", "Unit B", "Unit C", "Unit D", "Unit E", "Unit F"];
  for (const name of ["compliance_pct", "oof_share_pct", "margin_pct"]) {
    const [t] = themed([{ type: "bar", name, x: units, y: [91, 88, 84, 79, 95, 90], marker: { color: PALETTE[0] } }]);
    const colours = [t.marker.color].flat();
    assert.ok(colours.every((c) => !PALETTE.includes(c)), `${name}: no backend colour`);
    assert.ok(t.marker.line?.color, `${name}: outlined in its edge`);
  }
  const [comp] = themed([{ type: "bar", name: "compliance_pct", x: units, y: [91, 88, 84, 79, 95, 90], marker: { color: PALETTE[0] } }]);
  assert.deepEqual(comp.marker.color, SERIES.slice(0, 6), "one rate over six units: a family per unit");
  const [oof] = themed([{ type: "bar", name: "oof_share_pct", x: units, y: [1, 2, 3, 4, 5, 6], marker: { color: PALETTE[0] } }]);
  assert.equal(oof.marker.color, FAMILY.coral.fill, "an out-of-formulary share means bad: coral");
  const [margin] = themed([{ type: "bar", name: "margin_pct", x: units, y: [1, 2, 3, 4, 5, 6], marker: { color: PALETTE[0] } }]);
  assert.equal(margin.marker.color, FAMILY.sage.fill, "margin % is sage");
  // Bars and a rate line: the bars keep the slot, the line stays ink.
  const [bars, line] = themed([
    { type: "bar", name: "net_sales", x: units, y: [1, 2, 3, 4, 5, 6], marker: { color: PALETTE[0] } },
    { type: "scatter", mode: "lines", name: "compliance_pct", x: units, y: [91, 88, 84, 79, 95, 90], line: { color: PALETTE[1] } },
  ]);
  assert.deepEqual(bars.marker.color, SERIES.slice(0, 6));
  assert.equal(line.line.color, COLORS.ink);
});

test("a funnel's stages take the answer series in order, outlined in their edges, figures in ink", () => {
  const [f] = themed([{ type: "funnel", y: ["Indented", "Ordered", "Received"], x: [9, 6, 4], marker: { color: PALETTE.slice(0, 3) }, textinfo: "value+percent initial" }]);
  assert.deepEqual(f.marker.color, SERIES.slice(0, 3));
  assert.deepEqual(f.marker.line.color, SERIES_EDGE.slice(0, 3));
  assert.equal(f.textfont.color, COLORS.ink);
});

test("a waterfall's rises are sage, falls coral and totals stone, each outlined", () => {
  const [w] = themed([{
    type: "waterfall", x: ["Revenue", "Cost", "Margin"], y: [10, -6, 4],
    increasing: { marker: { color: PALETTE[1] } }, decreasing: { marker: { color: PALETTE[3] } }, totals: { marker: { color: PALETTE[0] } },
    connector: { line: { color: "rgba(150,160,180,0.4)" } },
  }]);
  assert.deepEqual(w.increasing.marker, { color: FAMILY.sage.fill, line: { color: FAMILY.sage.edge, width: 1 } });
  assert.deepEqual(w.decreasing.marker, { color: FAMILY.coral.fill, line: { color: FAMILY.coral.edge, width: 1 } });
  assert.deepEqual(w.totals.marker, { color: FAMILY.stone.fill, line: { color: FAMILY.stone.edge, width: 1 } });
  const [kept] = themed([{ type: "waterfall", increasing: { marker: { color: "#00aa00" } } }]);
  assert.equal(kept.increasing.marker.color, "#00aa00", "a colour chosen on purpose stays");
});

test("a scatter coloured by a group keeps one series hue per group, dots ringed in its edge", () => {
  const groups = [PALETTE[0], PALETTE[1], PALETTE[0], PALETTE[2]];
  const [s] = themed([{ type: "scatter", mode: "markers", x: [1, 2, 3, 4], y: [4, 3, 2, 1], marker: { color: groups, line: { color: "#fff", width: 1 } } }]);
  assert.deepEqual(s.marker.color, [SERIES[0], SERIES[1], SERIES[0], SERIES[2]]);
  assert.deepEqual(s.marker.line.color, [SERIES_EDGE[0], SERIES_EDGE[1], SERIES_EDGE[0], SERIES_EDGE[2]]);
  assert.ok(s.marker.color.every((c) => !PALETTE.includes(c)), "no backend default survives");
});

test("a heat-map is drawn on the sky ramp (coral when it measures money missed); a diverging one coral to sage through white", () => {
  const [seq] = themed([{ type: "heatmap", z: [[1, 2]], colorscale: "Viridis" }]);
  assert.equal(seq.colorscale.at(-1)[1], RAMPS.sky[4]);
  assert.equal(seq.colorscale[0][1], COLORS.surface);
  const [loss] = themed([{ type: "heatmap", z: [[1, 2]] }], { layout: { title: { text: "Margin loss by unit and month" } } });
  assert.equal(loss.colorscale.at(-1)[1], RAMPS.coral[4]);
  const [div] = themed([{ type: "heatmap", z: [[-1, 1]], colorscale: "RdBu", zmid: 0 }]);
  assert.equal(div.colorscale[0][1], RAMPS.coral[4]);
  assert.deepEqual(div.colorscale.find(([at]) => at === 0.5), [0.5, COLORS.surface]);
  assert.equal(div.colorscale.at(-1)[1], RAMPS.sage[4]);
});

test("the value gridlines are the pale gridline token, 1px, and bars end square", () => {
  const l = themedLayout(combo);
  assert.equal(l.yaxis.gridcolor, COLORS.gridline);
  assert.equal(l.yaxis.gridwidth, 1);
  assert.equal(l.yaxis.zerolinecolor, COLORS.rule);
  // Round 3 ("sharper"): square bar ends, whatever the backend asked for.
  assert.equal(themedLayout({ ...combo, layout: { ...combo.layout, barcornerradius: 6 } }).barcornerradius, 0);
  const rounded = { data: [{ type: "bar", x: ["A", "B"], y: [1, 2], marker: { cornerradius: 8 } }] };
  for (const t of themed(rounded.data).filter((t) => t.type === "bar")) assert.equal(t.marker.cornerradius, 0, "every bar trace is square");
});
