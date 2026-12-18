// Plays the assistant's voice in the live conversation as it streams in: each piece of
// 24 kHz audio from the server is scheduled to start where the last one ends
// (playbackClock.ts), on the conversation's own AudioContext, which the Talk tap unlocked.
//
// stop() is synchronous: every scheduled piece is stopped and disconnected before it
// returns, so the assistant goes quiet the moment the user starts talking, and it reports
// how much of each discarded reply was heard (queued ones at 0 ms) for the server to cut
// its record to. A discarded reply stays silent: a piece of it still on its way is dropped
// when it arrives. Replies are numbered in order, so that is any reply up to the newest
// one discarded. onIdle says when everything sent has been played, which is when the
// server may speak again.
//
// The context is narrowed to the four members used, so the tests drive it with a fake
// (tests/voice/streamPlayer.test.mjs).
import { createPlaybackClock, type ReplyPlayed } from "./playbackClock";
import { LIVE_OUTPUT_RATE } from "./pcm";

/** What the player needs of an AudioContext. */
export type PlayerAudioContext = Pick<BaseAudioContext, "currentTime" | "destination" | "createBuffer" | "createBufferSource">;

export type StreamPlayer = {
  /** Queues a piece of `reply`'s voice, 24 kHz samples in -1..1. */
  push(reply: number, samples: Float32Array<ArrayBuffer>): void;
  /** The server has sent all of `reply`. */
  complete(reply: number): void;
  /** Silences everything at once; returns how much of each discarded reply was heard. */
  stop(): ReplyPlayed[];
  /** Silences one reply the server took back. */
  drop(reply: number): void;
  /** Silences everything for good; nothing is reported. */
  close(): void;
};

export function createStreamPlayer(ctx: PlayerAudioContext, { leadMs, onPlaying, onIdle }: {
  /** How far ahead a piece that arrives with nothing queued is started. */
  leadMs: number;
  /** A reply's first piece has been scheduled: the assistant is speaking. */
  onPlaying: (reply: number) => void;
  /** Everything sent has been played; `reply` is the last one. */
  onIdle: (reply: number) => void;
}): StreamPlayer {
  const clock = createPlaybackClock(leadMs / 1000);
  const nodes = new Map<number, AudioBufferSourceNode>();
  let announced: number | null = null;
  /** The newest reply discarded; it and every reply before it stay silent. */
  let floor = 0;
  /** Set when something plays, cleared when its end is reported, so onIdle fires once. */
  let busy = false;
  let closed = false;

  const silence = (node: AudioBufferSourceNode) => {
    node.onended = null;
    try { node.stop(); } catch { /* never started */ }
    try { node.disconnect(); } catch { /* already apart */ }
  };

  const reportIdle = () => {
    if (!busy || !clock.idle()) return;
    busy = false;
    const last = clock.lastReply();
    if (last !== null) onIdle(last);
  };

  const silenceAll = () => {
    nodes.forEach(silence);
    nodes.clear();
    busy = false;
  };

  return {
    push(reply, samples) {
      if (closed || !samples.length || reply <= floor) return;
      const buffer = ctx.createBuffer(1, samples.length, LIVE_OUTPUT_RATE);
      buffer.copyToChannel(samples, 0);
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(ctx.destination);
      const { id, at } = clock.schedule(reply, ctx.currentTime, samples.length / LIVE_OUTPUT_RATE);
      nodes.set(id, node);
      node.onended = () => {
        nodes.delete(id);
        clock.ended(id);
        reportIdle();
      };
      busy = true;
      node.start(at);
      if (announced !== reply) {
        announced = reply;
        onPlaying(reply);
      }
    },
    complete(reply) {
      clock.complete(reply);
      reportIdle();
    },
    stop() {
      const played = clock.discard(ctx.currentTime);
      for (const p of played) floor = Math.max(floor, p.reply);
      silenceAll();
      return played;
    },
    drop(reply) {
      floor = Math.max(floor, reply);
      for (const id of clock.drop(reply)) {
        const node = nodes.get(id);
        if (node) silence(node);
        nodes.delete(id);
      }
      reportIdle();
    },
    close() {
      closed = true;
      clock.discard(ctx.currentTime);
      silenceAll();
    },
  };
}
