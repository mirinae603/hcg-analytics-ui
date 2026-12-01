// The microphone for the AI chat's hands-free conversation: it opens the mic and feeds
// 20 ms, 16 kHz frames to the caller (the voice-activity detector) until close().
//
//   mic -> 7 kHz low-pass -> "hcg-capture" worklet (resamples to 16 kHz) -> silent gain -> speakers
//
// The AudioContext is the caller's: it has to be created and resumed inside the Talk tap
// itself, before any await, or Safari keeps it suspended. close() closes it.
//
// The worklet is a plain file in public/ (an AudioWorklet is loaded by URL, not bundled).
// Its URL carries a version so a browser that cached an older one picks up a new deploy;
// bump WORKLET_VERSION whenever public/voice/capture-worklet.js changes.
import { VOICE_LIMITS } from "./conversation";

const WORKLET_VERSION = 1;
export const WORKLET_URL = `/voice/capture-worklet.js?v=${WORKLET_VERSION}`;
/** The name capture-worklet.js registers its processor under. */
const WORKLET_NAME = "hcg-capture";
/** Above the 8 kHz limit of 16 kHz audio nothing can be kept; cut it before resampling. */
const LOWPASS_HZ = 7000;

/** The conversation ended while the mic was opening; the mic was closed again at once. */
export class StaleMic extends Error {
  constructor() { super("The conversation ended before the microphone opened."); this.name = "StaleMic"; }
}

/** The capture worklet would not load (an old browser, or the file is missing). */
export class WorkletError extends Error {
  constructor() { super("Voice conversation couldn't start in this browser."); this.name = "WorkletError"; }
}

export type MicHandle = { close(): void };

export async function openMic(ctx: AudioContext, { onFrame, onTrackEnded, isCurrent }: {
  /** Each 320-sample frame, in order. */
  onFrame: (frame: Float32Array) => void;
  /** The mic went away (unplugged, or the permission was withdrawn). */
  onTrackEnded: () => void;
  /** Whether the conversation that asked for the mic still wants it (it has not ended). */
  isCurrent: () => boolean;
}): Promise<MicHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: VOICE_LIMITS.AGC },
  });
  const stopTracks = () => stream.getTracks().forEach((t) => t.stop());
  // The permission prompt can outlast the conversation (End, or the page hidden meanwhile).
  if (!isCurrent()) { stopTracks(); throw new StaleMic(); }

  try {
    await ctx.audioWorklet.addModule(WORKLET_URL);
  } catch {
    stopTracks();
    throw new WorkletError();
  }
  if (!isCurrent()) { stopTracks(); throw new StaleMic(); }

  let source: MediaStreamAudioSourceNode, lowpass: BiquadFilterNode, capture: AudioWorkletNode, mute: GainNode;
  try {
    source = ctx.createMediaStreamSource(stream);
    lowpass = new BiquadFilterNode(ctx, { type: "lowpass", frequency: LOWPASS_HZ, Q: 0.707 });
    capture = new AudioWorkletNode(ctx, WORKLET_NAME, { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    // A worklet only runs while connected to the output; at zero gain nothing is heard.
    mute = new GainNode(ctx, { gain: 0 });
    source.connect(lowpass).connect(capture).connect(mute).connect(ctx.destination);
  } catch {
    // The context was closed meanwhile (the conversation ended), or a node is missing in this
    // browser: either way nobody will close this mic, so its tracks stop here.
    stopTracks();
    throw isCurrent() ? new WorkletError() : new StaleMic();
  }
  capture.port.onmessage = (ev: MessageEvent<Float32Array>) => onFrame(ev.data);

  const tracks = stream.getAudioTracks();
  tracks.forEach((t) => t.addEventListener("ended", onTrackEnded));

  let closed = false;
  return {
    close() {
      if (closed) return;
      closed = true;
      capture.port.onmessage = null;
      tracks.forEach((t) => t.removeEventListener("ended", onTrackEnded));
      for (const n of [source, lowpass, capture, mute]) { try { n.disconnect(); } catch { /* already apart */ } }
      stopTracks();
      if (ctx.state !== "closed") void ctx.close().catch(() => { /* already closing */ });
    },
  };
}
