// The conversation's microphone (src/utils/voice/micCapture.ts), with stand-ins for the
// browser's media and audio-node globals: whenever opening fails after the mic was granted,
// its tracks are stopped there, since no handle reaches anyone who could close it.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { openMic, StaleMic, WorkletError } from "../../src/utils/voice/micCapture.ts";

/** A granted mic whose tracks record being stopped, and an AudioContext that loads the
 *  worklet; building the nodes on it throws, as it does on a context already closed. */
function setup(t) {
  const tracks = [{ stopped: false, stop() { this.stopped = true; } }];
  const stream = { getTracks: () => tracks, getAudioTracks: () => tracks };
  const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: { mediaDevices: { getUserMedia: async () => stream } }, configurable: true });
  t.after(() => { if (nav) Object.defineProperty(globalThis, "navigator", nav); else delete globalThis.navigator; });
  const closedContext = class { constructor() { throw new DOMException("The context is closed.", "InvalidStateError"); } };
  for (const name of ["BiquadFilterNode", "AudioWorkletNode", "GainNode"]) {
    const had = Object.hasOwn(globalThis, name);
    const was = globalThis[name];
    globalThis[name] = closedContext;
    t.after(() => { if (had) globalThis[name] = was; else delete globalThis[name]; });
  }
  const ctx = {
    state: "closed",
    audioWorklet: { addModule: async () => {} },
    createMediaStreamSource: () => ({ connect: (n) => n }),
  };
  return { ctx, tracks };
}

const handlers = (isCurrent) => ({ onFrame: () => {}, onTrackEnded: () => {}, isCurrent });

test("a conversation that ended while its nodes were built gets StaleMic, and the mic stops", async (t) => {
  const { ctx, tracks } = setup(t);
  // Current when the mic is granted and when the worklet has loaded; over by the time the
  // nodes fail to build on the context its End closed.
  let asked = 0;
  await assert.rejects(openMic(ctx, handlers(() => ++asked <= 2)), StaleMic);
  assert.equal(asked, 3, "it was the node building that failed");
  assert.ok(tracks.every((x) => x.stopped), "the tracks are not left live");
});

test("nodes this browser cannot build give WorkletError, and the mic stops", async (t) => {
  const { ctx, tracks } = setup(t);
  await assert.rejects(openMic(ctx, handlers(() => true)), WorkletError);
  assert.ok(tracks.every((x) => x.stopped));
});
