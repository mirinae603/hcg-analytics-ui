// The live conversation's raw audio (src/utils/voice/pcm.ts): 16-bit little-endian PCM both
// ways, the 100 ms pieces the microphone goes up in, and the level meter.
// Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { floatToPcm16, meterLevel, pcm16ToFloat, LIVE_INPUT_RATE, LIVE_OUTPUT_RATE, PcmChunker } from "../../src/utils/voice/pcm.ts";

test("the rates are the protocol's: 16 kHz up, 24 kHz down", () => {
  assert.equal(LIVE_INPUT_RATE, 16000);
  assert.equal(LIVE_OUTPUT_RATE, 24000);
});

test("samples become little-endian 16-bit PCM, full scale both ways, clipped beyond it", () => {
  const bytes = floatToPcm16(new Float32Array([0, 1, -1, 0.5, 2, -3, NaN]));
  assert.equal(bytes.byteLength, 14);
  const v = new DataView(bytes);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((i) => v.getInt16(i * 2, true)), [0, 32767, -32768, 16384, 32767, -32768, 0]);
  // Little-endian: the low byte first.
  assert.equal(new Uint8Array(bytes)[2], 0xff);
  assert.equal(new Uint8Array(bytes)[3], 0x7f);
});

test("PCM reads back as the samples it was made from, to within one step", () => {
  const src = new Float32Array([0, 0.25, -0.25, 0.999, -0.999, 1, -1]);
  const back = pcm16ToFloat(floatToPcm16(src));
  assert.equal(back.length, src.length);
  src.forEach((x, i) => assert.ok(Math.abs(back[i] - x) <= 1 / 32767, `${x} -> ${back[i]}`));
  assert.equal(back[5], 1);
  assert.equal(back[6], -1);
});

test("a stray last byte is not a sample", () => {
  const bytes = new Uint8Array([0x00, 0x40, 0x7f]).buffer;
  const out = pcm16ToFloat(bytes);
  assert.equal(out.length, 1);
  assert.equal(out[0], Math.fround(0x4000 / 32767));
});

test("the chunker turns 20 ms frames into 100 ms pieces, in order, with nothing lost", () => {
  const c = new PcmChunker(1600);
  const pieces = [];
  for (let f = 0; f < 12; f++) {
    const frame = new Float32Array(320).map((_, i) => f * 320 + i);
    pieces.push(...c.push(frame));
  }
  assert.equal(pieces.length, 2, "12 frames is 2 whole pieces and 2 frames over");
  assert.equal(pieces[0].length, 1600);
  assert.equal(pieces[0][0], 0);
  assert.equal(pieces[1][0], 1600);
  assert.equal(pieces[1][1599], 3199);
  assert.notEqual(pieces[0].buffer, pieces[1].buffer, "each piece is its own array");
});

test("a frame that spans two pieces fills one and starts the next", () => {
  const c = new PcmChunker(4);
  assert.deepEqual(c.push(new Float32Array([1, 2, 3])), []);
  const out = c.push(new Float32Array([4, 5, 6, 7, 8, 9, 10]));
  assert.deepEqual(out.map((p) => [...p]), [[1, 2, 3, 4], [5, 6, 7, 8]]);
  assert.deepEqual(c.push(new Float32Array([11, 12])).map((p) => [...p]), [[9, 10, 11, 12]]);
});

test("reset drops a half-gathered piece, so sending resumes on a fresh one", () => {
  const c = new PcmChunker(4);
  c.push(new Float32Array([1, 2, 3]));
  c.reset();
  assert.deepEqual(c.push(new Float32Array([5, 6, 7, 8])).map((p) => [...p]), [[5, 6, 7, 8]]);
  assert.throws(() => new PcmChunker(0), RangeError);
});

test("the meter is 0 in silence, full for a loud voice, and in between for a quiet one", () => {
  assert.equal(meterLevel(new Float32Array(320)), 0);
  assert.equal(meterLevel(new Float32Array(320).fill(0.5)), 1);
  const quiet = meterLevel(new Float32Array(320).fill(0.003)); // about -50 dBFS
  assert.ok(quiet > 0 && quiet < 0.5, String(quiet));
  assert.equal(meterLevel(new Float32Array(0)), 0);
});
