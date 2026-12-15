// How an answer reads (DESIGN.md "AI chat"): the chat's stylesheet (chatStyles.ts) draws real
// bullets and numbers, sets the prose at 16px within an ~80-character measure, and keeps labels
// in sentence case; a markdown table's figure columns align right and inline code reads as
// words unless it is an identifier (answerMarkdown.ts). Run: npm run test:chat
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHAT_CSS } from "../../src/components/ai/chatStyles.ts";
import { inlineCode, isNumericCell, rehypeNumericCells } from "../../src/components/ai/answerMarkdown.ts";

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector) {
  for (const m of CHAT_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (sel === selector) return m[2];
  }
  return assert.fail(`no rule for ${selector}`);
}

test("answer lists show their bullets and numbers", () => {
  assert.match(rule(".ai-prose ul"), /list-style:\s*disc/);
  assert.match(rule(".ai-prose ul ul"), /list-style:\s*circle/);
  assert.match(rule(".ai-prose ol"), /list-style:\s*decimal/);
  assert.match(rule(".ai-prose li::marker"), /tabular-nums/);
});

test("the prose is 16/26 within a ~78-character measure on the page, a step smaller in the pop-up and on a phone", () => {
  const prose = rule(".ai-prose");
  assert.match(prose, /max-width:\s*35rem/);
  assert.match(prose, /font-size:\s*16px/);
  assert.match(prose, /line-height:\s*26px/);
  assert.match(rule('[data-ai-variant="floater"] .ai-prose'), /font-size:\s*15px/);
  assert.match(CHAT_CSS, /@media \(max-width: 639\.98px\) \{\s*\.ai-prose \{ font-size: 15px;/);
});

test("the lead is darker and bolder, headings step up with more room above than below", () => {
  assert.match(rule(".ai-lead > p:first-child"), /font-weight:\s*500/);
  const h2 = rule(".ai-prose h1, .ai-prose h2");
  assert.match(h2, /font-size:\s*18px/);
  const [, above, , below] = /margin:\s*(\d+)px\s+(\d+)\s+(\d+)px/.exec(h2) ?? [];
  assert.ok(Number(above) > Number(below), "more space above a heading than below it");
  assert.match(rule(".ai-prose h3, .ai-prose h4"), /font-size:\s*16px/);
});

test("labels are never title-cased by CSS, and nothing readable is under 12px", () => {
  assert.doesNotMatch(CHAT_CSS, /text-transform:\s*capitalize/);
  for (const [, px] of CHAT_CSS.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(Number(px) >= 12, `${px}px`);
});

test("the composer's @-mention popover keeps the same floor: 12px, sentence case, no tracking", () => {
  const src = readFileSync(new URL("../../src/components/ai/MentionTextarea.tsx", import.meta.url), "utf8");
  for (const [, px] of src.matchAll(/text-\[([\d.]+)px\]/g)) assert.ok(Number(px) >= 12, `${px}px`);
  assert.doesNotMatch(src, /\buppercase\b|\btracking-/, "no uppercase or letter-spaced kicker");
  assert.doesNotMatch(src, /replace\(\/s\$\//, "a match's tag is its type's own singular, not a trimmed plural (\"Categorie\")");
});

test("a figure cell is told from a label", () => {
  for (const s of ["₹3.98 Cr", "80.90%", "-2.5", "−1.2 L", "18,420", "2026"]) assert.ok(isNumericCell(s), s);
  for (const s of ["Mar-26", "Unit A", "", "—", "Oncology drugs"]) assert.ok(!isNumericCell(s), s);
});

test("a markdown table's figure columns, and only those, are marked to align right", () => {
  const cell = (tag, text) => ({ type: "element", tagName: tag, properties: {}, children: [{ type: "text", value: text }] });
  const row = (tag, ...cells) => ({ type: "element", tagName: "tr", children: cells.map((c) => cell(tag, c)) });
  const table = {
    type: "element", tagName: "table", children: [
      { type: "element", tagName: "thead", children: [row("th", "Month", "Net sales")] },
      { type: "element", tagName: "tbody", children: [row("td", "Mar-26", "₹3.98 Cr"), row("td", "Jun-26", "₹4.67 Cr")] },
    ],
  };
  rehypeNumericCells()({ type: "root", children: [table] });
  const classes = (tr) => tr.children.map((c) => (c.properties.className ?? []).join(" "));
  assert.deepEqual(classes(table.children[0].children[0]), ["", "num"]);
  assert.deepEqual(classes(table.children[1].children[1]), ["", "num"]);
});

test("inline code reads as words, unless it is an identifier", () => {
  assert.deepEqual(inlineCode("net_sales"), { id: false, text: "net sales" });
  assert.deepEqual(inlineCode("share_pct"), { id: false, text: "share %" });
  assert.deepEqual(inlineCode("ip_revenue"), { id: false, text: "IP revenue" });
  assert.deepEqual(inlineCode("100234"), { id: true, text: "100234" });
  assert.deepEqual(inlineCode("M065-INJECTIONS"), { id: true, text: "M065-INJECTIONS" });
  assert.deepEqual(inlineCode("total"), { id: false, text: "total" });
});
