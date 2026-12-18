// What a failed request says (components/hcg/notice), the fetch hook's reading of a failed answer
// (hooks/useFetchState) and the header's initials (components/header/initials).
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { statusNotice, unpublishedLine } from "../../src/components/hcg/notice.ts";
import { failureOf } from "../../src/hooks/useFetchState.ts";
import { initialsOf } from "../../src/components/header/initials.ts";

test("each status says what happened in plain words", () => {
  assert.deepEqual(statusNotice(400, "revenue and margin"), { kind: "error", title: "That selection can't be shown" });
  assert.deepEqual(statusNotice(404, "stock movements"), { kind: "empty", title: "No stock movements for this selection" });
  assert.deepEqual(statusNotice(404, "the headline figures"), { kind: "empty", title: "No headline figures for this selection" }, "the caller's article is dropped");
  assert.equal(statusNotice(404, "these figures").title, "No figures for this selection");
  assert.equal(statusNotice(500, "the headline figures").title, "Couldn't load the headline figures", "other titles keep it");
  assert.deepEqual(statusNotice(503, "revenue by item"), { kind: "unpublished", title: "Revenue by item hasn't been published yet" });
  assert.deepEqual(statusNotice(500, "this table"), { kind: "error", title: "Couldn't load this table" });
  assert.deepEqual(statusNotice(null, "this table"), { kind: "error", title: "Couldn't load this table" }, "a network failure");
  assert.equal(statusNotice(401, "x").kind, "error");
});

test("not published yet names when the data comes, never a command", () => {
  assert.equal(unpublishedLine("30-Nov-26"), "The data team publishes this after the monthly upload. Last published: 30-Nov-26.");
  assert.doesNotMatch(unpublishedLine(), /python|etl|run /i);
});

test("a failed answer carries its status and the server's detail", async () => {
  const json = new Response(JSON.stringify({ detail: "Unknown filter: Plant" }), { status: 400 });
  assert.deepEqual(await failureOf(json), { status: 400, message: "Unknown filter: Plant" });
  assert.deepEqual(await failureOf(new Response("<html>", { status: 502 })), { status: 502, message: "HTTP 502" });
});

test("the header's disc shows the user's initials, never a photo", () => {
  assert.equal(initialsOf({ firstName: "Asha", lastName: "Rao", email: "a@x.in" }), "AR");
  assert.equal(initialsOf({ firstName: " ", lastName: "", email: "dev@x.in" }), "D");
  assert.equal(initialsOf(null), "");
});
