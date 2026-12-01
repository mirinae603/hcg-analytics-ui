// The live conversation's player (src/utils/voice/streamPlayer.ts), on a fake AudioContext:
// pieces are scheduled back to back, stop() silences every scheduled source at once and
// reports every discarded reply, and onIdle fires once everything sent has played.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { createStreamPlayer } from "../../src/utils/voice/streamPlayer.ts";

/** A stand-in AudioContext whose clock the test moves, and whose sources end only when the
 *  test says so (`ctx.endAll()` or `node.end()`). */
function fakeContext() {
  const nodes = [];
  return {
    nodes,
    currentTime: 0,
    destination: { name: "speakers" },
    createBuffer(channels, length, rate) {
      return { channels, length, rate, duration: length / rate, data: null, copyToChannel(src, ch) { this.data = src; this.ch = ch; } };
    },
    createBufferSource() {
      const node = {
        buffer: null, onended: null, startedAt: null, stopped: false, disconnected: false, connectedTo: null,
        connect(dest) { this.connectedTo = dest; },
        start(when) { this.startedAt = when; },
        stop() { this.stopped = true; },
        disconnect() { this.disconnected = true; },
        end() { this.onended?.(); },
      };
      nodes.push(node);
      return node;
    },
    endAll() { for (const n of [...nodes]) if (!n.stopped) n.end(); },
  };
}

function player(ctx = fakeContext()) {
  const playing = [];
  const idle = [];
  const p = createStreamPlayer(ctx, { leadMs: 60, onPlaying: (r) => playing.push(r), onIdle: (r) => idle.push(r) });
  return { ctx, p, playing, idle };
}

/** n ms of 24 kHz audio. */
const ms = (n) => new Float32Array(Math.round(n * 24));

test("pieces play at 24 kHz, back to back, a lead after the first arrives, to the speakers", () => {
  const { ctx, p } = player();
  ctx.currentTime = 1;
  p.push(1, ms(100));
  p.push(1, ms(100));
  const [a, b] = ctx.nodes;
  assert.equal(a.buffer.rate, 24000);
  assert.equal(a.buffer.length, 2400);
  assert.equal(a.connectedTo, ctx.destination);
  assert.ok(Math.abs(a.startedAt - 1.06) < 1e-9);
  assert.ok(Math.abs(b.startedAt - 1.16) < 1e-9);
});

test("onPlaying fires once per reply, as its first piece is scheduled", () => {
  const { p, playing } = player();
  p.push(1, ms(50));
  p.push(1, ms(50));
  p.push(2, ms(50));
  assert.deepEqual(playing, [1, 2]);
  p.push(3, new Float32Array(0));
  assert.deepEqual(playing, [1, 2], "an empty piece is nothing");
});

test("stop() stops and disconnects every source at once and reports each discarded reply", () => {
  const { ctx, p, idle } = player();
  p.push(4, ms(500));                 // 0.06 .. 0.56
  p.push(4, ms(500));                 // 0.56 .. 1.06
  p.complete(4);
  p.push(5, ms(300));                 // queued
  ctx.currentTime = 0.36;             // 300 ms into reply 4
  const played = p.stop();
  assert.deepEqual(played, [{ reply: 4, ms: 300 }, { reply: 5, ms: 0 }]);
  for (const n of ctx.nodes) {
    assert.equal(n.stopped, true);
    assert.equal(n.disconnected, true);
    assert.equal(n.onended, null, "a stopped source reports nothing later");
  }
  assert.deepEqual(idle, [], "a flush is reported as played, not as idle");
  assert.deepEqual(p.stop(), [], "nothing left to stop");
});

test("a discarded reply stays silent: a piece of it that arrives late is dropped", () => {
  const { ctx, p, playing } = player();
  p.push(4, ms(100));
  p.push(5, ms(100));
  p.stop();
  const before = ctx.nodes.length;
  p.push(4, ms(100));
  p.push(5, ms(100));
  assert.equal(ctx.nodes.length, before);
  p.push(6, ms(100));
  assert.equal(ctx.nodes.length, before + 1, "a newer reply plays");
  assert.deepEqual(playing, [4, 5, 6]);
});

test("onIdle fires once, when the last piece has played and the reply was sent in full", () => {
  const { ctx, p, idle } = player();
  p.push(1, ms(100));
  p.push(1, ms(100));
  ctx.nodes[0].end();
  assert.deepEqual(idle, []);
  ctx.nodes[1].end();
  assert.deepEqual(idle, [], "more of the reply may still come");
  p.complete(1);
  assert.deepEqual(idle, [1]);
  p.complete(1);
  assert.deepEqual(idle, [1], "not twice");
  p.push(2, ms(100));
  p.complete(2);
  ctx.endAll();
  assert.deepEqual(idle, [1, 2]);
});

test("a reply cancelled upstream, ended by reply_end with no reply_audio_done, still goes idle", () => {
  // useLiveConversation completes a reply on reply_audio_done and on reply_end alike.
  const { ctx, p, idle } = player();
  p.push(1, ms(100));
  p.push(1, ms(100));
  ctx.endAll();
  assert.deepEqual(idle, [], "never told it was sent in full");
  p.complete(1); // reply_end
  assert.deepEqual(idle, [1]);
  p.complete(1); // a reply_audio_done and a reply_end for the same reply
  assert.deepEqual(idle, [1]);
});

test("drop() silences one reply the server took back; with nothing left the player is idle", () => {
  const { ctx, p, idle } = player();
  p.push(3, ms(100));
  p.push(3, ms(100));
  p.drop(3);
  assert.ok(ctx.nodes.every((n) => n.stopped && n.disconnected));
  assert.deepEqual(idle, [3]);
  p.push(3, ms(100));
  assert.equal(ctx.nodes.length, 2, "and it stays silent");
});

test("close() silences everything for good", () => {
  const { ctx, p, idle } = player();
  p.push(1, ms(100));
  p.close();
  assert.equal(ctx.nodes[0].stopped, true);
  p.push(2, ms(100));
  assert.equal(ctx.nodes.length, 1);
  assert.deepEqual(idle, []);
});
