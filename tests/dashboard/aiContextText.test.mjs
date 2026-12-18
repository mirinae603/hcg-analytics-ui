// How the AI chat's page context cleans its strings and lists (src/lib/aiContextText.ts): a list
// is sent as whole parts with "+N" for the ones left out, never cut mid-code or mid-name, so the
// backend (app/ai/page_context.py) never drops it or reads a name the data does not hold.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { CTX_BAD_NAMES, CTX_LIST_MAX, CTX_LIST_PARTS, CTX_NAME_MAX, ctxList, ctxText } from "../../src/lib/aiContextText.ts";
import { LIST_SEP, NAME_SEP, SEARCH_MAX_PICKS } from "../../src/lib/dashboardFilters.ts";

const codes = (n) => Array.from({ length: n }, (_, i) => String(101000 + i));

test("every search pick fits: 50 item codes are sent whole", () => {
  assert.equal(CTX_LIST_PARTS, SEARCH_MAX_PICKS);
  for (const n of [1, 34, 35, 40, SEARCH_MAX_PICKS]) {
    assert.equal(ctxList(codes(n).join(LIST_SEP), LIST_SEP), codes(n).join(LIST_SEP), `${n} codes`);
  }
});

test("a list over the budget keeps whole parts and says how many are left out", () => {
  const makers = Array.from({ length: 40 }, (_, i) => `MANUFACTURER NUMBER ${i} PHARMA LTD`);
  const out = ctxList(makers.join(NAME_SEP), NAME_SEP, CTX_BAD_NAMES);
  const parts = out.split(NAME_SEP);
  const more = Number(parts.pop().slice(1));
  assert.ok(parts.every((p) => makers.includes(p)), "no part is cut");
  assert.equal(parts.length + more, makers.length);
  assert.ok(parts.join(NAME_SEP).length <= CTX_LIST_MAX);
  // a name longer than the backend takes is left out and counted, never cut
  const long = "X".repeat(CTX_NAME_MAX + 1);
  assert.equal(ctxList(`PFIZER|${long}|ZYDUS`, NAME_SEP, CTX_BAD_NAMES), "PFIZER|ZYDUS|+1");
  assert.equal(ctxList(long, NAME_SEP, CTX_BAD_NAMES), undefined);
});

test("names keep their apostrophe; a non-breaking space is a space; repeats go", () => {
  assert.equal(ctxList("DR.REDDY’S|CIPLA|VENKY'S|CIPLA", NAME_SEP, CTX_BAD_NAMES), "DR.REDDY'S|CIPLA|VENKY'S");
  assert.equal(ctxList("FOLEY'S CATHETERS", NAME_SEP, CTX_BAD_NAMES), "FOLEY'S CATHETERS");
  assert.equal(ctxText("HCG's KR – Bangalore", 80), "HCGs KR - Bangalore", "elsewhere an apostrophe goes");
  assert.equal(ctxList("GOV:cghs,,GOV:echs", LIST_SEP), "GOV:cghs,GOV:echs");
  assert.equal(ctxList(["GOV"], LIST_SEP), undefined);
});
