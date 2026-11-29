// The conversation's player (src/utils/voice/player.ts): clips play one at a time, and a
// clip always finishes, even when the browser has paused the AudioContext and the source
// node's `onended` never fires. Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer, PLAYBACK_GRACE_MS } from "../../src/utils/voice/player.ts";

/** A stand-in AudioContext, running unless told otherwise. Its source nodes never end by
 *  themselves, as on a paused context; a test ends one with `node.end()`, as a running
 *  context would, and moves the context with `setState()`, which fires "statechange". */
function fakeContext(state = "running") {
  const nodes = [];
  const listeners = new Set();
  return {
    nodes,
    state,
    destination: {},
    /** How many "statechange" listeners are still attached. */
    get watching() { return listeners.size; },
    addEventListener(type, fn) { if (type === "statechange") listeners.add(fn); },
    removeEventListener(type, fn) { if (type === "statechange") listeners.delete(fn); },
    setState(next) {
      this.state = next;
      for (const fn of [...listeners]) fn();
    },
    createBufferSource() {
      const node = {
        buffer: null, onended: null, started: false, stopped: false,
        connect() {},
        start() { this.started = true; },
        stop() { this.stopped = true; },
        end() { this.onended?.(); },
      };
      nodes.push(node);
      return node;
    },
  };
}

/** A decoded clip: the player only reads its length. */
const clip = (seconds) => ({ duration: seconds });

/** Whether the promise has settled, after letting pending callbacks run. */
async function settled(p) {
  let done = false;
  p.then(() => { done = true; }, () => { done = true; });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  return done;
}

test("a clip on a paused context still finishes, on the watchdog, and is silenced", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const p = player.play(clip(2), "answer");
  await settled(p);
  assert.ok(ctx.nodes[0].started);
  assert.ok(player.playing("answer"));

  t.mock.timers.tick(2000 + PLAYBACK_GRACE_MS - 1);
  assert.equal(await settled(p), false, "not before its length plus the grace");

  t.mock.timers.tick(1);
  assert.equal(await settled(p), true);
  assert.ok(ctx.nodes[0].stopped, "a context that resumes later must not play it then");
  assert.equal(player.playing("answer"), false);
});

test("a clip that ends normally finishes once, and its watchdog never fires afterwards", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const first = player.play(clip(1), "retry");
  await settled(first);
  ctx.nodes[0].end();
  assert.equal(await settled(first), true);
  assert.equal(ctx.nodes[0].stopped, false, "a clip that ended is not stopped again");

  // The first clip's watchdog would fire inside this one's life if it were still armed.
  const second = player.play(clip(5), "answer");
  await settled(second);
  t.mock.timers.tick(1000 + PLAYBACK_GRACE_MS);
  assert.equal(await settled(second), false);
  assert.ok(player.playing("answer"));
});

test("a clip queued behind a stalled one plays when the watchdog ends the first", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const chime = player.play(clip(1), "chime");
  const answer = player.play(clip(3), "answer");
  await settled(answer);
  assert.equal(ctx.nodes.length, 1, "the answer waits for the chime");

  t.mock.timers.tick(1000 + PLAYBACK_GRACE_MS);
  assert.equal(await settled(chime), true);
  assert.equal(ctx.nodes.length, 2);
  assert.ok(player.playing("answer"));

  t.mock.timers.tick(3000 + PLAYBACK_GRACE_MS);
  assert.equal(await settled(answer), true);
});

test("an answer queued behind the chime plays as soon as the chime ends", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const chime = player.play(clip(0.22), "chime");
  const answer = player.play(clip(3), "answer");
  await settled(answer);
  assert.ok(player.playing("chime"));
  assert.equal(ctx.nodes.length, 1, "never over the chime");

  ctx.nodes[0].end();
  assert.equal(await settled(chime), true);
  assert.equal(ctx.nodes.length, 2);
  assert.ok(ctx.nodes[1].started);
  assert.ok(player.playing("answer"));
  assert.equal(await settled(answer), false, "the answer plays on");
});

test("stop() finishes both clips at once and disarms the watchdog", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const chime = player.play(clip(1), "chime");
  const answer = player.play(clip(3), "answer");
  await settled(answer);
  player.stop();
  assert.equal(await settled(chime), true);
  assert.equal(await settled(answer), true);
  assert.ok(ctx.nodes[0].stopped);

  t.mock.timers.tick(10_000);
  assert.equal(ctx.nodes.length, 1, "nothing starts after Stop");
  assert.equal(player.playing("chime"), false);
});

// ── onStart: when a clip can actually be heard ──────────────────────────────────────

