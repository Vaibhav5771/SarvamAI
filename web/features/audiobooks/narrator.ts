import { wholeWav } from "../assistant/wav.ts";
import type { Part } from "./recordings.ts";
import { type Clip, isTime, lengths, locate, startOf, sum } from "./timeline.ts";
import { player } from "./unlock.ts";

export type Page = { page_no: number; n_pages: number; clips: Clip[]; prev: number | null; next: number | null; /** can be heard without anything new being made */ next_saved: boolean; /** the name of this part, when it is one of a whole recording: `page_no` and `n_pages` then count parts */ part?: string };
export type Trouble = "allowance" | "credit" | "off" | "lost";
export type Listening = {
  /** `loading`: the voice is on its way; `ended`: the page is read out */
  status: "idle" | "loading" | "playing" | "paused" | "ended" | "trouble";
  page: Page | null;
  at: number;
  total: number;
  trouble: Trouble | null;
};
export const SILENCE: Listening = { status: "idle", page: null, at: 0, total: 0, trouble: null };

type Fetch = (path: string, init?: RequestInit) => Promise<Response>;

class Refused extends Error {
  readonly trouble: Trouble;
  constructor(trouble: Trouble) {
    super(trouble);
    this.trouble = trouble;
  }
}

async function refusal(res: Response): Promise<Refused> {
  const why = (await res.json().catch(() => null)) as { detail?: string } | null;
  return new Refused(why?.detail === "allowance" ? "allowance" : res.status === 402 ? "credit" : res.status === 503 ? "off" : "lost");
}

const EARLY = 45; // seconds before the end of a part, the next one is fetched: archive.org can take several to begin
const isAway = (address: string) => address.startsWith("https://"); // a recording's; our own begin with /audio

/** Reads one page out at a time and never goes on to the next by itself: every new page costs money, so the listener
    is asked. A clip is fetched, and so made, shortly before it is needed. Not React: the page only draws what it is told. */
export class Narrator {
  private audio: HTMLAudioElement | null = null;
  private view = SILENCE;
  private sounds = new Map<string, Promise<string>>();
  private files: string[] = [];
  private clip = 0;
  private wants = false; // sound, as soon as there is some
  private visit = 0; // counts what was asked for, so what comes late can't play
  private asked: { book: number; page: number; lang: string; /** of a recording */ parts?: () => Promise<Part[]> } | null = null;
  private after: string | null = null; // the address of the next part, until it is on its way
  private refused: Clip | null = null; // not to be had ahead of time: it is asked for once more when its turn comes
  private early: HTMLAudioElement | null = null; // it goes into the browser's cache through this one, and is never heard from it
  private rate = 1;
  private volume = 1;

  private fetch: Fetch;
  private onChange: (view: Listening) => void;

  constructor(fetch: Fetch, onChange: (view: Listening) => void) {
    this.fetch = fetch;
    this.onChange = onChange;
  }

  /** The way to the server, when it changes. */
  reach(fetch: Fetch) {
    this.fetch = fetch;
  }

  private tell(change: Partial<Listening>) {
    this.view = { ...this.view, ...change };
    this.onChange(this.view);
  }
  private get times() {
    return lengths(this.view.page?.clips ?? [], this.asked?.lang ?? "");
  }

  /** What was asked for last, also while it is on its way. */
  get reading() {
    return this.asked && { page: this.asked.page, lang: this.asked.lang, recorded: !!this.asked.parts };
  }

  /** Called from a tap, so the browser lets it sound later, once the voice is here. */
  private wake() {
    if (this.audio) return this.audio;
    const a = (this.audio = player());
    a.preload = "auto";
    a.ontimeupdate = () => this.heard();
    a.onended = () => this.over();
    a.onerror = () => a.src && this.view.status !== "idle" && this.fail(new Refused("lost"));
    return a;
  }

