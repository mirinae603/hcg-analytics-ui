// The soft chime the hands-free conversation plays the moment a question is heard, so the
// user knows it was taken while the answer is worked out in silence. It is made here, as
// samples, rather than fetched: it costs no request, is ready the instant the conversation
// starts, and plays with spoken replies off too.
//
// A bell-like tone: a short raised-cosine rise, then an exponential fade, with a fifth
// above for colour, and a last linear fade to exactly zero so it never ends on a click.
// Quiet on purpose (PEAK 0.08, about -22 dBFS): a cue under speech, not an alert. The
// detector is paused while it plays and for the echo guard after (conversation.ts), and
// the mic's echo cancellation removes what is left. Pure, so it is tested under Node
// (tests/voice/chime.test.mjs).

export const CHIME = {
  /** The tone (A5) and a fifth above it, quieter, for a bell-like colour. */
  FREQ_HZ: 880,
  OVERTONE_HZ: 1320,
  OVERTONE_GAIN: 0.3,
  /** The rise from silence; short enough to sound like a tap, long enough not to click. */
  ATTACK_MS: 10,
  /** How fast it fades after the rise: to about a third every 60 ms. */
  DECAY_TAU_MS: 60,
  DURATION_MS: 220,
  /** The last stretch is faded linearly to zero, so the cut-off is silent. */
  TAIL_FADE_MS: 30,
  /** The loudest sample (full scale is 1). Tune by ear. */
  PEAK: 0.08,
} as const;

/** The chime as mono samples at the given rate (the AudioContext's own, so it is not
 *  resampled). The same rate always gives the same samples. */
export function chimeSamples(sampleRate: number): Float32Array<ArrayBuffer> {
  const n = Math.round((CHIME.DURATION_MS / 1000) * sampleRate);
  const raw = new Float64Array(n);
  const attack = CHIME.ATTACK_MS / 1000;
  const tau = CHIME.DECAY_TAU_MS / 1000;
  const fadeLen = Math.min(n, Math.round((CHIME.TAIL_FADE_MS / 1000) * sampleRate));
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = t < attack ? 0.5 - 0.5 * Math.cos((Math.PI * t) / attack) : Math.exp(-(t - attack) / tau);
    // From 1 at the start of the tail down to 0 on the last sample, which is set to a plain
    // zero (a falling tone times zero would be -0).
    const fromEnd = n - 1 - i;
    const tail = fromEnd >= fadeLen ? 1 : fadeLen > 1 ? fromEnd / (fadeLen - 1) : 0;
    const v = tail === 0 ? 0 : env * tail * (Math.sin(2 * Math.PI * CHIME.FREQ_HZ * t)
      + CHIME.OVERTONE_GAIN * Math.sin(2 * Math.PI * CHIME.OVERTONE_HZ * t));
    raw[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  const out = new Float32Array(n);
  const scale = peak > 0 ? CHIME.PEAK / peak : 0;
  for (let i = 0; i < n; i++) out[i] = raw[i] * scale;
  return out;
}
