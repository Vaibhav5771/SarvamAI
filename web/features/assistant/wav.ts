/** Reads a WAV as it comes in off the network, in pieces cut anywhere. 16-bit mono is all Bulbul sends. */
export class WavStream {
  /** samples a second; 0 until the header has been read */
  rate = 0;
  private held = new Uint8Array(0);

  /** The samples that are whole so far. */
  push(piece: Uint8Array): Float32Array<ArrayBuffer> {
    const all = new Uint8Array(this.held.length + piece.length);
    all.set(this.held);
    all.set(piece, this.held.length);
    const view = new DataView(all.buffer);
    let at = 0;
    if (!this.rate) {
      const head = readHeader(view);
      if (!head) {
        this.held = all;
        return new Float32Array(0);
      }
      this.rate = head.rate;
      at = head.start;
    }
    const samples = new Float32Array((all.length - at) >> 1);
    for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(at + 2 * i, true) / 32768;
    this.held = all.slice(at + 2 * samples.length);
    return samples;
  }
}

/** Null while the header isn't all here. The sizes in it can't be trusted: a stream doesn't know its own length. */
function readHeader(view: DataView): { rate: number; start: number } | null {
  let rate = 0;
  for (let at = 12; at + 8 <= view.byteLength; ) {
    const name = view.getUint32(at);
    const size = view.getUint32(at + 4, true);
    if (name === 0x64617461) return { rate: rate || 22050, start: at + 8 }; // "data"
    if (name === 0x666d7420) {
      if (at + 16 > view.byteLength) return null;
      rate = view.getUint32(at + 12, true); // "fmt "
    }
    at += 8 + size + (size % 2);
  }
  return null;
}

/** A whole WAV that came as a stream, with the sizes its header couldn't know, so a player can tell its length. */
export function wholeWav(bytes: Uint8Array<ArrayBuffer>): { file: Blob; seconds: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const head = bytes.length > 12 ? readHeader(view) : null;
  if (!head) return null;
  const size = bytes.length - head.start;
  if (size < 2) return null;
  view.setUint32(4, bytes.length - 8, true);
  view.setUint32(head.start - 4, size, true);
  return { file: new Blob([bytes], { type: "audio/wav" }), seconds: size / 2 / head.rate };
}
