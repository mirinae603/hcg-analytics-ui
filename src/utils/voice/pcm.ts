// Raw audio for the live conversation (useLiveConversation): the microphone goes to the
// server as 16-bit little-endian PCM, mono, at 16 kHz, in 100 ms pieces; the assistant's
// voice comes back as the same encoding at 24 kHz. Plain functions over arrays, tested
// under Node (tests/voice/pcm.test.mjs).

/** The rate the microphone is sent at: the rate the capture worklet already makes. */
export const LIVE_INPUT_RATE = 16000;
/** The rate the assistant's voice arrives at. */
export const LIVE_OUTPUT_RATE = 24000;

/** The level meter's range: this quiet reads as nothing... */
const METER_FLOOR_DB = -60;
/** ...and this much louder fills it. */
const METER_RANGE_DB = 40;

const PCM16_MAX = 0x7fff;
const PCM16_MIN = 0x8000;

/** Samples in -1..1 as 16-bit little-endian PCM bytes; anything louder is clipped. */
export function floatToPcm16(samples: Float32Array): ArrayBuffer {
  const out = new ArrayBuffer(samples.length * 2);
  const view = new DataView(out);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] || 0));
    view.setInt16(i * 2, Math.round(s < 0 ? s * PCM16_MIN : s * PCM16_MAX), true);
  }
  return out;
}

/** 16-bit little-endian PCM bytes as samples in -1..1. A stray last byte is not a sample. */
export function pcm16ToFloat(bytes: ArrayBuffer): Float32Array<ArrayBuffer> {
  const view = new DataView(bytes);
  const out = new Float32Array(Math.floor(bytes.byteLength / 2));
  for (let i = 0; i < out.length; i++) {
    const v = view.getInt16(i * 2, true);
    out[i] = v < 0 ? v / PCM16_MIN : v / PCM16_MAX;
  }
  return out;
}

/** Gathers the capture worklet's 20 ms frames into pieces of a fixed size (100 ms at 16 kHz
 *  for the live conversation), so the server gets fewer, evenly sized messages. */
export class PcmChunker {
  private readonly size: number;
  private buf: Float32Array<ArrayBuffer>;
  private filled = 0;

  constructor(size: number) {
    if (!Number.isInteger(size) || size <= 0) throw new RangeError("A chunk holds at least one sample.");
    this.size = size;
    this.buf = new Float32Array(size);
  }

  /** Adds a frame; returns every piece it completed, oldest first (usually none or one). */
  push(frame: Float32Array): Float32Array<ArrayBuffer>[] {
    const done: Float32Array<ArrayBuffer>[] = [];
    let from = 0;
    while (from < frame.length) {
      const take = Math.min(this.size - this.filled, frame.length - from);
      this.buf.set(frame.subarray(from, from + take), this.filled);
      this.filled += take;
      from += take;
      if (this.filled === this.size) {
        done.push(this.buf);
        this.buf = new Float32Array(this.size);
        this.filled = 0;
      }
    }
    return done;
  }

  /** Forgets a partly filled piece (sending paused, so the next one starts afresh). */
  reset(): void {
    this.filled = 0;
  }
}

/** How loud a frame is, 0..1, for the level meter while the live conversation listens. */
export function meterLevel(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  const db = 10 * Math.log10(sum / (frame.length || 1) + 1e-10);
  return Math.max(0, Math.min(1, (db - METER_FLOOR_DB) / METER_RANGE_DB));
}
