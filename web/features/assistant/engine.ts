import type { Citation, Grounding } from "@/components/answer/AnswerCard";
import { speakWithDeviceVoice } from "@/lib/deviceSpeech";

import { type Call, type CallEvent, type Effect, IDLE, step } from "./callMachine";
import { type Mic, openMic } from "./mic";
import { Player } from "./player";

type Sound = { audio_url: string | null; tts_engine: "sarvam" | "device"; language_code: string };

export type Answer = Sound & {
  kind: "question";
  question: string;
  turn_id: number;
  grounding: Grounding;
  reading?: boolean;
  answer: string;
  citations: Citation[];
  turn_back: string | null;
  turn_back_audio_url?: string | null;
};
export type Verdict = Sound & {
  kind: "reply";
  turn_id: number;
  reply: string;
  level: "understood" | "partial" | "not_yet";
  verdict_text: string;
  memory_delta: { fact: string } | null;
};
type Line = Sound & { kind: "greeting" | "goodbye" | "unclear"; line: string };
/** From the hall's guide: `go` is where she walks the reader, `wish` what is done at the solar system, and `general` that it isn't from the library's own records. */
export type Guidance = Sound & { kind: "guide"; line: string; go: string | null; wish?: string | null; general: boolean };
/** What POST /books/{id}/talk gives back, and POST /hall/talk. */
export type Turn = Answer | Verdict | Line | Guidance | { kind: "repeat" } | { kind: "other" };

export type Clip = { url: string | null; text: string; lang: string };

export type Note = "no-mic" | "mic-blocked" | "lost" | "silence" | "no-credit" | "day-spent" | "no-answer" | "device-voice";

type Outside = {
  fetch: (path: string, init?: RequestInit) => Promise<Response>;
  socket: (path: string, hello: Record<string, unknown>) => Promise<WebSocket>;
  /** what goes with every remark: language, mode, page, passage */
  about: () => { lang: string } & Record<string, unknown>;
  onTurn: (turn: Turn) => void;
  onNote: (note: Note) => void;
};

class Refused extends Error {
  readonly note: Note;
  constructor(note: Note) {
    super(note);
    this.note = note;
  }
}

/** One reader's call about one book, or about the whole hall: the microphone, the line to the server and the voice,
    moved by callMachine. Not React: the page only draws what it is told. */
export class CallEngine {
  private call: Call = IDLE;
  private outside: Outside | null = null;
  private onCall: ((call: Call) => void) | null = null;
  private ctx: AudioContext | null = null;
  private player: Player | null = null;
  private mic: Mic | null = null;
  private socket: WebSocket | null = null;
  private asking: AbortController | null = null;
  private clips: Clip[] = [];
  private lastTurn: number | null = null;
  private earlier: [string, string] | null = null; // the hall keeps no turns, so it is told the last one
  private visit = 0; // counts calls, so one that was hung up can't come back
  private speech = 0; // counts things said, for the same reason
  private byDevice = false;
  /** goes up each time the voice is cut off */
  cuts = 0;

  /** `bookId` is null in the hall, where no book is open. */
  constructor(private bookId: string | null) {}

  attach(outside: Outside) {
    this.outside = outside;
  }

  watch(onCall: (call: Call) => void) {
    this.onCall = onCall;
  }

  /** What the sphere moves to, read once a frame. */
  levels() {
    // The device's own voice can't be measured, so it gets the rhythm of speech.
    const t = performance.now() / 1000;
    const voice = this.byDevice ? 0.3 + 0.18 * Math.sin(t * 9) + 0.12 * Math.sin(t * 23) : (this.player?.level() ?? 0);
    return { mic: this.call.muted ? 0 : (this.mic?.level() ?? 0), voice };
  }

  /** Must be called from a tap: a browser opens neither microphone nor speaker otherwise. */
  async start() {
    if (this.call.live || !this.outside) return;
    const visit = ++this.visit;
    const here = () => visit === this.visit;
    const { socket, onNote } = this.outside;
    const wanted = () => this.outside!.about().lang; // they may choose another while the line is opened
    this.dispatch({ type: "start" });
    if (!navigator.mediaDevices?.getUserMedia) return this.fail("no-mic");
    try {
      const ctx = this.wake();
      this.mic = await openMic(ctx, (pcm) => {
        if (!this.call.muted && this.call.phase !== "connecting") this.socket?.send(pcm);
      }, here);
    } catch (e) {
      if (here()) this.fail(e instanceof DOMException && e.name === "NotAllowedError" ? "mic-blocked" : "no-mic");
      return;
    }
    if (!here()) return;
    const lang = wanted();
    const line = await socket("/listen", { ...(this.bookId === null ? { hall: true } : { book_id: Number(this.bookId) }), lang });
    if (!here()) return line.close();
    this.socket = line;
    line.onclose = () => here() && this.fail("lost");
    line.onmessage = (message) => {
      if (!here()) return;
      const { event, text } = JSON.parse(message.data as string) as { event: string; text: string | null };
      if (event === "ready" && wanted() !== lang) this.speakIn(wanted());
      if (event === "idle") {
        onNote("silence");
        this.end();
      } else if (event === "error" || event === "spent") this.fail(event === "spent" ? "day-spent" : "lost");
      else this.dispatch({ type: event, text: text ?? "" } as CallEvent);
    };
  }

