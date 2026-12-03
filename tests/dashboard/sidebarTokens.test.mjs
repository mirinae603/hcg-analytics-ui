// The main menu's navy theme (src/app/globals.css --sidebar-*): every text colour it puts on the
// menu's backgrounds reads at WCAG AA (4.5:1), and every icon colour at 3:1, in the light set and
// the dark one.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");

/** The --sidebar-* tokens of the first block whose selector is `selector` and that defines them. */
function tokens(selector) {
  const re = new RegExp(`(^|\\n)\\s*${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`, "g");
  for (const m of css.matchAll(re)) {
    const out = Object.fromEntries([...m[2].matchAll(/--(sidebar-[a-z-]+)\s*:\s*([^;]+);/g)].map((t) => [t[1], t[2].trim()]));
    if (Object.keys(out).length) return out;
  }
  throw new Error(`no sidebar tokens under ${selector}`);
}

function luminance(hex) {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const PAIRS = [
  ["sidebar-ink", "sidebar-bg"],
  ["sidebar-muted", "sidebar-bg"],
  ["sidebar-ink", "sidebar-raised"],
  ["sidebar-muted", "sidebar-raised"],
  ["sidebar-active-ink", "sidebar-active"],
];

// Icons and marks (WCAG's 3:1 for graphics): the active entry's coral marker, the AI Analyst's blue.
const ICON_PAIRS = [
  ["sidebar-marker", "sidebar-bg"],
  ["sidebar-marker", "sidebar-active"],
  ["sidebar-ai", "sidebar-bg"],
];

for (const selector of [":root", ".dark"]) {
  test(`${selector}: every menu text colour reads at 4.5:1 or better, every icon colour at 3:1`, () => {
    const t = tokens(selector);
    for (const [pairs, min] of [[PAIRS, 4.5], [ICON_PAIRS, 3]]) {
      for (const [fg, bg] of pairs) {
        assert.match(t[fg], /^#[0-9A-Fa-f]{6}$/, `${fg} is a solid colour`);
        const c = contrast(t[fg], t[bg]);
        assert.ok(c >= min, `${fg} on ${bg}: ${c.toFixed(2)}:1`);
      }
    }
  });
}

test("the light set also names the two widths the layout reads", () => {
  const t = tokens(":root");
  assert.equal(t["sidebar-w-open"], "272px");
  assert.equal(t["sidebar-w-collapsed"], "72px");
});
