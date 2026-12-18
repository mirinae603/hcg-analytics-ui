// The AudioContext a hands-free conversation plays and records through. It has to be made
// and resumed inside the Talk tap itself, before any await, or Safari keeps it suspended;
// so useTalk makes it here, in the tap, and hands it to whichever conversation starts (the
// live one, or the standard one, also when the live one falls back to it after the tap).

/** A new AudioContext, unlocked for the page; null when this browser will not make one. */
export function unlockAudio(): AudioContext | null {
  try {
    // No sampleRate: Firefox refuses to connect a mic to a context at another rate.
    const ctx = new AudioContext();
    // Refused only when the browser wants another tap; the conversation watches the
    // context's state and shows the note that asks for one.
    void ctx.resume().catch(() => { /* reported by the context's statechange */ });
    // One silent frame, played inside the tap, keeps Safari from muting the replies later.
    const blank = ctx.createBufferSource();
    blank.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    blank.connect(ctx.destination);
    blank.start();
    return ctx;
  } catch {
    return null;
  }
}

/** Whether the browser has paused the conversation's audio ("suspended", or iOS's
 *  "interrupted"); a closed context belongs to a conversation that has ended. */
export const ctxPaused = (ctx: AudioContext | null) => !!ctx && ctx.state !== "running" && ctx.state !== "closed";
