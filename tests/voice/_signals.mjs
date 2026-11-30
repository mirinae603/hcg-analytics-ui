// Test signals for the voice-activity detector: 16 kHz audio cut into the 20 ms frames
// the capture worklet posts. Deterministic (a seeded generator), so a failure repeats.

export const RATE = 16000;
export const FRAME = 320;

/** A small seeded generator (mulberry32), so every run hears the same "noise". */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const amp = (db) => Math.pow(10, db / 20);

/** White noise whose RMS is `db` dBFS. */
export function noise(seconds, db, rand = seeded(7)) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);
  const a = amp(db) * Math.sqrt(3); // uniform -1..1 has RMS 1/sqrt(3)
  for (let i = 0; i < n; i++) out[i] = (rand() * 2 - 1) * a;
  return out;
}

/** Noise shaped into the speech band (a resonance near 1 kHz), RMS rising linearly from
 *  `fromDb` to `toDb` dBFS. */
export function bandNoise(seconds, fromDb, toDb = fromDb, rand = seeded(11)) {
  const n = Math.round(seconds * RATE);
  const raw = new Float32Array(n);
  // A two-pole resonator at 1 kHz.
  const r = 0.97, w = (2 * Math.PI * 1000) / RATE;
  const b1 = 2 * r * Math.cos(w), b2 = -r * r;
  let y1 = 0, y2 = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const y = (rand() * 2 - 1) + b1 * y1 + b2 * y2;
    y2 = y1; y1 = y;
    raw[i] = y;
    sum += y * y;
  }
  const rms = Math.sqrt(sum / n) || 1;
  for (let i = 0; i < n; i++) {
    const db = fromDb + (toDb - fromDb) * (i / n);
    raw[i] = (raw[i] / rms) * amp(db);
  }
  return raw;
}

/** A voice-like sound: harmonics of a 140 Hz voice with formant-like weights, its loudness
 *  rising and falling four times a second like syllables. Peaks near `db` dBFS. */
export function speech(seconds, db = -25, f0 = 140) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);
  const g = (f, c, w) => Math.exp(-(((f - c) / w) ** 2));
  const parts = [];
  for (let k = 1; k * f0 < 3800; k++) {
    const f = k * f0;
    parts.push({ f, a: g(f, 500, 400) + 0.5 * g(f, 1500, 500) + 0.25 * g(f, 2500, 600) + 0.15, p: k * 1.7 });
  }
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let s = 0;
    for (const h of parts) s += h.a * Math.sin(2 * Math.PI * h.f * t + h.p);
    out[i] = s * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t));
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const scale = (amp(db) * Math.SQRT2) / (peak || 1);
  for (let i = 0; i < n; i++) out[i] *= scale;
  return out;
}

/** A pure tone at `db` dBFS RMS. */
export function tone(seconds, hz, db) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);
  const a = amp(db) * Math.SQRT2;
  for (let i = 0; i < n; i++) out[i] = a * Math.sin((2 * Math.PI * hz * i) / RATE);
  return out;
}

/** Signals one after another. */
export function concat(...parts) {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Float32Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** `a` with `b` added on top (b shorter or equal). */
export function mix(a, b, offset = 0) {
  const out = Float32Array.from(a);
  for (let i = 0; i < b.length && i + offset < out.length; i++) out[i + offset] += b[i];
  return out;
}

/** Cut into 20 ms frames (a trailing partial frame is dropped, as the worklet never sends one). */
export function frames(signal) {
  const out = [];
  for (let i = 0; i + FRAME <= signal.length; i += FRAME) out.push(signal.slice(i, i + FRAME));
  return out;
}

/** Feed every frame; returns the events with the time (seconds) each arrived at. */
export function run(vad, signal, t0 = 0) {
  const events = [];
  const levels = [];
  frames(signal).forEach((f, i) => {
    const out = vad.push(f);
    levels.push(out.level);
    if (out.event) events.push({ ...out, t: t0 + ((i + 1) * FRAME) / RATE });
  });
  return { events, levels };
}
