import { loudness } from "./player";

export type Mic = { level: () => number; close: () => void };

/** Opens the microphone and hands over 100 ms of 16 kHz sound at a time. */
export async function openMic(ctx: AudioContext, onSound: (pcm: ArrayBuffer) => void, wanted: () => boolean): Promise<Mic | null> {
  await ctx.audioWorklet.addModule("/worklets/pcm16.js");
  // Echo cancelling is what lets the reader talk over the voice.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  const stop = () => stream.getTracks().forEach((t) => t.stop());
  if (!wanted()) {
    stop(); // they hung up while the browser was asking for permission
    return null;
  }
  const source = ctx.createMediaStreamSource(stream);
  const analyser = new AnalyserNode(ctx, { fftSize: 512 });
  const worklet = new AudioWorkletNode(ctx, "pcm16", { numberOfOutputs: 0 });
  worklet.port.onmessage = (e) => onSound(e.data as ArrayBuffer);
  source.connect(analyser);
  source.connect(worklet);
  return {
    level: loudness(analyser),
    close: () => {
      worklet.port.onmessage = null;
      source.disconnect();
      stop();
    },
  };
}
