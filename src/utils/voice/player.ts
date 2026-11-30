// Plays the assistant's sounds in the hands-free conversation: the chime, the fixed phrases
// ("Sorry, I didn't catch that.") and each spoken reply, through the conversation's own
// AudioContext, which was unlocked by the Talk tap (an <audio> element started later would
// be blocked by autoplay rules).
//
// One clip plays at a time with room for one more behind it: a reply that is ready while
// the chime is still playing waits for it to finish instead of playing over it.
// stop() silences both. `onStart` says when a clip can first be heard, which for a reply
// queued behind the chime is when the chime ends, not when its bytes arrived, and on a
// context the browser has paused is when the context runs again, not when the clip started.
//
// A clip also ends on a watchdog, its own length plus a little: a browser that pauses the
// AudioContext (iOS Safari when the mic opens, or another app taking the audio) never
// fires `onended`, and the conversation would otherwise wait on it for good. A clip started
// on a paused context plays from its beginning once the context runs, so the watchdog is
// armed afresh then; a context that never runs again ends it on the first one.

type AudioSessionNav = Navigator & { audioSession?: { type: string } };

export type Player = {
  /** Resolves when the clip has finished, been stopped or been replaced in the queue;
   *  rejects when the bytes are not audio the browser can decode. `onStart` runs once, as
   *  the clip can first be heard: as it starts on a running context, or when a paused
   *  context runs again while the clip is still playing. Never for a clip stopped, replaced
   *  or ended by the watchdog before then. */
  play(src: ArrayBuffer | AudioBuffer, tag: string, onStart?: () => void): Promise<void>;
  stop(): void;
  /** Whether a clip with this tag is playing now. */
  playing(tag: string): boolean;
};

type Clip = { tag: string; buffer: AudioBuffer; done: () => void; onStart?: () => void };

/** How long past its own length a clip may run before the watchdog ends it. */
export const PLAYBACK_GRACE_MS = 1500;

type Playing = Clip & {
  node: AudioBufferSourceNode;
  watchdog: ReturnType<typeof setTimeout>;
  /** Stops waiting for a paused context to run again; nothing when it was running. */
  unwatch: () => void;
};

export function createPlayer(ctx: AudioContext): Player {
  let current: Playing | null = null;
  let queued: Clip | null = null;
  /** Bumped by stop(), so a clip still decoding when Stop was pressed never starts. */
  let generation = 0;

  // Safari routes audio for a page that holds the mic as a call unless told it plays and
  // records together; best effort, and only where the browser offers it.
  const session = (type: "play-and-record" | "auto") => {
    try {
      const s = (navigator as AudioSessionNav).audioSession;
      if (s) s.type = type;
    } catch { /* not supported */ }
  };

  function start(clip: Clip) {
    const node = ctx.createBufferSource();
    node.buffer = clip.buffer;
    node.connect(ctx.destination);
    // A source started on a paused ("suspended", or iOS "interrupted") context makes no
    // sound until the context runs again.
    const audible = () => ctx.state === "running";
    let resumed: (() => void) | null = null;
    const unwatch = () => {
      if (resumed) ctx.removeEventListener("statechange", resumed);
      resumed = null;
    };
    const arm = () => setTimeout(() => finished(true), clip.buffer.duration * 1000 + PLAYBACK_GRACE_MS);
    const finished = (stalled: boolean) => {
      if (current?.node !== node) return;
      clearTimeout(current.watchdog);
      current.unwatch();
      current = null;
      node.onended = null;
      // Silence a stalled clip, which a context that resumes later would otherwise play.
      if (stalled) {
        try { node.stop(); } catch { /* already ended */ }
      }
      clip.done();
      const next = queued;
      queued = null;
      if (next) start(next);
      else session("auto");
    };
    node.onended = () => finished(false);
    const playing: Playing = { ...clip, node, watchdog: arm(), unwatch };
    current = playing;
    session("play-and-record");
    node.start();
    if (audible()) {
      clip.onStart?.();
      return;
    }
    resumed = () => {
      if (current !== playing || !audible()) return;
      unwatch();
      // It plays from its beginning now: its whole length from here, not from start().
      clearTimeout(playing.watchdog);
      playing.watchdog = arm();
      clip.onStart?.();
    };
    ctx.addEventListener("statechange", resumed);
  }

  return {
    async play(src, tag, onStart) {
      const gen = generation;
      const buffer = src instanceof ArrayBuffer ? await ctx.decodeAudioData(src) : src;
      if (gen !== generation) return;
      await new Promise<void>((done) => {
        const clip = { tag, buffer, done, onStart };
        if (!current) { start(clip); return; }
        queued?.done();
        queued = clip;
      });
    },
    stop() {
      generation++;
      const q = queued;
      queued = null;
      q?.done();
      const c = current;
      current = null;
      if (c) {
        clearTimeout(c.watchdog);
        c.unwatch();
        c.node.onended = null;
        try { c.node.stop(); } catch { /* never started */ }
        c.done();
      }
      session("auto");
    },
    playing: (tag) => current?.tag === tag,
  };
}
