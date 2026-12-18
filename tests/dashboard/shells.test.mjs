// The two shells of the Other analytics pages (hcg/LandingShell, hcg/KpiShell) and the hospital
// chip they lead their strip with (hcg/ScopeStrip, hcg/HospitalChip). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourcesLine } from "../../src/components/hcg/sourcesLine.ts";

const read = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");

test("the bar's right end: the sources, then the data's date; what is unknown is left out", () => {
  assert.equal(sourcesLine(["6 hospitals", "live data Dec 2025 – Aug 2026"], "04-Sep-26"), "6 hospitals · live data Dec 2025 – Aug 2026 · data as of 04-Sep-26");
  assert.equal(sourcesLine([null, "HCG MIS"], null), "HCG MIS");
  assert.equal(sourcesLine([], undefined), "");
});

test("LandingShell: one screen of panels in PageFrame, the strip led by the hospital, a failure scrolls", () => {
  const s = read("components/hcg/LandingShell.tsx");
  assert.match(s, /<PageFrame fit=\{!failure\}/);
  assert.match(s, /<ScopeStrip hospital=\{hospital\}/);
  assert.match(s, /<OneScreenGrid /);
  assert.match(s, /useWindows\(\)/, "data as of comes from GET /meta/windows");
  assert.match(s, /export function OpenPageLink/);
});

test("KpiShell: a scrolling PageFrame, the simulated notice first, no picker where no figure moves with one", () => {
  const s = read("components/hcg/KpiShell.tsx");
  assert.match(s, /<PageFrame bar=/);
  assert.doesNotMatch(s, /fit[=:]/);
  assert.match(s, /useHospitalPickerClaim\(!hospital\)/);
  assert.match(s, /\{simulated && <SimulatedNotice>\{simulated\}<\/SimulatedNotice>\}\s*\{children\}/);
});

test("the strip's hospital chip claims the picker for the strip, so the header leaves its copy out", () => {
  assert.match(read("components/hcg/ScopeStrip.tsx"), /useStripHospital\(hospital\)/);
  assert.match(read("components/hcg/HospitalChip.tsx"), /useHospitalPickerClaim\(on\);\s*return on \? <RegionFilter \/> : undefined;/);
  assert.match(read("layout/AppHeader.tsx"), /!isDashboardRoute\(pathname\) && !pickerInPage && <RegionFilter \/>/);
  for (const p of ["components/portfolio/executive/FilterBar.tsx", "components/portfolio/exports/FilterBar.tsx"]) {
    assert.match(read(p), /<FilterStrip lead=\{hospital\}/, `${p} leads with the hospital chip`);
  }
});

test("a PageBar without tabs draws none (Home, Admin)", () => {
  const s = read("components/portfolio/ledger/pagebar.tsx");
  assert.match(s, /const hasTabs = tabs != null && tabs\.length > 0/);
  assert.match(s, /\{hasTabs && \(/);
});
