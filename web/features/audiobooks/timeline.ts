/** A page read out, as one line of time made of clips. Only clips that were already fetched have a known length; the
    others are guessed from their letters, by the pace of the voice so far. */

export type Clip = { audio_url: string; chars: number; saved: boolean; /** known once it is here */ seconds?: number };

/** Letters a second, measured on each narrator, until a clip of this page tells better. */
const PACE: Record<string, number> = { "en-IN": 14.2, "hi-IN": 13, "mr-IN": 13 };

export function lengths(clips: Clip[], lang: string): number[] {
  const heard = clips.filter((c) => c.seconds);
  const pace = heard.length ? heard.reduce((n, c) => n + c.chars, 0) / heard.reduce((n, c) => n + c.seconds!, 0) : (PACE[lang] ?? 13);
  return clips.map((c) => c.seconds ?? c.chars / pace);
}

export const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
export const startOf = (list: number[], clip: number) => sum(list.slice(0, clip));

/** Which clip a moment falls in, and how far into it. */
export function locate(list: number[], at: number): { clip: number; offset: number } {
  let left = Math.max(0, at);
  for (let clip = 0; clip < list.length; clip++) {
    if (left < list[clip]) return { clip, offset: left };
    left -= list[clip];
  }
  const clip = Math.max(0, list.length - 1);
  return { clip, offset: Math.max(0, (list[clip] ?? 0) - 0.05) };
}

export const AHEAD = 12; // seconds before it is needed, the next clip is asked for, and not sooner: it costs money
export const isTime = (left: number, rate: number) => left / rate < AHEAD;

export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
}