  /** Read out a page; 0 is where the book begins. */
  async open(book: number, page: number, lang: string) {
    const visit = ++this.visit;
    this.wake().pause();
    this.forget();
    this.wants = true;
    this.clip = 0;
    this.asked = { book, page, lang };
    // A part of a recording is no page of ours, so its number must not be taken for one meanwhile.
    this.tell({ status: "loading", at: 0, trouble: null, ...(this.view.page?.part !== undefined && { page: null }) });
    try {
      const res = await this.fetch(`/books/${book}/narration/${page}?lang=${lang}`);
      if (!res.ok) throw await refusal(res);
      const got = (await res.json()) as Page;
      if (visit !== this.visit) return;
      this.asked.page = got.page_no;
      this.tell({ page: got, total: sum(lengths(got.clips, lang)) });
      await this.cue(0, 0);
    } catch (e) {
      if (visit === this.visit) this.fail(e);
    }
  }

  /** Play part `n` of a whole recording, from `at` seconds into it. */
  async openRecording(book: number, parts: () => Promise<Part[]>, n: number | ((parts: Part[]) => number), at = 0) {
    const visit = ++this.visit;
    this.wake().pause();
    this.forget();
    this.wants = true;
    this.clip = 0;
    this.asked = { book, page: typeof n === "number" ? n : 1, lang: "en-IN", parts };
    this.tell({ status: "loading", page: null, at: 0, trouble: null });
    try {
      const all = await parts();
      if (visit !== this.visit) return;
      const no = Math.min(Math.max(1, typeof n === "number" ? n : n(all)), all.length);
      const { title, seconds, url } = all[no - 1];
      const page: Page = { page_no: no, n_pages: all.length, clips: [{ audio_url: url, chars: 0, saved: true, seconds }], prev: no > 1 ? no - 1 : null, next: no < all.length ? no + 1 : null, next_saved: true, part: title };
      this.asked.page = no;
      this.after = all[no]?.url ?? null;
      this.tell({ page, total: seconds });
      await this.cue(0, at < seconds - 1 ? at : 0);
    } catch (e) {
      if (visit === this.visit) this.fail(e);
    }
  }

  private fail(e: unknown) {
    this.wants = false;
    this.audio?.pause();
    this.tell({ status: "trouble", trouble: e instanceof Refused ? e.trouble : "lost" });
  }

  /** The sound of a clip. What was asked for is always waited for to the end, even after leaving: it is paid for,
      and only a whole one is kept. */
  private sound(clip: Clip): Promise<string> {
    if (isAway(clip.audio_url)) return Promise.resolve(clip.audio_url); // the player fetches it bit by bit, as it plays
    let sound = this.sounds.get(clip.audio_url);
    if (!sound) {
      sound = (async () => {
        const res = await this.fetch(clip.audio_url);
        if (!res.ok) throw await refusal(res);
        const whole = wholeWav(new Uint8Array(await res.arrayBuffer()));
        if (!whole) throw new Refused("lost");
        clip.seconds = whole.seconds;
        clip.saved = true;
        const url = URL.createObjectURL(whole.file);
        if (this.sounds.get(clip.audio_url) === sound) this.files.push(url);
        else URL.revokeObjectURL(url); // they have left this page meanwhile
        return url;
      })();
      this.sounds.set(clip.audio_url, sound);
      sound.catch(() => this.sounds.delete(clip.audio_url)); // it may be asked for again
    }
    return sound;
  }

  private async cue(clip: number, offset: number) {
    const visit = ++this.visit;
    const audio = this.wake();
    const { clips } = this.view.page!;
    this.clip = clip;
    if (clips[clip].seconds === undefined) {
      audio.pause();
      this.tell({ status: "loading", at: startOf(this.times, clip) + offset });
    }
    try {
      const guessed = this.times[clip];
      const url = await this.sound(clips[clip]);
      if (visit !== this.visit) return;
      const from = Math.min(offset * (clips[clip].seconds! / guessed), clips[clip].seconds! - 0.05);
      if (audio.src !== url) audio.src = url;
      audio.currentTime = Math.max(0, from);
      audio.playbackRate = audio.defaultPlaybackRate = this.rate;
      audio.volume = this.volume;
      const times = this.times;
      this.tell({ total: sum(times), at: startOf(times, clip) + audio.currentTime });
      if (!this.wants) return this.tell({ status: "paused" });
      await audio.play();
      if (visit === this.visit && this.wants) this.tell({ status: "playing" });
    } catch (e) {
      if (visit !== this.visit || (e instanceof DOMException && e.name === "AbortError")) return; // paused before it began
      if (e instanceof DOMException && e.name === "NotAllowedError") {
        this.wants = false;
        return this.tell({ status: "paused" }); // the browser wants another tap
      }
      this.fail(e);
    }
  }

