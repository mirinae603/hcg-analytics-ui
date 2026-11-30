// Voice-activity detection for the AI chat's hands-free conversation: it notices when the
// user starts and stops speaking, so a question can be sent without anyone pressing a
// button. It reads the 20 ms, 16 kHz frames the capture worklet posts
// (public/voice/capture-worklet.js) and answers each with a level for the meter and, now
// and then, an event: "start", "end" (with the clip) or "misfire" (too short to be a question).
//
// It is an energy detector with two guards, not a neural model. The Silero model was
// weighed and left out of v1: about 17 MB on the first Talk, WebAssembly files copied into
// public/, and cross-origin isolation headers Static Web Apps does not send. A frame counts
// as voiced only when it is
//   - clearly louder than the room (a noise floor that follows the room slowly), and
//   - louder than a fixed minimum, so a silent room never "speaks", and
//   - mostly inside the speech band (about 250-4000 Hz), so beeps, hiss, a printer's
//     squeal and white-noise knocks do not start a question.
// Should field tests show false starts, a model can replace this behind the same interface.
//
// Pure: no browser APIs, so it is tested under Node (tests/voice/vad.test.mjs).

/** Every threshold in one place; createVad() takes overrides for any of them. */
export const VAD_DEFAULTS = {
  SAMPLE_RATE: 16000,
  FRAME_MS: 20,
  /** Hum and rumble below this are left out of the loudness. */
  HIGHPASS_HZ: 120,
  /** The speech band the share test measures. */
  BAND_LOW_HZ: 250,
  BAND_HIGH_HZ: 4000,
  /** Least share of a frame's energy that must sit in the speech band. */
  BAND_MIN: 0.45,
  /** The first 15 frames (300 ms) set the noise floor ... */
  CALIBRATION_FRAMES: 15,
  /** ... from their quietest fifth, so a user who talks straight after tapping Talk does
   *  not set the floor to their own voice. */
  CALIBRATION_PERCENTILE: 0.2,
  /** How fast the floor follows the room: quickly down, slowly up, so speech does not
   *  drag it up but a quieter room is picked up at once. */
  FLOOR_FALL: 0.2,
  FLOOR_RISE: 0.01,
  FLOOR_MIN_DB: -75,
  FLOOR_MAX_DB: -25,
  /** A voiced frame is this far above the floor ... */
  START_DB: 12,
  /** ... and a frame this far above it still counts as the user talking (a soft syllable). */
  KEEP_DB: 6,
  /** Never voiced below this, however quiet the room. */
  ABS_MIN_DB: -50,
  /** Voiced time needed inside START_WINDOW_MS to call it speech. */
  MIN_SPEECH_MS: 200,
  START_WINDOW_MS: 300,
  /** Audio kept from before the speech started, so the first syllable is not clipped. */
  PRE_ROLL_MS: 300,
  /** Quiet that ends a question. People pause around drug names; 1.1 s cut them in half. */
  END_SILENCE_MS: 1500,
  /** Of that trailing quiet, how much stays on the clip (silence invites the speech-to-text
   *  model to invent words). */
  TAIL_KEEP_MS: 300,
  MAX_UTTERANCE_MS: 30000,
  /** Less voiced time than this is a cough or a word, not a question: "misfire". */
  MIN_UTTERANCE_MS: 400,
  /** The meter's range above the floor. */
  LEVEL_RANGE_DB: 40,
};

export type VadOptions = typeof VAD_DEFAULTS;

export type VadOutput = {
  /** 0..1 for the level meter. */
  level: number;
  event?: "start" | "end" | "misfire";
  /** Why an "end" ended. */
  reason?: "silence" | "max";
  /** An "end"'s audio, frame by frame, pre-roll first. */
  clip?: Float32Array[];
};

