// The dictation mic's rules (src/utils/voice/dictation.ts): what a screen reader is told as
// a recording starts and stops, and which Esc cancels it. Run: npm run test:voice
import test from "node:test";
import assert from "node:assert/strict";
import { DICTATION_STATUS, dictationStatus, escCancelsDictation } from "../../src/utils/voice/dictation.ts";

/** Walk the mic through `states`, as VoiceButton does (a new status only on a change, the
 *  clock ticking in between), and return every text the live region took on. */
function region(states) {
  let at = "idle";
  let text = "";
  const said = [];
  for (const next of states) {
    if (next === at) continue; // a tick of the clock: the region is left alone
    const t = dictationStatus(at, next);
    if (t !== text && t) said.push(t);
    text = t;
    at = next;
  }
  return said;
}

test("a recording is announced once as it starts and once as it stops, never per second", () => {
  const ticks = Array.from({ length: 60 }, () => "recording");
  assert.deepEqual(region([...ticks, "sending", "sending", "idle"]), [DICTATION_STATUS.recording, DICTATION_STATUS.sending]);
});

test("a cancelled recording says so", () => {
  assert.deepEqual(region(["recording", "recording", "idle"]), [DICTATION_STATUS.recording, DICTATION_STATUS.cancelled]);
  assert.equal(dictationStatus("recording", "idle"), DICTATION_STATUS.cancelled);
});

test("the region goes quiet once the words land in the box, and the next recording is read again", () => {
  assert.equal(dictationStatus("sending", "idle"), "");
  assert.deepEqual(region(["recording", "sending", "idle", "recording", "idle", "recording"]),
    [DICTATION_STATUS.recording, DICTATION_STATUS.sending, DICTATION_STATUS.recording, DICTATION_STATUS.cancelled, DICTATION_STATUS.recording]);
});

test("the start tells a screen reader how to cancel", () => {
  assert.match(DICTATION_STATUS.recording, /Escape/);
});

test("Esc cancels a recording only when nothing else used it", () => {
  assert.equal(escCancelsDictation({ key: "Escape", defaultPrevented: false }), true);
  assert.equal(escCancelsDictation({ key: "Escape", defaultPrevented: true }), false, "a menu closed with it");
  assert.equal(escCancelsDictation({ key: "Enter", defaultPrevented: false }), false);
});
