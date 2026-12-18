// The live player's bookkeeping (src/utils/voice/playbackClock.ts): pieces play back to back,
// a fresh start leads a little, and a discard reports exactly how much of each reply was heard.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { createPlaybackClock } from "../../src/utils/voice/playbackClock.ts";

const LEAD = 0.06;
const close = (a, b) => Math.abs(a - b) < 1e-9;

test("the first piece starts a lead ahead; the next ones follow it back to back", () => {
  const c = createPlaybackClock(LEAD);
  const a = c.schedule(1, 10, 0.1);
  const b = c.schedule(1, 10.01, 0.1);
  const d = c.schedule(1, 10.02, 0.1);
  assert.ok(close(a.at, 10.06));
  assert.ok(close(b.at, 10.16));
  assert.ok(close(d.at, 10.26));
  assert.notEqual(a.id, b.id);
});

test("a piece that arrives after the queue ran dry starts a lead ahead of now, not in the past", () => {
  const c = createPlaybackClock(LEAD);
  c.schedule(1, 10, 0.1);
  const late = c.schedule(1, 12, 0.1);
  assert.ok(close(late.at, 12.06));
});

test("idle only once every piece has played and every reply was sent in full", () => {
  const c = createPlaybackClock(LEAD);
  assert.equal(c.idle(), true);
  const a = c.schedule(1, 0, 0.1);
  assert.equal(c.idle(), false);
  c.ended(a.id);
  assert.equal(c.idle(), false, "more of reply 1 may still come");
  c.complete(1);
  assert.equal(c.idle(), true);
  const b = c.schedule(2, 1, 0.1);
  c.complete(2);
  assert.equal(c.idle(), false, "sent in full, still playing");
  c.ended(b.id);
  assert.equal(c.idle(), true);
  assert.equal(c.lastReply(), 2);
});

test("a discard reports every unfinished reply with the ms heard, queued ones at 0, oldest first", () => {
  const c = createPlaybackClock(LEAD);
  const p1 = c.schedule(4, 0, 0.5);   // 0.06 .. 0.56
  c.schedule(4, 0, 0.5);              // 0.56 .. 1.06
  c.complete(4);
  c.schedule(5, 0, 0.5);              // 1.06 .. 1.56, queued
  c.ended(p1.id);                     // the first piece played in full
  const out = c.discard(0.81);        // 0.25 s into the second piece
  assert.deepEqual(out, [{ reply: 4, ms: 750 }, { reply: 5, ms: 0 }]);
  assert.equal(c.idle(), true, "everything is forgotten");
  assert.deepEqual(c.discard(2), []);
});

test("a reply heard in full and sent in full is not reported; one whose audio ran dry mid-reply is", () => {
  const c = createPlaybackClock(LEAD);
  const a = c.schedule(1, 0, 0.2);
  c.complete(1);
  c.ended(a.id);
  const b = c.schedule(2, 1, 0.2);
  c.ended(b.id);                      // played, but more of reply 2 is still to come
  assert.deepEqual(c.discard(5), [{ reply: 2, ms: 200 }]);
});

test("after a discard the next piece starts afresh, a lead ahead", () => {
  const c = createPlaybackClock(LEAD);
  c.schedule(1, 0, 5);
  c.discard(1);
  assert.ok(close(c.schedule(2, 1, 0.1).at, 1.06));
});

test("dropping a reply returns its pieces and leaves the others", () => {
  const c = createPlaybackClock(LEAD);
  const a = c.schedule(1, 0, 0.1);
  const b = c.schedule(1, 0, 0.1);
  const d = c.schedule(2, 0, 0.1);
  assert.deepEqual(c.drop(1), [a.id, b.id]);
  assert.equal(c.idle(), false);
  assert.deepEqual(c.discard(0), [{ reply: 2, ms: 0 }]);
  void d;
  const e = createPlaybackClock(LEAD);
  e.schedule(3, 0, 0.1);
  e.drop(3);
  assert.equal(e.idle(), true);
  assert.ok(close(e.schedule(4, 2, 0.1).at, 2.06), "nothing left: the next starts afresh");
});

test("unknown ids and replies change nothing", () => {
  const c = createPlaybackClock(LEAD);
  c.ended(99);
  c.complete(7);
  assert.equal(c.idle(), true);
  assert.equal(c.lastReply(), null);
});
