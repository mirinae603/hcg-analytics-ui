// Home as one screen of KPI cards (src/components/portfolio/home/cards.ts, figures.ts; DESIGN.md
// "Home"; the user's 15-12-2026 ask "unscrollable, more like KPI cards", "more colourful"):
//   - one card per top-level menu entry but Home, in menu order; Admin for admins only;
//   - each card its own family, coral only where the figure is money missed, every word legible
//     on its wash and neighbours told apart by every reader;
//   - the fit-mode grid: rows of at most four, spans filling the 12 columns, and a card row tall
//     enough at 1280×760, 1366×768 and 1440×900 for the page not to scroll;
//   - chips folding into "+N more";
//   - each card's figure, label and period from the answers, and "—" with its purpose without one.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildMenu } from "../../src/layout/sidebarNav.ts";
import {
  CORAL_HREFS, FIT_SHORT_H, FIT_TALL_H, GRID_COLS, HOME_FAMILY, HOME_PX, HOME_PX_SHORT, cardMinH, cardRowHeight, homePx, familiesFor, fitChips, homeGroups, homeLayout, linesIn, rowSizes,
} from "../../src/components/portfolio/home/cards.ts";
import { FIGURE_SOURCE, PROMPT_HREF, SOURCE_PATH, figureOf, sourcesFor } from "../../src/components/portfolio/home/figures.ts";
import { COLORS, FAMILY } from "../../src/styles/tokens.ts";
import { VISIONS, contrast, distance } from "./_color.mjs";

const menuFor = (isAdmin) => buildMenu({ isAdmin, revenueHistoryName: "Revenue history (Dec–May)" });
const cardsOf = (isAdmin) => homeGroups(menuFor(isAdmin)).flatMap((g) => g.cards);
const src = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");

// ── Cards ──────────────────────────────────────────────────────────────────────
for (const isAdmin of [true, false]) {
  test(`one card per top-level menu entry but Home, in menu order, under the menu's groups (${isAdmin ? "admin" : "member"})`, () => {
    const menu = menuFor(isAdmin);
    const groups = homeGroups(menu);
    assert.deepEqual(groups.map((g) => g.label), menu.map((g) => g.label));
    assert.deepEqual(groups.flatMap((g) => g.cards.map((c) => c.item.href)), menu.flatMap((g) => g.items.map((i) => i.href)).filter((h) => h !== "/"));
    assert.equal(groups.flatMap((g) => g.cards).length, isAdmin ? 11 : 10);
  });
}

test("Admin's card is there for admins only", () => {
  assert.ok(cardsOf(true).some((c) => c.item.href === "/admin"));
  assert.ok(!cardsOf(false).some((c) => c.item.href === "/admin"));
});

test("a card links its views, not the one it opens itself, and not the simulated previews", () => {
  const by = Object.fromEntries(cardsOf(true).map((c) => [c.item.href, c.links.map((l) => l.name)]));
  assert.deepEqual(by["/formulary"], ["Consumption", "MNC products", "Doctors", "Items", "Scheme brands", "Brand rules"], "Overview is the card");
  assert.deepEqual(by["/spend"][0], "Scheme brands", "Summary is the card");
  assert.deepEqual(by["/revenue"], ["Items", "Molecule margin"]);
  assert.equal(by["/inventory"].length, 13, "its 13 KPI pages");
  assert.deepEqual(by["/executive"], []);
  for (const c of cardsOf(true)) assert.ok(c.links.every((l) => !l.simulated), `${c.item.name} lists no simulated preview`);
});

