// The voice-activity detector (src/utils/voice/vad.ts) against synthetic rooms and voices.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { createVad, VAD_DEFAULTS } from "../../src/utils/voice/vad.ts";
import { RATE, FRAME, noise, bandNoise, speech, tone, concat, mix, run } from "./_signals.mjs";

const ROOM = -60;
const room = (s) => noise(s, ROOM);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const clipSeconds = (clip) => clip.reduce((n, f) => n + f.length, 0) / RATE;

test("a quiet room never starts a question", () => {
  const { events } = run(createVad(), room(2));
  assert.deepEqual(events, []);
});

test("a 100 ms burst is too short to start", () => {
  const sig = concat(room(1), mix(room(0.1), speech(0.1)), room(2));
  const { events } = run(createVad(), sig);
  assert.equal(events.filter((e) => e.event === "start").length, 0);
});

test("a spoken question starts, ends 1.5 s after it stops, and keeps the pre-roll", () => {
  const sig = concat(room(1), mix(room(1.5), speech(1.5)), room(2.5));
  const { events } = run(createVad(), sig);
  assert.deepEqual(events.map((e) => e.event), ["start", "end"]);
  const [start, end] = events;
  assert.ok(start.t > 1.0 && start.t < 1.4, `start at ${start.t}`);
  assert.equal(end.reason, "silence");
  assert.ok(near(end.t, 2.5 + VAD_DEFAULTS.END_SILENCE_MS / 1000, 0.15), `end at ${end.t}`);
  // pre-roll (0.3 s) + the speech (1.5 s) + the kept tail (0.3 s)
  const want = (VAD_DEFAULTS.PRE_ROLL_MS + 1500 + VAD_DEFAULTS.TAIL_KEEP_MS) / 1000;
  assert.ok(near(clipSeconds(end.clip), want, 0.1), `clip ${clipSeconds(end.clip)} s, want ${want}`);
  // The clip opens on room noise (the pre-roll), not straight on the voice.
  const firstRms = Math.sqrt(end.clip[0].reduce((s, x) => s + x * x, 0) / FRAME);
  assert.ok(20 * Math.log10(firstRms) < -50, "the clip's first frame is the room");
});

test("a room that slowly gets 15 dB louder does not start", () => {
  const sig = concat(bandNoise(1, ROOM), bandNoise(10, ROOM, ROOM + 15), bandNoise(2, ROOM + 15));
  const { events } = run(createVad(), sig);
  assert.equal(events.filter((e) => e.event === "start").length, 0);
  // The same 15 dB arriving at once is loud enough to start, so the floor is what held it.
  const sudden = run(createVad(), concat(bandNoise(1, ROOM), bandNoise(2, ROOM + 15)));
  assert.deepEqual(sudden.events.map((e) => e.event), ["start"]);
});

test("35 s of talking ends at the 30 s limit", () => {
  const sig = concat(room(1), mix(room(35), speech(35)));
  const { events } = run(createVad(), sig);
  const start = events.find((e) => e.event === "start");
  const end = events.find((e) => e.event === "end");
  assert.ok(start && end);
  assert.equal(end.reason, "max");
  assert.ok(near(clipSeconds(end.clip), VAD_DEFAULTS.MAX_UTTERANCE_MS / 1000, 0.05));
  assert.ok(near(end.t - start.t, 30 - VAD_DEFAULTS.PRE_ROLL_MS / 1000, 0.4), `ended ${end.t - start.t} s after the start`);
});

test("a 300 ms blip is a misfire, not a question", () => {
  const sig = concat(room(1), mix(room(0.3), speech(0.3)), room(2.5));
  const { events } = run(createVad(), sig);
  assert.deepEqual(events.map((e) => e.event), ["start", "misfire"]);
});

test("a loud 6 kHz beep does not start (speech-band test)", () => {
  const sig = concat(room(1), mix(room(1.5), tone(1.5, 6000, -25)), room(2));
  const { events } = run(createVad(), sig);
  assert.deepEqual(events, []);
});

test("a loud white-noise knock does not start (speech-band test)", () => {
  const sig = concat(room(1), noise(0.6, -25), room(2));
  const { events } = run(createVad(), sig);
  assert.deepEqual(events, []);
});

test("speech in the first 100 ms is still heard (the floor is a low percentile)", () => {
  const sig = concat(room(0.1), mix(room(1.5), speech(1.5)), room(2.5));
  const { events } = run(createVad(), sig);
  assert.deepEqual(events.map((e) => e.event), ["start", "end"]);
  assert.ok(events[0].t <= 0.45, `start at ${events[0].t}`);
  assert.ok(clipSeconds(events[1].clip) >= 1.5, "the whole question is in the clip");
  assert.ok(VAD_DEFAULTS.CALIBRATION_PERCENTILE <= 0.25);
});

test("paused frames are ignored, and resume keeps the floor", () => {
  const vad = createVad();
  run(vad, room(1));
  const floor = vad.noiseFloor();
  assert.ok(floor != null && floor < -55);
  vad.pause();
  const loud = run(vad, mix(room(2), speech(2)));
  assert.deepEqual(loud.events, []);
  assert.ok(loud.levels.every((l) => l === 0));
  vad.resume();
  assert.equal(vad.noiseFloor(), floor);
  const after = run(vad, room(2));
  assert.deepEqual(after.events, []);
});

test("resume forgets half-heard speech", () => {
  const vad = createVad();
  const first = run(vad, concat(room(1), mix(room(0.6), speech(0.6))));
  assert.deepEqual(first.events.map((e) => e.event), ["start"]);
  vad.resume();
  const rest = run(vad, room(3));
  assert.deepEqual(rest.events, [], "no end or misfire for speech dropped by resume");
});

test("reset recalibrates", () => {
  const vad = createVad();
  run(vad, room(1));
  vad.reset();
  assert.equal(vad.noiseFloor(), null);
  run(vad, noise(1, -40));
  assert.ok(vad.noiseFloor() > -45);
});

test("the level stays within 0..1", () => {
  const sig = concat(room(1), mix(room(1), speech(1, -3)), noise(0.5, -6), room(1));
  const { levels } = run(createVad(), sig);
  assert.ok(levels.every((l) => l >= 0 && l <= 1));
  assert.ok(levels.some((l) => l > 0.5), "speech moves the meter");
});

test("overrides replace single thresholds", () => {
  // A shorter end silence ends the same question sooner.
  const sig = concat(room(1), mix(room(1.5), speech(1.5)), room(2.5));
  const { events } = run(createVad({ END_SILENCE_MS: 800 }), sig);
  const end = events.find((e) => e.event === "end");
  assert.ok(end && near(end.t, 2.5 + 0.8, 0.15), `end at ${end?.t}`);
});
