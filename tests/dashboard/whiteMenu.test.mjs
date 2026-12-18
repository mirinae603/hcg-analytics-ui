// The main menu is white (round 3, 15-12-2026: "pure white and one other colour"; it was HCG's SCM
// navy from 01-12-2026): white with a 1px rule on its right edge, charcoal words, and the page on
// screen marked by the accent tint with accent-deep words and icon, never a bar down one side
// (craft floor). The navy --sidebar-* colours and their Tailwind classes are gone; the two widths
// the layout reads stay. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLORS } from "../../src/styles/tokens.ts";
import { contrast } from "./_color.mjs";
import { sources } from "./_sources.mjs";

const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
const sidebar = readFileSync(new URL("../../src/layout/AppSidebar.tsx", import.meta.url), "utf8");

test("no --sidebar-* colour is left, only the two widths the layout reads", () => {
  const declared = [...css.matchAll(/(--sidebar-[a-z-]+)\s*:\s*([^;]+);/g)].map((m) => m[1]);
  assert.deepEqual(declared.sort(), ["--sidebar-w-collapsed", "--sidebar-w-open"]);
  assert.match(css, /--sidebar-w-open:\s*272px;/);
  assert.match(css, /--sidebar-w-collapsed:\s*72px;/);
  assert.doesNotMatch(css, /--color-sidebar/, "no sidebar colour in @theme");
});

test("no sidebar colour class anywhere in src/", () => {
  const CLASS = /\b(?:bg|text|border|ring|outline|fill|stroke|divide)-sidebar\b(?:-[a-z]+)?/g;
  const hits = sources().flatMap(([p, t]) => (t.match(CLASS) ?? []).map((m) => `${p}: ${m}`));
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("the menu is white, framed by the rule on its right edge", () => {
  assert.match(sidebar, /<aside[^>]*border-r border-rule bg-surface/);
});

test("the page on screen: the accent tint, accent-deep words and icon, no one-sided bar", () => {
  assert.match(sidebar, /bg-accent-tint text-accent-deep/);
  assert.match(sidebar, /text-accent-deep"/, "the active icon is accent-deep");
  assert.doesNotMatch(sidebar, /border-l-|border-r-\[?[0-9]|before:w-|after:w-/, "no bar down a row's side");
});

test("a page with children on screen tints its whole row, the expand button included", () => {
  assert.match(sidebar, /rounded-control \$\{self \? "bg-accent-tint" : ""\}/, "the row wrapper carries the tint");
  assert.match(sidebar, /\$\{self \? "text-accent-deep hover:text-accent-hover"/, "the chevron is accent-deep on the tint");
});

test("the menu's words and marks read on white and on the tints", () => {
  for (const [fg, bg, min] of [["accent-deep", "accent-tint", 4.5], ["ink", "surface-tint", 4.5], ["ink", "surface", 4.5], ["sub", "surface", 4.5],
    ["sub", "surface-tint", 4.5], ["accent", "surface", 3], ["accent", "accent-tint", 3]]) {
    const c = contrast(COLORS[fg], COLORS[bg]);
    assert.ok(c >= min, `${fg} on ${bg}: ${c.toFixed(2)}:1`);
  }
});

test("there is no dark menu set: the app is light only", () => {
  assert.doesNotMatch(css, /(^|\n)\s*\.dark\s*\{/);
});
