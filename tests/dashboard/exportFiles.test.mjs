// The export files: the CSV text rules (src/components/portfolio/table/csvText.ts) with the note
// line above the header, and the Data exports page's whole-month file
// (src/components/portfolio/exports/wholeMonth.ts). Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, csvHead, csvLines } from "../../src/components/portfolio/table/csvText.ts";
import { wholeMonth } from "../../src/components/portfolio/exports/wholeMonth.ts";
import { readFileSync } from "node:fs";

const BOM = "﻿";
const NOTE = "HCG IP & OP pharmacy sales by item: a monthly summary per item (one row per month, hospital, IP/OP, payer and item), not bill by bill. No patient, bill or doctor details.";
const COLUMNS = [
  { field: "material", label: "Material code", kind: "text" },
  { field: "region", label: "Region", kind: "text" },
  { field: "payer_group", label: "Payer group", kind: "text" },
  { field: "mrp", label: "Revenue (MRP)", kind: "inr" },
  { field: "margin", label: "Margin (MRP − cost)", kind: "inr" },
  { field: "margin_pct", label: "Margin %", kind: "pct" },
];

test("a file with a note starts with the BOM, the note on its own line, then the plain headers", () => {
  const head = csvHead(COLUMNS, NOTE);
  const [first, second, rest] = head.split("\r\n");
  assert.ok(head.startsWith(BOM));
  // the note holds commas, so it is one quoted cell: a spreadsheet shows it in A1
  assert.equal(first, `${BOM}"${NOTE}"`);
  assert.equal(second, "Material code,Region,Payer group,Revenue (MRP),Margin (MRP − cost),Margin %");
  assert.equal(rest, "");
});

test("a file without a note starts at the header, as every other table's export does", () => {
  assert.equal(csvHead(COLUMNS), `${BOM}Material code,Region,Payer group,Revenue (MRP),Margin (MRP − cost),Margin %\r\n`);
  assert.equal(csvHead(COLUMNS, null), csvHead(COLUMNS, ""));
});

test("rows: raw numbers, blank for a missing margin %, quoted text, formulas defused", () => {
  const rows = [
    { material: "101001", region: "Karnataka", payer_group: "Insurance(Tpa)", mrp: 10000, margin: 2000, margin_pct: 20 },
    { material: "301001", region: "Not assigned", payer_group: "Corporate PSU, Govt", mrp: 0, margin: 0, margin_pct: null },
    { material: "=1+1", region: "-x", payer_group: 'say "hi"', mrp: 1.5, margin: -0.5, margin_pct: -33.33 },
  ];
  assert.equal(csvLines(rows, COLUMNS), [
    "101001,Karnataka,Insurance(Tpa),10000,2000,20",
    '301001,Not assigned,"Corporate PSU, Govt",0,0,',
    `'=1+1,'-x,"say ""hi""",1.5,-0.5,-33.33`,
  ].join("\r\n") + "\r\n");
  assert.equal(csvCell(true), "Yes");
  assert.equal(csvCell("2026-08-03T00:00:00", "date"), "2026-08-03");
});

test("the whole-month file: the month alone (every hospital, no filter), meta's rows, a dated name", () => {
  const rows = { "2026-07": 52610, "2026-08": 71179 };
  assert.deepEqual(wholeMonth("sales", rows, "2026-08", "2026-12-09"), {
    month: "2026-08", rows: 71179, params: [["Month", "2026-08"]],
    fileName: "export-sales_2026-08_all-hospitals_whole-month_2026-12-09.csv",
  });
  assert.equal(wholeMonth("grn", rows, "2026-07", "2026-12-09").params.length, 1, "no Plant, no other filter");
});

test("no whole-month file for All months, a month not picked yet, or a month the table does not hold", () => {
  const rows = { "2026-08": 71179 };
  assert.equal(wholeMonth("sales", rows, "ALL", "2026-12-09"), null);
  assert.equal(wholeMonth("sales", rows, "", "2026-12-09"), null);
  assert.equal(wholeMonth("sales", rows, "2026-05", "2026-12-09"), null);
  assert.equal(wholeMonth("sales", undefined, "2026-08", "2026-12-09"), null);
});

// The drawers' exact tables: every file keeps what the v9 file had, codes first (the code-first
// rule), even where the screen shows fewer columns in words; one Download CSV control for all.
const src = (p) => readFileSync(new URL(`../../src/components/portfolio/${p}`, import.meta.url), "utf8");
const labelsIn = (block) => [...block.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);

test("the order list's file carries v9's fifteen fields, the material code and hospital among them", () => {
  const page = src("forecast/ReplenishmentRiskDetail.tsx");
  const block = page.slice(page.indexOf("const ORDER_CSV"), page.indexOf("];", page.indexOf("const ORDER_CSV")));
  assert.deepEqual(labelsIn(block), ["Rank", "Band", "Priority", "Material", "Description", "Group", "Category", "Hospital", "Status",
    "On hand", "Cover (months)", "Monthly use", "To order", "Unit cost", "Order value"]);
  assert.match(page, /csvColumns=\{ORDER_CSV\}/, "the order list's download uses them");
});

test("the near-expiry band list's file keeps the batch, the hospital and the band", () => {
  const page = src("inventory/NearExpiryDetail.tsx");
  const block = page.slice(page.indexOf("csvColumns={["), page.indexOf("]}", page.indexOf("csvColumns={[")));
  for (const label of ["Material", "Description", "Batch", "Hospital", "Band"]) assert.ok(labelsIn(block).includes(label), label);
});

test("every exact table downloads through the one CSV button: the 12px link pill, not an 11.5px link", () => {
  const button = src("table/DownloadCsv.tsx");
  assert.match(button, /className=\{buttonClass\("link-pill"\)\}/);
  assert.doesNotMatch(button, /text-\[11(?:\.5)?px\]/);
  assert.match(src("executive/shared.tsx"), /<CsvButton caption=\{caption\} onClick=\{download\} \/>/);
});