  type(text: string) {
    this.wake();
    this.dispatch({ type: "typed", text });
  }

  /** Say something nobody asked for. Left unsaid, and false, while the reader speaks or waits for an answer.
      The page must have been tapped once, or the browser keeps it silent. */
  tell(clip: Clip) {
    this.dispatch({ type: "tell", text: clip.text });
    if (this.call.phase !== "speaking" || this.call.saying !== clip.text) return false;
    this.wake();
    this.clips = [clip];
    void this.speak(this.clips, false);
    return true;
  }

  mute(on: boolean) {
    this.dispatch({ type: on ? "mute" : "unmute" });
  }

  hush() {
    this.dispatch({ type: "hush" });
  }

  end() {
    this.dispatch({ type: "end" });
  }

  speakIn(lang: string) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ lang }));
  }

  private wake(): AudioContext {
    this.ctx ??= new AudioContext();
    this.player ??= new Player(this.ctx);
    void this.ctx.resume();
    return this.ctx;
  }

  private fail(note: Note) {
    this.outside?.onNote(note);
    this.end();
  }

  private dispatch(event: CallEvent) {
    const [next, effects] = step(this.call, event);
    this.call = next;
    effects.forEach((e) => this.run(e));
    this.onCall?.(this.call);
  }

  private run(effect: Effect) {
    switch (effect.do) {
      case "ask":
        return void this.ask(effect.text);
      case "abort":
        return this.asking?.abort();
      case "duck":
      case "unduck":
        return this.player?.duck(effect.do === "duck");
      case "stop":
        this.speech++;
        this.cuts++;
        this.byDevice = false;
        this.player?.stop();
        return window.speechSynthesis?.cancel();
      case "hangup":
        this.visit++;
        this.mic?.close();
        this.socket?.close();
        this.mic = this.socket = null;
        void this.ctx?.suspend();
    }
  }

  private async ask(text: string) {
    const { fetch, about, onTurn, onNote } = this.outside!;
    const asking = (this.asking = new AbortController());
    let turn: Turn;
    try {
      const res = await fetch(this.bookId === null ? "/hall/talk" : `/books/${this.bookId}/talk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...about(), text, ...(this.bookId === null ? { earlier: this.earlier } : { turn_id: this.lastTurn }) }),
        signal: asking.signal,
      });
      if (!res.ok) {
        const why = res.status === 402 && ((await res.json().catch(() => null)) as { detail?: string } | null);
        throw new Refused(!why ? "no-answer" : why.detail === "day_spent" ? "day-spent" : "no-credit");
      }
      turn = (await res.json()) as Turn;
    } catch (e) {
      if (asking.signal.aborted) return;
      onNote(e instanceof Refused ? e.note : "no-answer");
      return this.dispatch({ type: "failed" });
    }
    if (asking.signal.aborted) return;
    onTurn(turn);
    if (turn.kind === "other" || (turn.kind === "repeat" && !this.clips.length)) return this.dispatch({ type: "nothing" });
    if (turn.kind !== "repeat") {
      const say = (url: string | null | undefined, words: string): Clip => ({ url: url ?? null, text: words, lang: turn.language_code });
      if (turn.kind === "question") {
        this.lastTurn = turn.turn_id;
        this.clips = [say(turn.audio_url, turn.answer)];
        if (turn.turn_back) this.clips.push(say(turn.turn_back_audio_url, turn.turn_back));
      } else this.clips = [say(turn.audio_url, turn.kind === "reply" ? turn.verdict_text : turn.line)];
      if (turn.kind === "guide") this.earlier = [text, turn.line];
      if (turn.tts_engine === "device") onNote("device-voice");
    }
    await this.speak(this.clips, turn.kind === "goodbye");
  }

  private async speak(clips: Clip[], last: boolean) {
    const speech = ++this.speech;
    const mine = () => speech === this.speech;
    this.dispatch({ type: "answered", text: clips.map((c) => c.text).join(" ") });
    for (const clip of clips) {
      try {
        if (!clip.url) throw new Error("device voice");
        const res = await this.outside!.fetch(clip.url);
        if (!mine()) return void res.body?.cancel();
        if (!res.ok || !res.body) {
          this.outside!.onNote("device-voice");
          throw new Error(`status ${res.status}`);
        }
        await this.player!.play(res.body);
      } catch {
        if (!mine()) return;
        this.byDevice = true;
        // Browsers don't always say when they are done, or have a voice at all: never wait for ever.
        const longest = new Promise((r) => setTimeout(r, 4000 + clip.text.length * 130));
        await Promise.race([speakWithDeviceVoice(clip.text, clip.lang).catch(() => {}), longest]);
      }
      if (!mine()) return;
      this.byDevice = false;
    }
    if (last && this.call.live) this.end();
    else this.dispatch({ type: "said" });
  }
}
