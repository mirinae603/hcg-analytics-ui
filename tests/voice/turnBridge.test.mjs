// The bridge from the live conversation's data questions into the chat
// (src/utils/voice/turnBridge.ts), with a stand-in for the chat's send(): the ack names the
// session the chat picked, events reach the chat in order, each outcome settles the turn the
// way the chat reads it, and a turn the chat cannot take is refused.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { createTurnBridge, CANCEL_SETTLE_MS } from "../../src/utils/voice/turnBridge.ts";

/** A chat that takes each question at once into session `sid` (or refuses it while it is
 *  busy), as AiChatContext.send() does: it calls the transport and, when the transport
 *  settles, ends the turn with the outcome send() would give it. */
function harness({ sid = "123", context = { page: "spend", label: "Spend analysis" }, busy = false, hold = false } = {}) {
  const posts = [];
  const runs = [];
  const asked = [];
  const cancels = [];
  const chat = { busy, events: [], outcomes: [], pending: [] };
  const run = (q) => {
    const { question, transport, onEnd } = q;
    if (chat.busy) { onEnd("refused"); return; }
    chat.busy = true;
    const ac = new AbortController();
    q.abort = (reason) => ac.abort(reason);
    transport({ query: question, context, sessionId: sid }, (ev) => chat.events.push(ev), ac.signal)
      .then(() => "done", (e) => (e instanceof DOMException && e.name === "AbortError" ? "stopped" : "failed"))
      .then((outcome) => { chat.busy = false; chat.outcomes.push(outcome); onEnd(outcome); });
  };
  const bridge = createTurnBridge({
    ask: (question, transport, onEnd) => {
      const q = { question, transport, onEnd };
      asked.push(q);
      // `hold`: the chat is still creating a session, and reaches the transport later.
      if (hold) chat.pending.push(() => run(q));
      else run(q);
    },
    post: (frame) => posts.push(JSON.parse(frame)),
    onRunning: (on) => runs.push(on),
    onCancel: () => cancels.push(posts.length),
  });
  return { bridge, posts, asked, chat, runs, cancels };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

test("a turn is asked in the chat and acked with the chat's session and page", async () => {
  const { bridge, posts, asked } = harness();
  bridge.turnStart(7, "sales last month");
  assert.equal(asked.length, 1);
  assert.equal(asked[0].question, "sales last month");
  assert.deepEqual(posts, [{ type: "turn_ack", turn: 7, accepted: true, session_id: 123, context: { page: "spend", label: "Spend analysis" } }]);
});

test("its events reach the chat in order, and done finishes it", async () => {
  const { bridge, chat } = harness();
  bridge.turnStart(7, "q");
  bridge.turnEvent(7, { type: "user_message", message: { id: 5 } });
  bridge.turnEvent(6, { type: "answer", text: "an older turn" });
  bridge.turnEvent(7, { type: "answer", text: "Sales were up." });
  bridge.turnEnd(7, "done");
  await tick();
  assert.deepEqual(chat.events.map((e) => e.type), ["user_message", "answer"]);
  assert.equal(chat.events[1].text, "Sales were up.");
  assert.deepEqual(chat.outcomes, ["done"]);
});

test("stopped reads as stopped in the chat, failed as failed", async () => {
  const a = harness();
  a.bridge.turnStart(1, "q");
  a.bridge.turnEnd(1, "stopped");
  await tick();
  assert.deepEqual(a.chat.outcomes, ["stopped"]);
  const b = harness();
  b.bridge.turnStart(1, "q");
  b.bridge.turnEnd(1, "failed");
  await tick();
  assert.deepEqual(b.chat.outcomes, ["failed"]);
});

test("a chat busy with a typed question refuses the turn, and the server hears so", () => {
  const { bridge, posts, runs } = harness({ busy: true });
  bridge.turnStart(3, "q");
  assert.deepEqual(posts, [{ type: "turn_ack", turn: 3, accepted: false }]);
  assert.deepEqual(runs, [], "a refused question never runs");
});

test("the conversation hears when the chat takes its question and when it is done with it", async () => {
  const { bridge, runs } = harness();
  bridge.turnStart(1, "q");
  assert.deepEqual(runs, [true]);
  bridge.turnEnd(1, "done");
  await tick();
  assert.deepEqual(runs, [true, false]);
});

test("a chat with no saved session refuses the turn instead of acking a bad id", async () => {
  const { bridge, posts, chat } = harness({ sid: "tmp-1" });
  bridge.turnStart(3, "q");
  await tick();
  assert.deepEqual(posts, [{ type: "turn_ack", turn: 3, accepted: false }]);
  assert.deepEqual(chat.outcomes, ["failed"]);
});

test("the chat's Stop (or its watchdog) cancels the turn on the server and silences the conversation", async () => {
  const { bridge, posts, asked, chat, cancels } = harness();
  bridge.turnStart(7, "q");
  asked[0].abort("stop");
  await tick();
  assert.deepEqual(posts.at(-1), { type: "cancel", turn: 7 });
  assert.deepEqual(cancels, [posts.length], "silenced once, after the cancel went");
  assert.deepEqual(chat.outcomes, [], "the server says how it ended");
  bridge.turnEnd(7, "stopped");
  await tick();
  assert.deepEqual(chat.outcomes, ["stopped"]);
  assert.equal(posts.filter((p) => p.type === "cancel").length, 1);
});

test("Stop on a turn already answered still brings the saved reply to the chat", async () => {
  const { bridge, asked, chat } = harness();
  bridge.turnStart(7, "q");
  bridge.turnEvent(7, { type: "answer", text: "Sales were up." });
  asked[0].abort("stop");
  // The server only silences an answered turn; it is saved, and then it ends.
  bridge.turnEvent(7, { type: "persisted", assistant_message: { id: 9 } });
  bridge.turnEnd(7, "done");
  await tick();
  assert.deepEqual(chat.events.map((e) => e.type), ["answer", "persisted"]);
  assert.deepEqual(chat.outcomes, ["done"], "not shown as stopped");
});

test("a server that never ends a stopped turn is waited on only so long", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { bridge, asked, chat } = harness();
  bridge.turnStart(7, "q");
  asked[0].abort("stop");
  t.mock.timers.tick(CANCEL_SETTLE_MS - 1);
  await new Promise(setImmediate);
  assert.deepEqual(chat.outcomes, []);
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.deepEqual(chat.outcomes, ["stopped"]);
  bridge.turnEnd(7, "done");
  await new Promise(setImmediate);
  assert.deepEqual(chat.outcomes, ["stopped"], "a late turn_end changes nothing");
});