test("onStart runs once, as the clip starts", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const starts = [];
  const p = player.play(clip(2), "answer", () => starts.push(ctx.nodes.length && ctx.nodes[0].started));
  await settled(p);
  assert.deepEqual(starts, [true], "after the node has started, and only once");
  ctx.nodes[0].end();
  assert.equal(await settled(p), true);
  assert.equal(starts.length, 1);
});

test("an answer queued behind the chime starts when the chime ends, not when it arrives", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const starts = [];
  player.play(clip(0.22), "chime", () => starts.push("chime"));
  const answer = player.play(clip(3), "answer", () => starts.push("answer"));
  await settled(answer);
  assert.deepEqual(starts, ["chime"], "the answer is still waiting");
  ctx.nodes[0].end();
  await settled(answer);
  assert.deepEqual(starts, ["chime", "answer"]);
});

test("a clip stopped or replaced before its turn never says it started", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const starts = [];
  player.play(clip(1), "chime");
  const replaced = player.play(clip(3), "answer", () => starts.push("replaced"));
  const next = player.play(clip(3), "answer", () => starts.push("next"));
  assert.equal(await settled(replaced), true, "replaced in the queue");
  player.stop();
  assert.equal(await settled(next), true);
  t.mock.timers.tick(10_000);
  assert.deepEqual(starts, []);
});

// ── onStart on a paused context: no sound, so not "Speaking" ────────────────────────

test("on a paused context onStart waits: the clip makes no sound yet", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const paused of ["suspended", "interrupted"]) {
    const ctx = fakeContext(paused);
    const player = createPlayer(ctx);
    const starts = [];
    const p = player.play(clip(2), "answer", () => starts.push("answer"));
    await settled(p);
    assert.ok(ctx.nodes[0].started, "queued on the context, to play when it runs");
    assert.deepEqual(starts, [], `nothing heard on a "${paused}" context`);
    assert.ok(player.playing("answer"));
    player.stop();
  }
});

test("a paused context that runs again mid-clip starts it once, with its whole length to play", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext("suspended");
  const player = createPlayer(ctx);
  const starts = [];
  const p = player.play(clip(2), "answer", () => starts.push("answer"));
  await settled(p);

  t.mock.timers.tick(3000);
  ctx.setState("running");
  assert.deepEqual(starts, ["answer"]);
  ctx.setState("suspended");
  ctx.setState("running");
  assert.deepEqual(starts, ["answer"], "once, however often the context moves");
  assert.equal(ctx.watching, 0, "no longer waiting on the context");

  // The first watchdog (2 s + grace from start) would have cut it 0.5 s after it was heard.
  t.mock.timers.tick(2000 + PLAYBACK_GRACE_MS - 1);
  assert.equal(await settled(p), false, "plays its length from when it could be heard");
  t.mock.timers.tick(1);
  assert.equal(await settled(p), true);
});

test("a context moving to another paused state does not start the clip", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext("interrupted");
  const player = createPlayer(ctx);
  const starts = [];
  const p = player.play(clip(2), "answer", () => starts.push("answer"));
  await settled(p);
  ctx.setState("suspended");
  assert.deepEqual(starts, []);
  ctx.setState("running");
  assert.deepEqual(starts, ["answer"]);
});

test("a clip the watchdog ends on a paused context never says it started", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext("suspended");
  const player = createPlayer(ctx);
  const starts = [];
  const p = player.play(clip(2), "answer", () => starts.push("answer"));
  await settled(p);
  t.mock.timers.tick(2000 + PLAYBACK_GRACE_MS);
  assert.equal(await settled(p), true);
  assert.ok(ctx.nodes[0].stopped, "silenced, so a later resume does not play it");
  assert.equal(ctx.watching, 0);

  ctx.setState("running");
  assert.deepEqual(starts, [], "the context ran only after the clip was over");
});

test("a clip stopped on a paused context never says it started", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext("suspended");
  const player = createPlayer(ctx);
  const starts = [];
  const p = player.play(clip(2), "answer", () => starts.push("answer"));
  await settled(p);
  player.stop();
  assert.equal(await settled(p), true);
  assert.equal(ctx.watching, 0);
  ctx.setState("running");
  assert.deepEqual(starts, []);
});

test("an answer queued behind a stalled chime waits for the context, not just the chime", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctx = fakeContext("suspended");
  const player = createPlayer(ctx);
  const starts = [];
  const chime = player.play(clip(0.22), "chime", () => starts.push("chime"));
  const answer = player.play(clip(3), "answer", () => starts.push("answer"));
  await settled(answer);

  t.mock.timers.tick(220 + PLAYBACK_GRACE_MS);
  assert.equal(await settled(chime), true);
  assert.ok(player.playing("answer"));
  assert.deepEqual(starts, [], "neither could be heard");
  assert.equal(ctx.watching, 1, "only the answer waits on the context");

  ctx.setState("running");
  assert.deepEqual(starts, ["answer"]);
});