export type Vad = {
  push(frame: Float32Array): VadOutput;
  /** Stop reading frames (the assistant is speaking, or the user is typing). */
  pause(): void;
  /** Read frames again. Keeps the noise floor; forgets any half-heard speech and the
   *  pre-roll, which would otherwise replay the tail of the assistant's own voice. */
  resume(): void;
  /** Start over, calibration included: a new conversation. */
  reset(): void;
  /** The noise floor in dBFS, or null while calibrating. */
  noiseFloor(): number | null;
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** One-pole filter coefficients at the frame's sample rate. */
const lowAlpha = (hz: number, rate: number) => {
  const dt = 1 / rate, rc = 1 / (2 * Math.PI * hz);
  return dt / (rc + dt);
};
const highAlpha = (hz: number, rate: number) => {
  const dt = 1 / rate, rc = 1 / (2 * Math.PI * hz);
  return rc / (rc + dt);
};

export function createVad(overrides: Partial<VadOptions> = {}): Vad {
  const o: VadOptions = { ...VAD_DEFAULTS, ...overrides };
  const ms = (n: number) => Math.round(n / o.FRAME_MS);
  const windowFrames = ms(o.START_WINDOW_MS);
  const speechFrames = ms(o.MIN_SPEECH_MS);
  const preRollFrames = ms(o.PRE_ROLL_MS);
  const endFrames = ms(o.END_SILENCE_MS);
  const tailFrames = ms(o.TAIL_KEEP_MS);
  const maxFrames = ms(o.MAX_UTTERANCE_MS);
  const minVoicedFrames = ms(o.MIN_UTTERANCE_MS);

  const hpA = highAlpha(o.HIGHPASS_HZ, o.SAMPLE_RATE);
  const bandHpA = highAlpha(o.BAND_LOW_HZ, o.SAMPLE_RATE);
  const bandLpA = lowAlpha(o.BAND_HIGH_HZ, o.SAMPLE_RATE);

  // Filter memory, carried from frame to frame.
  let hpX = 0, hpY = 0, bhX = 0, bhY = 0, blY = 0;

  let paused = false;
  let floor: number | null = null;
  let calibration: { frame: Float32Array; db: number; share: number }[] = [];
  /** The last START_WINDOW_MS + PRE_ROLL_MS of frames while waiting for speech. */
  let ring: { frame: Float32Array; voiced: boolean }[] = [];
  let inSpeech = false;
  let clip: Float32Array[] = [];
  let voicedCount = 0;
  let quietRun = 0;

  function clearSpeech() {
    ring = [];
    inSpeech = false;
    clip = [];
    voicedCount = 0;
    quietRun = 0;
  }

  /** Loudness (dBFS, hum removed) and the speech band's share of it. */
  function measure(frame: Float32Array): { db: number; share: number } {
    let all = 0, band = 0;
    for (let i = 0; i < frame.length; i++) {
      const x = frame[i];
      hpY = hpA * (hpY + x - hpX);
      hpX = x;
      bhY = bandHpA * (bhY + hpY - bhX);
      bhX = hpY;
      blY += bandLpA * (bhY - blY);
      all += hpY * hpY;
      band += blY * blY;
    }
    const mean = all / (frame.length || 1);
    return { db: 10 * Math.log10(mean + 1e-10), share: all > 0 ? band / all : 0 };
  }

  function level(db: number): number {
    return floor == null ? 0 : clamp((db - floor) / o.LEVEL_RANGE_DB, 0, 1);
  }

  /** The detector proper, for one measured frame, once the floor is known. */
  function detect(frame: Float32Array, db: number, share: number): VadOutput {
    const f = floor as number;
    const voiced = db > f + o.START_DB && db > o.ABS_MIN_DB && share >= o.BAND_MIN;
    const keep = db > f + o.KEEP_DB;
    const out: VadOutput = { level: level(db) };

    if (!inSpeech) {
      // The floor follows the room only between questions.
      const a = db < f ? o.FLOOR_FALL : o.FLOOR_RISE;
      floor = clamp(f + a * (db - f), o.FLOOR_MIN_DB, o.FLOOR_MAX_DB);
      ring.push({ frame, voiced });
      if (ring.length > windowFrames + preRollFrames) ring.shift();
      const recent = ring.slice(-windowFrames);
      const voicedRecent = recent.filter((r) => r.voiced).length;
      if (voicedRecent >= speechFrames) {
        // The clip starts PRE_ROLL_MS before the first voiced frame of the window.
        const firstVoiced = ring.length - recent.length + recent.findIndex((r) => r.voiced);
        clip = ring.slice(Math.max(0, firstVoiced - preRollFrames)).map((r) => r.frame);
        voicedCount = voicedRecent;
        quietRun = 0;
        inSpeech = true;
        ring = [];
        out.event = "start";
      }
      return out;
    }

    clip.push(frame);
    if (voiced) voicedCount++;
    quietRun = keep ? 0 : quietRun + 1;
    const reason = quietRun >= endFrames ? "silence" : clip.length >= maxFrames ? "max" : null;
    if (reason) {
      const question = voicedCount >= minVoicedFrames;
      // Of the closing quiet, only the last TAIL_KEEP_MS goes with the clip.
      const heard = reason === "silence" ? clip.slice(0, clip.length - quietRun + tailFrames) : clip;
      clearSpeech();
      if (question) { out.event = "end"; out.reason = reason; out.clip = heard; }
      else out.event = "misfire";
    }
    return out;
  }

  return {
    push(frame) {
      if (paused) return { level: 0 };
      const { db, share } = measure(frame);
      if (floor != null) return detect(frame, db, share);

      calibration.push({ frame, db, share });
      if (calibration.length < o.CALIBRATION_FRAMES) return { level: 0 };
      const sorted = calibration.map((c) => c.db).sort((a, b) => a - b);
      const at = Math.min(sorted.length - 1, Math.floor(sorted.length * o.CALIBRATION_PERCENTILE));
      floor = clamp(sorted[at], o.FLOOR_MIN_DB, o.FLOOR_MAX_DB);
      // Replay the calibration frames through the detector, so speech that began while
      // the floor was being measured is still caught, its first syllable included.
      const frames = calibration;
      calibration = [];
      let out: VadOutput = { level: 0 };
      for (const c of frames) {
        const r = detect(c.frame, c.db, c.share);
        if (r.event && !out.event) out = r;
        else out = { ...out, level: r.level };
      }
      return out;
    },
    pause() {
      paused = true;
      clearSpeech();
    },
    resume() {
      paused = false;
      clearSpeech();
    },
    reset() {
      paused = false;
      floor = null;
      calibration = [];
      hpX = hpY = bhX = bhY = blY = 0;
      clearSpeech();
    },
    noiseFloor: () => floor,
  };
}
