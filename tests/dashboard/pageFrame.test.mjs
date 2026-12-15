// The One Frame Rule (DESIGN.md): every page under app/(admin) is drawn in PageFrame, directly or
// through a shell (OneScreenShell, LandingShell, KpiShell or the KPI pages' KpiPage), so it opens on the white page with
// one <h1> in a PageBar. A page not on a frame yet would be listed; the list may only shrink.
// The older page families' own canvas and ink constants may only become rarer.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { sources } from "./_sources.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SRC = join(ROOT, "src");
const FRAME = /\b(?:PageFrame|OneScreenShell|LandingShell|KpiShell|KpiPage)\b/;

/** Pages not on a frame yet, by route. Empty since v10 slice 4d moved the last of them
 *  (Consumption, Forecasting, the forecasts, Revenue history and every /kpi/[key] page); a page
 *  added here must be framed before it ships. */
const NOT_YET = new Set([]);

/** The page.tsx files under app/(admin), by route. */
function pages(dir = join(SRC, "app", "(admin)"), base = "") {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    const seg = name.startsWith("(") ? base : `${base}/${name}`;
    if (existsSync(join(p, "page.tsx"))) out.push([seg, join(p, "page.tsx")]);
    out.push(...pages(p, seg));
  }
  return out;
}

/** A module's source file from an import specifier ("@/…" or relative), or null. */
function resolve(spec, from) {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : spec.startsWith(".") ? join(dirname(from), spec) : null;
  if (!base) return null;
  return [base, `${base}.tsx`, `${base}.ts`, join(base, "index.tsx")].find((f) => existsSync(f) && statSync(f).isFile()) ?? null;
}

/** Whether a page draws a frame: itself, or a module it imports (statically or via dynamic()), or
 *  one that module imports (a route's client router, like /kpi/[key]'s KpiKeyClient). */
function framed(file, depth = 2) {
  const text = readFileSync(file, "utf8");
  if (FRAME.test(text)) return true;
  if (depth === 0) return false;
  const specs = [...text.matchAll(/(?:from\s+|import\()\s*["']([^"']+)["']/g)].map((m) => m[1]);
  return specs.map((s) => resolve(s, file)).some((f) => f && framed(f, depth - 1));
}

/** The AI Analyst is the chat's own full-height page (its rail, thread and composer; v10 slice 2),
 *  not a page of figures: no PageBar, but a full-bleed frame all the same (tested below). */
const OWN_LAYOUT = new Set(["/ai"]);

const root = existsSync(join(SRC, "app", "(admin)", "page.tsx")) ? [["/", join(SRC, "app", "(admin)", "page.tsx")]] : [];

test("every page is drawn in PageFrame, but the ones still to move", () => {
  for (const [route, file] of [...root, ...pages()]) {
    if (OWN_LAYOUT.has(route)) continue;
    if (NOT_YET.has(route)) assert.equal(framed(file), false, `${route} is framed now: take it off NOT_YET`);
    else assert.ok(framed(file), `${route} (${relative(ROOT, file)}) draws no PageFrame or shell`);
  }
});

test("the older page families' own canvas and ink constants only become rarer", () => {
  // 30 files when slice 4a ended, 8 after 4b–4c (all of them 4d's pages), none since 4d.
  const OWN = /^\s*(?:export\s+)?const\s+(?:PAGE|MIST|BG|INK|SUB|MUT)\s*=/m;
  const own = sources().filter(([p, t]) => /^src\/components\/portfolio\/(?:inventory|procurement|forecast|revenue)\//.test(p) && OWN.test(t));
  assert.deepEqual(own.map(([p]) => p), [], "no page family defines its own PAGE/MIST/BG/INK/SUB/MUT");
});

test("the AI Analyst fills the room beside the menu and below the header, sized from the shell, with no hospital picker", () => {
  const page = readFileSync(join(SRC, "app", "(admin)", "ai", "page.tsx"), "utf8");
  assert.match(page, /<div data-page-frame="" className="ai-page /, "a full-bleed frame: <main> drops its padding");
  assert.match(page, /height: calc\(100dvh - var\(--app-header-h\)\)/, "its height is below the measured header");
  assert.doesNotMatch(page, /HEADER_H|100vw|88px|77px|margin(?:-left)?:\s*calc\(-24px/, "no fixed header height, rail width or negative margins");
  assert.match(page, /^\s*useHospitalPickerClaim\(\);/m, "no hospital picker in the header: nothing here moves with it");
  const layout = readFileSync(join(SRC, "app", "(admin)", "layout.tsx"), "utf8");
  assert.match(layout, /has-\[>\[data-page-frame\]\]:p-0/, "the shell drops <main>'s padding around a frame");
});