  private heard() {
    const { page, status } = this.view;
    const audio = this.audio;
    if (!page || !audio || status !== "playing") return;
    const times = this.times;
    this.tell({ at: startOf(times, this.clip) + audio.currentTime, total: sum(times) });
    if (this.after && this.view.total - this.view.at < EARLY) {
      this.early = new Audio();
      this.early.preload = "auto";
      this.early.src = this.after;
      this.after = null;
    }
    const next = page.clips[this.clip + 1];
    if (next && next !== this.refused && isTime(times[this.clip] - audio.currentTime, this.rate)) void this.sound(next).catch(() => (this.refused = next));
  }

  private over() {
    const { page, total } = this.view;
    if (!page) return;
    if (this.clip + 1 < page.clips.length) void this.cue(this.clip + 1, 0);
    else {
      this.wants = false;
      this.tell({ status: "ended", at: total });
    }
  }

  play() {
    if (!this.view.page) return;
    this.wants = true;
    if (this.view.status === "ended") return void this.cue(0, 0);
    if (this.view.status === "trouble") return this.retry();
    const { clip, offset } = locate(this.times, this.view.at);
    void this.cue(clip, offset);
  }

  retry() {
    const { page, at } = this.view;
    this.wants = true;
    this.tell({ trouble: null });
    if (!page && this.asked) {
      const { book, page: no, lang, parts } = this.asked;
      return void (parts ? this.openRecording(book, parts, no) : this.open(book, no, lang));
    }
    if (this.audio?.error) this.audio.load(); // or it would refuse the same address again
    const { clip, offset } = locate(this.times, at);
    void this.cue(clip, offset);
  }

  pause() {
    this.wants = false;
    this.audio?.pause();
    if (this.view.status === "playing") this.tell({ status: "paused" });
  }

  seek(at: number) {
    if (!this.view.page || this.view.status === "trouble") return;
    if (this.view.status === "ended") this.wants = false;
    const { clip, offset } = locate(this.times, Math.min(at, this.view.total - 0.05));
    this.tell({ at: startOf(this.times, clip) + offset });
    void this.cue(clip, offset);
  }
  skip(by: number) {
    this.seek(Math.max(0, this.view.at + by));
  }

  setRate(rate: number) {
    this.rate = rate;
    if (this.audio) this.audio.playbackRate = this.audio.defaultPlaybackRate = rate;
  }
  setVolume(volume: number) {
    this.volume = volume;
    if (this.audio) this.audio.volume = volume;
  }

  /** Back to the book after something else was said, a breath before the place it stopped at. */
  resume() {
    if (!this.view.page || this.view.status === "ended" || this.view.status === "trouble") return;
    this.wants = true;
    this.skip(-2);
  }

  /** Sound is large, and the server keeps it: only this page's stays in memory. */
  private forget() {
    this.after = null;
    this.refused = null;
    this.early?.removeAttribute("src");
    this.early = null;
    this.sounds.clear();
    this.files.forEach((f) => URL.revokeObjectURL(f));
    this.files = [];
  }

  /** Silence, and nothing kept in memory. */
  close() {
    this.visit++;
    this.wants = false;
    if (this.audio) {
      this.audio.onerror = this.audio.onended = this.audio.ontimeupdate = null;
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
      this.audio = null;
    }
    this.forget();
    this.asked = null;
    this.tell(SILENCE);
  }
}
