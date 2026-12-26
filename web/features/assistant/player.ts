import { WavStream } from "./wav";

/** How loud it is right now, 0 to 1, as the ear would have it. */
export function loudness(analyser: AnalyserNode): () => number {
  const wave = new Float32Array(analyser.fftSize);
  return () => {
    analyser.getFloatTimeDomainData(wave);
    let sum = 0;
    for (const s of wave) sum += s * s;
    return Math.min(1, Math.sqrt(sum / wave.length) * 4.5);
  };
}

const LEAD = 0.06; // seconds kept in hand, so a late piece leaves no gap

/** Smriti's voice: plays sound while it is still arriving. */
export class Player {
  private gain: GainNode;
  private playing = new Set<AudioBufferSourceNode>();
  private halt: (() => void) | null = null;
  readonly level: () => number;

  constructor(private ctx: AudioContext) {
    const analyser = new AnalyserNode(ctx, { fftSize: 512, smoothingTimeConstant: 0.6 });
    this.gain = new GainNode(ctx);
    this.gain.connect(analyser).connect(ctx.destination);
    this.level = loudness(analyser);
  }

  /** Ends when the last of it has been heard, or at once on stop(). */
  async play(body: ReadableStream<Uint8Array>): Promise<void> {
    this.stop();
    const reader = body.getReader();
    const halted = new Promise<"halted">((resolve) => {
      this.halt = () => {
        resolve("halted");
        void reader.cancel().catch(() => {});
      };
    });
    const wav = new WavStream();
    let next = 0;
    for (;;) {
      const piece = await Promise.race([reader.read(), halted]);
      if (piece === "halted") return;
      if (piece.done) break;
      const samples = wav.push(piece.value);
      if (!samples.length) continue;
      const buffer = this.ctx.createBuffer(1, samples.length, wav.rate);
      buffer.copyToChannel(samples, 0);
      const source = new AudioBufferSourceNode(this.ctx, { buffer });
      source.connect(this.gain);
      this.playing.add(source);
      source.onended = () => this.playing.delete(source);
      next = Math.max(next, this.ctx.currentTime + LEAD);
      source.start(next);
      next += buffer.duration;
    }
    const left = (next - this.ctx.currentTime) * 1000;
    if (left > 0) await Promise.race([new Promise((r) => setTimeout(r, left)), halted]);
  }

  stop() {
    this.halt?.();
    this.halt = null;
    for (const s of this.playing) s.stop();
    this.playing.clear();
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.value = 1;
  }

  /** Down while the reader may be speaking, and up again. */
  duck(down: boolean) {
    this.gain.gain.setTargetAtTime(down ? 0.25 : 1, this.ctx.currentTime, down ? 0.04 : 0.15);
  }
}
