// The capture worklet (public/voice/capture-worklet.js), run in a sandbox with stand-ins for
// the AudioWorklet globals. Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../../public/voice/capture-worklet.js", import.meta.url), "utf8");
const BLOCK = 128; // the render quantum every browser uses

/** Load the worklet at a context rate; returns a processor and the frames it posts. */
function load(sampleRate) {
  const posted = [];
  let Processor = null;
  const sandbox = {
    sampleRate,
    AudioWorkletProcessor: class { constructor() { this.port = { postMessage: (m) => posted.push(m) }; } },
    registerProcessor: (name, cls) => { assert.equal(name, "hcg-capture"); Processor = cls; },
    Float32Array, Math,
  };
  vm.runInNewContext(SOURCE, sandbox);
  return { node: new Processor(), posted };
}

/** Feed `seconds` of a sine through the processor in render quanta. */
function feed(node, sampleRate, hz, seconds) {
  const total = Math.round(sampleRate * seconds);
  for (let at = 0; at < total; at += BLOCK) {
    const block = new Float32Array(BLOCK);
    for (let i = 0; i < BLOCK; i++) block[i] = Math.sin((2 * Math.PI * hz * (at + i)) / sampleRate);
    assert.equal(node.process([[block]]), true);
  }
}

/** Frequency from zero crossings. */
function frequency(samples, rate) {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  return crossings / (samples.length / rate);
}

for (const rate of [48000, 44100]) {
  test(`${rate} Hz input comes out as 320-sample frames at 16 kHz`, () => {
    const { node, posted } = load(rate);
    feed(node, rate, 440, 2);
    assert.ok(posted.every((f) => f.length === 320));
    // 2 s at 16 kHz is 100 frames; the last partial frame waits for more audio.
    assert.ok(posted.length >= 99 && posted.length <= 100, `${posted.length} frames`);
    const all = new Float32Array(posted.length * 320);
    posted.forEach((f, i) => all.set(f, i * 320));
    const hz = frequency(all, 16000);
    assert.ok(Math.abs(hz - 440) / 440 <= 0.02, `440 Hz came out as ${hz.toFixed(1)} Hz`);
    assert.ok(all.every((x) => x >= -1.0001 && x <= 1.0001), "interpolation stays within the input's range");
  });
}

test("no input (a disconnected mic) keeps the processor alive and posts nothing", () => {
  const { node, posted } = load(48000);
  assert.equal(node.process([[]]), true);
  assert.equal(node.process([]), true);
  assert.equal(posted.length, 0);
});
