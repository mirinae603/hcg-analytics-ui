// AudioWorklet processor "hcg-capture" for the AI chat's hands-free conversation
// (src/utils/voice/micCapture.ts loads it). It turns the microphone into 20 ms frames of
// 16 kHz mono audio, the rate the speech-to-text service reads and the voice-activity
// detector (src/utils/voice/vad.ts) is tuned for, and posts each frame to the page.
//
// Served as a plain file from public/ because an AudioWorklet module is loaded by URL and
// runs in its own scope: it cannot be bundled with the page. Nothing is kept here; each
// frame is handed over (transferred, not copied) as soon as it is full.
//
// Resampling is linear interpolation. That is enough for speech because the page puts a
// 7 kHz low-pass filter in front of this node, so nothing above the new 8 kHz Nyquist
// limit is left to fold back into the speech band.

const TARGET_RATE = 16000;
/** 20 ms at 16 kHz. */
const FRAME_SAMPLES = 320;

class HcgCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    // `sampleRate` is the AudioContext's own rate (44.1 or 48 kHz on most devices): the
    // page never asks for a rate, because Firefox refuses to connect a microphone to a
    // context running at a different one.
    this.step = sampleRate / TARGET_RATE;
    // Where the next output sample falls, in input samples from the start of the current
    // block. It carries across blocks so the output never jumps; -1 means "between the
    // previous block's last sample and this block's first".
    this.pos = 0;
    this.last = 0;
    this.frame = new Float32Array(FRAME_SAMPLES);
    this.filled = 0;
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input || !input.length) return true;
    const n = input.length;
    let t = this.pos;
    while (t < n - 1) {
      const i = Math.floor(t);
      const f = t - i;
      const a = i < 0 ? this.last : input[i];
      const b = input[i + 1];
      this.frame[this.filled++] = a + (b - a) * f;
      if (this.filled === FRAME_SAMPLES) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(FRAME_SAMPLES);
        this.filled = 0;
      }
      t += this.step;
    }
    this.pos = t - n;
    this.last = input[n - 1];
    return true;
  }
}

registerProcessor("hcg-capture", HcgCapture);
