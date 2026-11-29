// The dictation mic's rules (VoiceButton): which Esc cancels a recording, and what a screen
// reader is told as one starts and stops. Plain functions with no imports, so they are
// tested under Node (tests/voice/dictation.test.mjs).

/** Where the mic is: off, recording the question, or turning the clip into text. */
export type DictationState = "idle" | "recording" | "sending";

/** What the mic's status region says. Once per change of state, never per second: the
 *  running clock beside the mic is hidden from screen readers, which would otherwise read
 *  it out every time it ticks. */
export const DICTATION_STATUS = {
  recording: "Recording your question. Press Escape to cancel.",
  sending: "Recording stopped. Turning it into text.",
  cancelled: "Recording cancelled.",
} as const;

/** What the status region holds after the mic moves from `prev` to `next` (call it only on
 *  a change). Back to idle after turning a clip into text it goes quiet: the words land in
 *  the chat box, which takes the keyboard (and a reader names it), and a failure has the
 *  composer's alert row. */
export function dictationStatus(prev: DictationState, next: DictationState): string {
  if (next === "recording") return DICTATION_STATUS.recording;
  if (next === "sending") return DICTATION_STATUS.sending;
  return prev === "recording" ? DICTATION_STATUS.cancelled : "";
}

/** Whether an Esc cancels the recording. Not one something else already used: an open
 *  Export or conversation menu takes its Esc first, in the capture phase, and marks it used
 *  (chatLayout.bindMenuDismiss); the @ menu and a rename mark theirs on the way up. That Esc
 *  closes the menu only, and the next one cancels the recording. */
export function escCancelsDictation(e: { key: string; defaultPrevented: boolean }): boolean {
  return e.key === "Escape" && !e.defaultPrevented;
}
