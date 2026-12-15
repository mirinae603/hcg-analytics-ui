// The TailAdmin template is gone (v10 slice 4e): its demo routes and unused folders, its colour
// ramps, shadows and type sizes in globals.css, its menu utilities and third-party calendar, slider
// and map styles, and every dark: class (the app is light only). Nothing in src/ may reach for
// them again, or for Tailwind's own palettes: colours come from the HCG tokens.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { sources } from "./_sources.mjs";

const SRC = new URL("../../src/", import.meta.url);
const css = readFileSync(new URL("app/globals.css", SRC), "utf8");

test("the template's demo routes and unused folders are deleted", () => {
  for (const dir of ["app/(admin)/(ui-elements)", "icons", "components/ecommerce", "components/example", "components/calendar",
    "components/user-profile", "components/videos", "components/tables", "components/charts", "components/form", "components/ui"]) {
    assert.ok(!existsSync(new URL(dir, SRC)), `src/${dir} is gone`);
  }
});

test("globals.css holds no TailAdmin token, utility or third-party style", () => {
  const gone = [
    /--color-(?:brand|blue-light|gray|orange|success|error|warning|theme-pink|theme-purple)-/,
    /--shadow-(?:theme|datepicker|focus-ring|slider-navigation|tooltip)/, /--drop-shadow-4xl/,
    /--text-(?:title-(?:2xl|xl|lg|md|sm)|theme-)/, /--z-index-/, /--breakpoint-(?:2xsm|xsm|3xl)/,
    /@utility (?:menu-|custom-scrollbar)/, /\.apexcharts|flatpickr|\.fc[ .-]|swiper|jvectormap|taskCheckbox/,
    /@custom-variant dark/, /\.dark\b/,
  ];
  for (const re of gone) assert.doesNotMatch(css, re);
});

test("no source reads a template class, a dark: variant or a Tailwind palette colour", () => {
  const palette = /\b(?:bg|text|border|ring|from|to|via|fill|stroke|outline|decoration|divide|shadow|accent|caret|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|brand|success|error|warning)-\d/;
  const template = /\b(?:shadow-theme-|text-theme-|text-title-(?:2xl|xl|lg|md|sm)\b|menu-item|menu-dropdown|custom-scrollbar)|(?:^|[\s"'`])dark:[a-z![]/m;
  for (const [p, t] of sources()) {
    if (p === "src/app/globals.css") continue;
    assert.doesNotMatch(t, palette, p);
    assert.doesNotMatch(t, template, p);
  }
});

// The template's images (brand, cards, carousel, country, product, user, video thumbnails, the
// old logos) went with the pages that showed them: every file left in public/images is one a page
// shows, so an export carries no dead weight.
test("every file in public/images is referenced from src", () => {
  const root = new URL("../../public/images/", import.meta.url);
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
    .map((d) => `${d.parentPath ?? d.path}/${d.name}`.slice(root.pathname.length).replace(/^\/+/, ""));
  assert.ok(files.length > 0, "the HCG logos are here");
  const all = sources().map(([, t]) => t).join("\n");
  for (const f of files) assert.ok(all.includes(`/images/${f}`), `public/images/${f} is unused`);
});