// ── Families ───────────────────────────────────────────────────────────────────
const wash = (hex) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.4 + 255 * 0.6).toString(16).padStart(2, "0")).join("")}`;

test("every card has a family of its own; coral only where the figure is money missed; Admin is neutral", () => {
  for (const isAdmin of [true, false]) {
    const fams = cardsOf(isAdmin).map((c) => c.tone.family).filter(Boolean);
    assert.equal(new Set(fams).size, fams.length, "no two cards share a family");
  }
  for (const c of cardsOf(true)) {
    if (c.tone.family === "coral") assert.ok(CORAL_HREFS.includes(c.item.href), `${c.item.name} is coral without meaning money missed`);
  }
  assert.equal(HOME_FAMILY["/formulary"], "sage", "formulary = sage, as on the charts");
  assert.equal(cardsOf(true).find((c) => c.item.href === "/admin").tone.family, null);
});

test("a screen added to the menu takes a spare family, never coral", () => {
  const listed = Object.keys(HOME_FAMILY);
  const fams = familiesFor([...listed, "/new-one", "/new-two"]);
  assert.deepEqual(fams.slice(0, listed.length), listed.map((h) => HOME_FAMILY[h]));
  const added = fams.slice(listed.length);
  assert.ok(added.every((f) => f && f !== "coral" && !Object.values(HOME_FAMILY).includes(f)) || added.every((f) => f === null), `spares: ${added}`);
});

test("the strip's wash is the fill 40% on white, in CSS from the tokens, and every word on it reads at AA", () => {
  for (const c of cardsOf(true)) {
    const t = c.tone;
    if (!t.family) continue;
    assert.equal(t.wash, `color-mix(in srgb, ${t.fill} 40%, ${COLORS.surface})`);
    const w = wash(t.fill);
    assert.ok(contrast(COLORS.ink, w) >= 4.5, `${c.item.name}: the name on its wash ${contrast(COLORS.ink, w).toFixed(2)}`);
    assert.ok(contrast(COLORS.ink, t.fill) >= 4.5, `${c.item.name}: the icon (ink) on its chip ${contrast(COLORS.ink, t.fill).toFixed(2)}`);
    assert.ok(contrast(t.ink, COLORS.surface) >= 4.5, `${c.item.name}: its ink as the search's head icon on white`);
    assert.ok(contrast(COLORS["ink-2"], w) >= 4.5, `${c.item.name}: ↗ and "Admins only" (ink-2) on its wash`);
  }
  // The ramps' second step is the same 40% mix, so the wash is a step the system already has.
  assert.equal(wash(FAMILY.sage.fill).toUpperCase(), COLORS["ramp-sage-2"]);
  assert.equal(wash(FAMILY.sky.fill).toUpperCase(), COLORS["ramp-sky-2"]);
});

test("cards side by side on the fit grid are told apart by every reader (ΔE00 ≥ 10 under every vision)", () => {
  for (const isAdmin of [true, false]) {
    const groups = homeGroups(menuFor(isAdmin));
    const layout = homeLayout(groups.map((g) => g.cards.length));
    groups.forEach((g, gi) => {
      let at = 0;
      for (const n of rowSizes(g.cards.length)) {
        const row = g.cards.slice(at, at + n).filter((c) => c.tone.family);
        at += n;
        for (let i = 1; i < row.length; i++) for (const v of VISIONS) {
          const d = distance(row[i - 1].tone.fill, row[i].tone.fill, v);
          assert.ok(d >= 10, `${row[i - 1].item.name} beside ${row[i].item.name} under ${v}: ΔE ${d.toFixed(1)}`);
        }
      }
      assert.equal(layout.spans[gi].length, g.cards.length);
    });
  }
});

test("cards above one another on the fit grid are told apart by every reader (ΔE00 ≥ 7.5)", () => {
  for (const isAdmin of [true, false]) {
    const groups = homeGroups(menuFor(isAdmin));
    const rows = [];
    for (const g of groups) {
      let at = 0;
      for (const n of rowSizes(g.cards.length)) {
        let col = 0;
        rows.push(g.cards.slice(at, at + n).map((c) => { const from = col; col += GRID_COLS / n; return { c, from, to: col }; }));
        at += n;
      }
    }
    for (let r = 1; r < rows.length; r++) for (const a of rows[r - 1]) for (const b of rows[r]) {
      if (b.from >= a.to || a.from >= b.to || !a.c.tone.family || !b.c.tone.family) continue;
      for (const v of VISIONS) {
        const d = distance(a.c.tone.fill, b.c.tone.fill, v);
        assert.ok(d >= 7.5, `${a.c.item.name} above ${b.c.item.name} under ${v}: ΔE ${d.toFixed(1)}`);
      }
    }
  }
});

