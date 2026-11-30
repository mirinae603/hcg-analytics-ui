// A spoken question as a WAV file: 16-bit PCM, mono, with the standard 44-byte header.
// The hands-free conversation posts it as audio/wav to POST /ai/transcribe, which takes
// WAV up to 4 MB; a 30-second question at 16 kHz is under 1 MB.
//
// Pure: tested under Node (tests/voice/wav.test.mjs).

export const WAV_HEADER_BYTES = 44;

/** Frames of float samples (-1..1) as one WAV file; samples outside that range are clamped. */
export function encodeWav(frames: Float32Array[], sampleRate = 16000): Uint8Array<ArrayBuffer> {
  const samples = frames.reduce((n, f) => n + f.length, 0);
  const dataBytes = samples * 2;
  const buf = new ArrayBuffer(WAV_HEADER_BYTES + dataBytes);
  const v = new DataView(buf);
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };

  text(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);              // size of the fmt chunk
  v.setUint16(20, 1, true);               // PCM
  v.setUint16(22, 1, true);               // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);  // bytes per second
  v.setUint16(32, 2, true);               // bytes per sample frame
  v.setUint16(34, 16, true);              // bits per sample
  text(36, "data");
  v.setUint32(40, dataBytes, true);

  let at = WAV_HEADER_BYTES;
  for (const f of frames) {
    for (let i = 0; i < f.length; i++) {
      const s = Math.max(-1, Math.min(1, f[i] || 0));
      v.setInt16(at, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      at += 2;
    }
  }
  return new Uint8Array(buf);
}
