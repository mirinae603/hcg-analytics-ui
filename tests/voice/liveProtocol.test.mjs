// The live conversation's WebSocket messages (src/utils/voice/liveProtocol.ts): every server
// message is read only when it is whole and well formed, and the browser's frames are exactly
// what the server expects. Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import {
  cancelMessage, endMessage, parseServerMessage, playbackIdleMessage, playedMessage, startMessage, stopMessage,
  turnAckMessage, LIVE_CLOSE,
} from "../../src/utils/voice/liveProtocol.ts";

const parse = (o) => parseServerMessage(JSON.stringify(o));

test("each server message is read as sent", () => {
  const ok = [
    { type: "ready", conversation: "a1b2c3d4", input_rate: 16000, output_rate: 24000, idle_s: 120, max_s: 900 },
    { type: "unavailable", reason: "not_configured" },
    { type: "unavailable", reason: "upstream" },
    { type: "unavailable", reason: "busy" },
    { type: "user_speaking" },
    { type: "user_stopped" },
    { type: "user_transcript", text: "what were sales" },
    { type: "reply_start", reply: 4 },
    { type: "reply_audio_done", reply: 4 },
    { type: "assistant_transcript", reply: 4, text: "Sure." },
    { type: "reply_end", reply: 4, status: "completed" },
    { type: "playback_stop", reply: 4 },
    { type: "turn_start", turn: 7, question: "sales last month" },
    { type: "turn_event", turn: 7, event: { type: "answer", text: "Sales were up.", verified: "ok" } },
    { type: "turn_end", turn: 7, outcome: "done" },
    { type: "turn_end", turn: 7, outcome: "stopped" },
    { type: "turn_end", turn: 7, outcome: "failed" },
    ...["idle", "max_length", "replaced", "upstream", "user", "slow_link", "revoked"].map((reason) => ({ type: "ended", reason })),
  ];
  for (const m of ok) assert.deepEqual(parse(m), m, m.type);
});

test("only the fields a message has are kept", () => {
  assert.deepEqual(parse({ type: "user_speaking", extra: 1 }), { type: "user_speaking" });
  assert.deepEqual(parse({ type: "reply_start", reply: 2, text: "x" }), { type: "reply_start", reply: 2 });
});

test("the turn's event is passed on as it is, with every field", () => {
  const event = { type: "table", table: { title: "T", columns: [], rows: [] }, note: "n" };
  assert.deepEqual(parse({ type: "turn_event", turn: 1, event }).event, event);
});

test("anything malformed or unknown is ignored", () => {
  const bad = [
    "not json", "[]", "null", "42", '"ready"',
    JSON.stringify({ type: "mystery" }),
    JSON.stringify({ type: "ready", conversation: "x", input_rate: "16000", output_rate: 24000, idle_s: 120, max_s: 900 }),
    JSON.stringify({ type: "unavailable", reason: "tired" }),
    JSON.stringify({ type: "reply_start", reply: -1 }),
    JSON.stringify({ type: "reply_start", reply: 1.5 }),
    JSON.stringify({ type: "reply_start" }),
    JSON.stringify({ type: "assistant_transcript", reply: 1 }),
    JSON.stringify({ type: "turn_start", turn: 1 }),
    JSON.stringify({ type: "turn_event", turn: 1, event: "answer" }),
    JSON.stringify({ type: "turn_event", turn: 1, event: { text: "no type" } }),
    JSON.stringify({ type: "turn_event", turn: 1, event: [] }),
    JSON.stringify({ type: "turn_end", turn: 1, outcome: "cancelled" }),
    JSON.stringify({ type: "ended", reason: "bored" }),
  ];
  for (const raw of bad) assert.equal(parseServerMessage(raw), null, raw);
});

test("the browser's frames are the protocol's", () => {
  assert.deepEqual(JSON.parse(startMessage("v1.abc")), { type: "start", ticket: "v1.abc" });
  const ctx = { page: "spend", label: "Spend analysis" };
  assert.deepEqual(JSON.parse(turnAckMessage(7, { sessionId: 123, context: ctx })),
    { type: "turn_ack", turn: 7, accepted: true, session_id: 123, context: ctx });
  assert.deepEqual(JSON.parse(turnAckMessage(7, { sessionId: 123, context: null })),
    { type: "turn_ack", turn: 7, accepted: true, session_id: 123, context: null });
  assert.deepEqual(JSON.parse(turnAckMessage(7, null)), { type: "turn_ack", turn: 7, accepted: false });
  assert.deepEqual(JSON.parse(cancelMessage(7)), { type: "cancel", turn: 7 });
  assert.deepEqual(JSON.parse(playedMessage([{ reply: 4, ms: 1830 }, { reply: 5, ms: 0 }])),
    { type: "played", replies: [{ reply: 4, ms: 1830 }, { reply: 5, ms: 0 }] });
  assert.deepEqual(JSON.parse(playbackIdleMessage(4)), { type: "playback_idle", reply: 4 });
  assert.deepEqual(JSON.parse(stopMessage()), { type: "stop" });
  assert.deepEqual(JSON.parse(endMessage()), { type: "end" });
});

test("the start frame is small enough for the server's first-message limit", () => {
  // MAX_CLIENT_MESSAGE_BYTES = 8192 on the server; tickets are at most 512 characters.
  assert.ok(new TextEncoder().encode(startMessage("x".repeat(512))).length < 8192);
});

test("the close codes mirror the server's", () => {
  assert.deepEqual(LIVE_CLOSE, {
    NORMAL: 1000, ABNORMAL: 1006, INTERNAL: 1011, BAD_FIRST_MESSAGE: 4400, BAD_TICKET: 4401,
    NOT_APPROVED: 4403, FIRST_MESSAGE_TIMEOUT: 4408, REPLACED: 4409, UNAVAILABLE: 4503,
  });
});