test("the wait for a stopped turn outlasts the server's wait for an answered turn to save", () => {
  // voice_live_bridge.ANSWERED_TAIL_WAIT_S = orchestrator.FOLLOWUP_WAIT_S (10 s) + 5.
  assert.ok(CANCEL_SETTLE_MS > 15000);
});

test("a turn_start before the last turn has finished in the chat waits for it", async () => {
  const { bridge, posts, asked, chat } = harness();
  bridge.turnStart(1, "first");
  bridge.turnStart(2, "second");
  assert.equal(asked.length, 1, "the chat is still on the first");
  bridge.turnEnd(1, "done");
  await tick();
  assert.equal(asked.length, 2);
  assert.equal(asked[1].question, "second");
  assert.deepEqual(posts.map((p) => [p.turn, p.accepted]), [[1, true], [2, true]]);
  bridge.turnEnd(2, "done");
  await tick();
  assert.deepEqual(chat.outcomes, ["done", "done"]);
});

test("only the newest waiting turn waits; the one it replaces is refused", async () => {
  const { bridge, posts, asked } = harness();
  bridge.turnStart(1, "first");
  bridge.turnStart(2, "second");
  bridge.turnStart(3, "third");
  assert.deepEqual(posts.at(-1), { type: "turn_ack", turn: 2, accepted: false });
  bridge.turnEnd(1, "done");
  await tick();
  assert.deepEqual(asked.map((q) => q.question), ["first", "third"]);
});

test("a waiting turn the server ended is never asked", async () => {
  const { bridge, asked } = harness();
  bridge.turnStart(1, "first");
  bridge.turnStart(2, "second");
  bridge.turnEnd(2, "stopped");
  bridge.turnEnd(1, "done");
  await tick();
  assert.equal(asked.length, 1);
});

test("a turn the server ended before the chat reached it fails there, with no late ack", async () => {
  const { bridge, posts, chat } = harness({ hold: true });
  bridge.turnStart(4, "q");
  bridge.turnEnd(4, "failed");
  chat.pending.shift()();
  await tick();
  assert.deepEqual(posts, []);
  assert.deepEqual(chat.outcomes, ["failed"]);
});

test("ending the conversation stops the running turn; losing the socket fails it", async () => {
  const a = harness();
  a.bridge.turnStart(1, "q");
  a.bridge.turnStart(2, "waiting");
  a.bridge.close("ended");
  await tick();
  assert.deepEqual(a.chat.outcomes, ["stopped"]);
  assert.equal(a.asked.length, 1, "the waiting turn is dropped");
  a.bridge.turnStart(3, "after");
  assert.equal(a.asked.length, 1, "nothing starts after close");

  const b = harness();
  b.bridge.turnStart(1, "q");
  b.bridge.close("dropped");
  await tick();
  assert.deepEqual(b.chat.outcomes, ["failed"]);
});
