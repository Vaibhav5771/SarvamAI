/** Turns the microphone, at whatever rate it runs, into tenths of a second of 16 kHz 16-bit sound. */
class Pcm16 extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.at = 0;
    this.sum = 0;
    this.count = 0;
    this.out = new Int16Array(1600);
    this.filled = 0;
  }
  process([input]) {
    for (const s of input[0] ?? []) {
      this.sum += s;
      this.count++;
      if (++this.at < this.step) continue;
      this.at -= this.step;
      this.out[this.filled++] = Math.max(-1, Math.min(1, this.sum / this.count)) * 32767;
      this.sum = this.count = 0;
      if (this.filled === this.out.length) {
        this.port.postMessage(this.out.buffer, [this.out.buffer]);
        this.out = new Int16Array(1600);
        this.filled = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm16", Pcm16);