// ── Layout ─────────────────────────────────────────────────────────────────────
test("a group's cards spread over the fewest rows of at most four, fuller rows first", () => {
  assert.deepEqual(rowSizes(3), [3]);
  assert.deepEqual(rowSizes(7), [4, 3]);
  assert.deepEqual(rowSizes(8), [4, 4]);
  assert.deepEqual(rowSizes(9), [3, 3, 3]);
  assert.deepEqual(rowSizes(10), [4, 3, 3]);
  assert.deepEqual(rowSizes(0), []);
});

test("every row's spans fill the 12 columns; a label row before each group's card rows", () => {
  const l = homeLayout([3, 7]);
  assert.deepEqual(l.spans, [[4, 4, 4], [3, 3, 3, 3, 4, 4, 4]]);
  assert.equal(l.rows, "auto minmax(0,1fr) auto minmax(0,1fr) minmax(0,1fr)");
  assert.deepEqual([l.cardRows, l.labels], [3, 2]);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    let at = 0;
    const spans = homeLayout([n]).spans[0];
    for (const k of rowSizes(n)) {
      assert.equal(spans.slice(at, at + k).reduce((s, x) => s + x, 0), GRID_COLS, `${n} cards, a row of ${k}`);
      at += k;
    }
  }
});

test("no page scroll: from 600px tall (a 1366×768 laptop's ~657px viewport, 1920×1080 at 125%'s ~730px) to 900px a card row holds a whole card", () => {
  for (const isAdmin of [true, false]) {
    const layout = homeLayout(homeGroups(menuFor(isAdmin)).map((g) => g.cards.length));
    for (const [h, lines] of [[600, 1], [657, 1], [730, 2], [760, 2], [768, 2], [900, 3]]) {
      const px = homePx(h), min = cardMinH(px);
      const row = cardRowHeight(h, layout);
      assert.ok(row >= min, `${h}px tall: a card row of ${row.toFixed(0)}px < ${min}px`);
      const chipsH = row - (min - px.chip);
      assert.ok(linesIn(chipsH) >= lines, `${h}px tall: ${linesIn(chipsH)} chip lines, wanted ${lines}`);
    }
  }
  assert.equal(homePx(FIT_SHORT_H), HOME_PX_SHORT, "600–759px: the compact card");
  assert.equal(homePx(FIT_TALL_H), HOME_PX);
});

test("the one-screen band matches the CSS: `fit:` from 600px tall under <html data-fit-short>, `fitshort:` below 760px", () => {
  const css = src("app/globals.css");
  assert.match(css, new RegExp(`min-width: 1280px\\) and \\(min-height: ${FIT_TALL_H}px\\)`));
  assert.match(css, new RegExp(`min-width: 1280px\\) and \\(min-height: ${FIT_SHORT_H}px\\) \\{\\s*&:where\\(html\\[data-fit-short\\] \\*\\)`));
  assert.match(css, new RegExp(`@custom-variant fitshort \\(@media \\(min-width: 1280px\\) and \\(min-height: ${FIT_SHORT_H}px\\) and \\(max-height: ${FIT_TALL_H - 0.02}px\\)\\)`));
  assert.match(src("hooks/useMinWidth.ts"), new RegExp(`FIT_SHORT_MEDIA = "\\(min-width: 1280px\\) and \\(min-height: ${FIT_SHORT_H}px\\)"`));
  assert.match(src("components/hcg/PageFrame.tsx"), /dataset\.fitShort = ""/);
  // The compact measures are the classes the card draws under `fitshort:`.
  const card = src("components/portfolio/home/HomeCard.tsx");
  assert.equal(HOME_PX_SHORT.strip, 32); assert.match(card, /px-3 fitshort:h-8/);
  assert.equal(HOME_PX_SHORT.chipsBottom, 8); assert.match(card, /fitshort:gap-1 fitshort:py-2/);
  assert.equal(HOME_PX_SHORT.gap, 8); assert.match(src("components/portfolio/home/HomeGrid.tsx"), /fit:gap-3 fitshort:gap-2/);
});

