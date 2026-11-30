// The chime the conversation plays when a question is heard (src/utils/voice/chime.ts):
// its length at every common rate, a silent start and end (no click), its quiet peak, a
// sound that is over quickly, and the same samples every time. Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { CHIME, chimeSamples } from "../../src/utils/voice/chime.ts";

const RATES = [16_000, 44_100, 48_000];

test("the chime lasts its set length at each common rate", () => {
  for (const sr of RATES) {
    assert.equal(chimeSamples(sr).length, Math.round((CHIME.DURATION_MS / 1000) * sr), String(sr));
  }
  assert.equal(CHIME.DURATION_MS, 220);
});

test("it starts and ends on silence, so it never clicks", () => {
  for (const sr of RATES) {
    const s = chimeSamples(sr);
    assert.equal(s[0], 0, `first sample at ${sr}`);
    assert.equal(s[s.length - 1], 0, `last sample at ${sr}`);
  }
});

test("its loudest sample is the set peak, and none is louder", () => {
  for (const sr of RATES) {
    const s = chimeSamples(sr);
    let peak = 0;
    for (const v of s) peak = Math.max(peak, Math.abs(v));
    assert.ok(Math.abs(peak - CHIME.PEAK) < 1e-3, `peak ${peak} at ${sr}`);
    assert.ok(peak <= CHIME.PEAK + 1e-7, `over the peak at ${sr}`);
  }
  assert.ok(CHIME.PEAK < 0.1, "a quiet cue, about -22 dBFS");
});

test("it is over quickly: more than 90% of its energy is in the first 120 ms", () => {
  for (const sr of RATES) {
    const s = chimeSamples(sr);
    const cut = Math.round(0.12 * sr);
    let early = 0;
    let all = 0;
    for (let i = 0; i < s.length; i++) {
      all += s[i] * s[i];
      if (i < cut) early += s[i] * s[i];
    }
    assert.ok(early / all > 0.9, `${(early / all).toFixed(3)} at ${sr}`);
  }
});

test("the same rate always gives the same samples", () => {
  const a = chimeSamples(48_000);
  const b = chimeSamples(48_000);
  assert.notEqual(a, b, "a fresh array each time, so one buffer never shares another's");
  assert.deepEqual(a, b);
});
