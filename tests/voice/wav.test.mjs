// The WAV encoder (src/utils/voice/wav.ts). Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { encodeWav, WAV_HEADER_BYTES } from "../../src/utils/voice/wav.ts";

const ascii = (b, at, n) => String.fromCharCode(...b.slice(at, at + n));

test("the header describes 16-bit mono PCM at the given rate", () => {
  const frames = [new Float32Array(320), new Float32Array(320)];
  const b = encodeWav(frames, 16000);
  const v = new DataView(b.buffer);
  assert.equal(WAV_HEADER_BYTES, 44);
  assert.equal(b.length, 44 + 2 * 640);
  assert.equal(ascii(b, 0, 4), "RIFF");
  assert.equal(v.getUint32(4, true), b.length - 8);
  assert.equal(ascii(b, 8, 4), "WAVE");
  assert.equal(ascii(b, 12, 4), "fmt ");
  assert.equal(v.getUint32(16, true), 16);
  assert.equal(v.getUint16(20, true), 1, "PCM");
  assert.equal(v.getUint16(22, true), 1, "mono");
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint32(28, true), 32000, "bytes per second");
  assert.equal(v.getUint16(32, true), 2);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(ascii(b, 36, 4), "data");
  assert.equal(v.getUint32(40, true), 1280);
});

test("samples are written in order and clamped to the 16-bit range", () => {
  const b = encodeWav([Float32Array.from([0, 0.5, -0.5]), Float32Array.from([1, -1, 3, -3, NaN])]);
  const v = new DataView(b.buffer);
  const s = (i) => v.getInt16(44 + 2 * i, true);
  assert.equal(b.length, 44 + 2 * 8);
  assert.equal(s(0), 0);
  assert.equal(s(1), Math.trunc(0.5 * 0x7fff));
  assert.equal(s(2), -0x4000);
  assert.equal(s(3), 32767);
  assert.equal(s(4), -32768);
  assert.equal(s(5), 32767, "above 1 is clamped");
  assert.equal(s(6), -32768, "below -1 is clamped");
  assert.equal(s(7), 0, "NaN is silence");
});

test("no frames is a valid, empty file", () => {
  const b = encodeWav([]);
  assert.equal(b.length, 44);
  assert.equal(new DataView(b.buffer).getUint32(40, true), 0);
});
