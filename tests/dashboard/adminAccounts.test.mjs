// Admin's accounts (src/components/admin/accounts) and the badge they wear (hcg/Badge): a status
// is a word in its tone (approved good, pending watch, rejected bad), every tone reads at 4.5:1,
// and the page is on the app's frame with no colour of its own. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLORS } from "../../src/styles/tokens.ts";
import { STATUS_BADGE, actionDone, fullName, roleWord } from "../../src/components/admin/accounts.ts";
import { contrast } from "./_color.mjs";

const read = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");
const u = { id: 1, firstName: "User", lastName: "A", email: "user.a@example.test", role: "member", status: "pending" };

test("an account is its name, or its email when it has none; its role in words", () => {
  assert.equal(fullName(u), "User A");
  assert.equal(fullName({ ...u, firstName: "", lastName: " " }), "user.a@example.test");
  assert.equal(roleWord(u), "Member");
  assert.equal(roleWord({ ...u, role: "admin" }), "Admin");
});

test("each status is a word in its tone: approved good, pending watch, rejected bad", () => {
  assert.deepEqual(STATUS_BADGE, {
    approved: { tone: "good", word: "Approved" },
    pending: { tone: "watch", word: "Pending" },
    rejected: { tone: "bad", word: "Rejected" },
  });
});

test("what the page says after an action names the account", () => {
  assert.equal(actionDone(u, "approve"), "User A has been approved and can now sign in.");
  assert.equal(actionDone(u, "reject"), "User A's request has been rejected.");
});

test("every badge tone's words read at 4.5:1 on its wash", () => {
  const badge = read("components/hcg/Badge.tsx");
  const tones = [...badge.matchAll(/^\s*(good|watch|bad|neutral): "bg-([a-z-]+) text-([a-z-]+)"/gm)];
  assert.equal(tones.length, 4);
  for (const [, tone, bg, fg] of tones) {
    const r = contrast(COLORS[fg], COLORS[bg]);
    assert.ok(r >= 4.5, `${tone}: ${fg} on ${bg} is ${r.toFixed(2)}:1`);
  }
});

test("Admin is on KpiShell under the menu's name, with no hex, no template badge and a named refresh", () => {
  const page = read("components/admin/AdminPage.tsx");
  assert.match(page, /<KpiShell title=\{TITLE\}/);
  assert.match(page, /const TITLE = PAGE_NAMES\.admin;/);
  assert.match(page, /hospital=\{false\}/, "no hospital picker: no figure here moves with one");
  assert.doesNotMatch(page, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(page, /ui\/badge\/Badge|animate-spin|<table/);
  assert.match(page, /aria-label="Refresh the accounts"/);
  assert.match(page, /<DataTable rows=\{allUsers\}[\s\S]{0,200}download=\{false\}/, "the account list is no CSV");
});