test("Home is a fit page: PageFrame `fit`, the grid's rows from homeLayout, the groups display:contents there", () => {
  const screen = src("components/portfolio/HomeScreen.tsx");
  assert.match(screen, /<PageFrame fit fitShort\b/);
  const grid = src("components/portfolio/home/HomeGrid.tsx");
  assert.match(grid, /fit:\[grid-template-rows:var\(--home-rows\)\]/);
  assert.match(grid, /"--home-rows": layout\.rows/);
  assert.match(grid, /className="fit:contents"/);
  assert.match(grid, /fit:\[grid-column:span_var\(--span\)\]/);
});

// ── Chips ──────────────────────────────────────────────────────────────────────
test("chips fill their lines; the rest fold into +N more, with room kept for it", () => {
  const w = [60, 60, 60, 60, 60];
  assert.equal(fitChips(w, 200, 3, 6, 50), 5, "all fit: no +N");
  assert.equal(fitChips(w, 200, 1, 6, 50), 2, "three on a line would fit, but +N needs room");
  assert.equal(fitChips(w, 200, 2, 6, 50), 5, "two lines of three hold all five");
  assert.equal(fitChips([60, 60, 60, 60, 60, 60, 60], 200, 2, 6, 50), 5);
  assert.equal(fitChips(w, 200, 0, 6, 50), 0, "no room, no chips");
  assert.equal(fitChips([400], 200, 1, 6, 50), 1, "a chip wider than the card is cut to it, not dropped");
  assert.equal(linesIn(52), 2);
  assert.equal(linesIn(51), 1);
  assert.equal(linesIn(23), 0);
});

// ── Figures ────────────────────────────────────────────────────────────────────
const ready = (data) => ({ status: "ready", data });
const loading = { status: "loading", data: null };
const failed = { status: "error", data: null };
const kpi = (key, label, value, unit) => ({ key, label, value, unit });
const W = {
  inventory_snapshot: "2026-09-30", skus_total: 4210, skus_in_stock: 3180, stock_value: 184_500_000, hospitals: 6, about: {}, data_as_of: null,
  windows: { sales: { from: "2026-04", to: "2026-09", months: 6, gaps: [] }, po: { from: "2026-04", to: "2026-09", months: 6, gaps: [] },
             consumption: { from: "2025-12", to: "2026-07", months: 8, gaps: [] }, grn: null, purchases: null, legacy_sales: null, consumption_to_snapshot: null },
};
const ANSWERS = {
  executive: ready({ scope: { month_label: "Sep-26" }, kpis: [
    kpi("sales", "Revenue (MRP)", 61_200_000, "inr"), kpi("margin_pct", "Margin %", 26.1, "pct"),
    kpi("compliance", "Formulary compliance", 84.2, "pct"), kpi("losses", "Margin & saving missed", 2_840_000, "inr")] }),
  windows: ready(W),
  procurement: ready({ totals: { spend: 182_000_000 } }),
  consumption: ready({ totals: { cost: 41_300_000 } }),
  forecasting: ready({ reorder: { reorder_lines: 1342 } }),
  admin: ready({ users: [{}, {}] }),
};
const fig = (href, a = ANSWERS, purpose = "What the screen is for") => figureOf(href, purpose, a);

test("each card's figure, label and period, printed as its page prints it", () => {
  assert.deepEqual(fig("/formulary"), { kind: "figure", status: "ready", value: "84.20%", label: "Formulary compliance", period: "Sep-26" });
  assert.deepEqual(fig("/spend"), { kind: "figure", status: "ready", value: "₹28.40 L", label: "Margin & saving missed", period: "Sep-26" });
  assert.deepEqual(fig("/revenue"), { kind: "figure", status: "ready", value: "₹6.12 Cr", label: "Revenue (MRP)", period: "Sep-26" });
  assert.deepEqual(fig("/executive"), { kind: "figure", status: "ready", value: "26.10%", label: "Margin %", period: "Sep-26" });
  assert.deepEqual(fig("/inventory"), { kind: "figure", status: "ready", value: "₹18.45 Cr", label: "Stock value at cost", period: "30 Sep 2026" });
  assert.deepEqual(fig("/procurement"), { kind: "figure", status: "ready", value: "₹18.20 Cr", label: "Purchase-order spend", period: "Apr–Sep 2026" });
  assert.deepEqual(fig("/consumption"), { kind: "figure", status: "ready", value: "₹4.13 Cr", label: "Internal consumption cost", period: "Dec 2025 – Jul 2026" });
  assert.deepEqual(fig("/forecasting"), { kind: "figure", status: "ready", value: "1,342", label: "Lines to order", period: "the full requisition" });
  assert.deepEqual(fig("/exports"), { kind: "figure", status: "ready", value: "6", label: "months of sales to download", period: "Apr–Sep 2026" });
  assert.deepEqual(fig("/admin"), { kind: "figure", status: "ready", value: "2", label: "accounts waiting for approval", period: null });
  // Every money figure in one style (crore or lakh, no space after ₹), so the cards compare at a glance.
  for (const h of ["/spend", "/revenue", "/inventory", "/procurement", "/consumption"]) assert.match(fig(h).value, /^₹\d[\d,]*(\.\d+)? (Cr|L|K)$/, h);
});

test("the AI Analyst asks a question instead; a page with no figure shows its purpose", () => {
  assert.deepEqual(fig(PROMPT_HREF, ANSWERS, "Ask about the figures in plain words"), { kind: "prompt", label: "Ask about the figures in plain words" });
  assert.deepEqual(fig("/somewhere-new"), { kind: "purpose" });
});

test("loading draws a skeleton; a failure or a missing field prints — with the screen's purpose", () => {
  assert.deepEqual(fig("/formulary", { ...ANSWERS, executive: loading }), { kind: "figure", status: "loading" });
  const none = { kind: "figure", status: "none", value: "—", label: "What the screen is for", period: null };
  assert.deepEqual(fig("/formulary", { ...ANSWERS, executive: failed }), none);
  assert.deepEqual(fig("/spend", { ...ANSWERS, executive: ready({ scope: {}, kpis: [kpi("losses", "Margin & saving missed", null, "inr")] }) }), none);
  assert.deepEqual(fig("/revenue", { ...ANSWERS, executive: ready({ scope: {}, kpis: [] }) }), none);
  assert.deepEqual(fig("/inventory", { ...ANSWERS, windows: ready({ ...W, stock_value: null }) }), none);
  assert.deepEqual(fig("/procurement", { ...ANSWERS, procurement: failed }), none);
  assert.deepEqual(fig("/forecasting", { ...ANSWERS, forecasting: ready({}) }), none);
  assert.equal(fig("/procurement", { ...ANSWERS, windows: loading }).period, null, "no period until the windows say it");
});

test("every top-level screen has a figure or the prompt; each source is asked for only when a card needs it", () => {
  for (const c of cardsOf(true)) assert.ok(c.item.href === PROMPT_HREF || FIGURE_SOURCE[c.item.href], `${c.item.name} has a figure`);
  const member = sourcesFor(cardsOf(false).map((c) => c.item.href));
  assert.ok(!member.includes("admin"), "a member never asks for the accounts");
  assert.ok(sourcesFor(cardsOf(true).map((c) => c.item.href)).includes("admin"));
  assert.deepEqual(sourcesFor(["/formulary", "/spend", "/revenue", "/executive"]), ["executive"], "four cards, one request");
  assert.deepEqual(sourcesFor([PROMPT_HREF]), []);
  for (const p of Object.values(SOURCE_PATH)) assert.match(p, /^\/(portfolio|kpi|admin)\//, "existing endpoints only");
  // Home is every session's first page: never the Procurement landing, which reads every GRN and
  // PO line (+240 MB at the server's peak, measured 15-12); the Purchase Value answer's KPI tables
  // give the same PO spend.
  assert.match(SOURCE_PATH.procurement, /^\/kpi\/purchase-value\/insights\?/);
  assert.ok(!Object.values(SOURCE_PATH).some((p) => p.startsWith("/portfolio/procurement/")));
});
