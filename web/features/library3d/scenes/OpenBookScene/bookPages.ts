import type { Book } from "../InteriorScene/books";
import { letters, type Line, paginate, setLines } from "./typeset.ts";

/** What the library knows about a book. Whatever is missing is left off the page. */
export type BookRecord = {
  title: string;
  author: string;
  genre: string;
  /** when it first appeared, in words: "1851", "c. 180 CE" */
  published?: string;
  edition?: string;
  /** the reader's own bookmark, in words */
  status?: string;
  summary?: string;
  /** the book's own first sentences, when there is no summary */
  opening?: string;
  pages?: number;
  source?: string;
  /** known for certain that Smriti has no text of it */
  textless?: boolean;
  /** why there is no text to show, when there is none */
  missing?: string;
  /** the reader brought it: what it is about is what stands on its card */
  mine?: boolean;
};

/** One printed page. The first is on the right, as in any book. */
export type Printed =
  | { kind: "half"; record: BookRecord }
  | { kind: "facts"; record: BookRecord; rows: [string, string][] }
  | { kind: "about"; record: BookRecord; quote: boolean; lines: Line[]; rows: [string, string][] }
  | { kind: "text"; record: BookRecord; lines: Line[]; folio: string; marks?: Mark[] };

/** Words to light on stored page `no`, from one letter of it to another. The active one is the brightest. */
export type Mark = { no: number; from: number; to: number; active: boolean };

/** Pixels of a printed page. Its width follows the book's. */
export const PAGE_HEIGHT = 1400;
export const pageSize = (book: Book, width: number) => ({ width: Math.round((PAGE_HEIGHT * width) / (book.h - 0.007)), height: PAGE_HEIGHT });
export const TYPE = { weight: 500, size: 33, lead: 49, top: 150, foot: 128, side: 0.105, indent: 40 };
/** Lines on a full page. */
export const FULL = Math.floor((PAGE_HEIGHT - TYPE.top - TYPE.foot) / TYPE.lead);
const HEADING = 4; // lines the heading of "About This Book" takes

const PER_HOUR = 60; // a page of the text is about 230 words, a minute's reading

function hours(pages: number) {
  const h = pages / PER_HOUR;
  return h < 1 ? `About ${Math.max(5, Math.round(pages / 5) * 5)} minutes` : h < 1.75 ? "About an hour" : `About ${Math.round(h)} hours`;
}
const known = (rows: [string, string | undefined][]) => rows.filter((r): r is [string, string] => !!r[1]);

/** End a text early, and say so. */
function cutShort(lines: Line[]): Line[] {
  const last = lines[lines.length - 1];
  return [...lines.slice(0, -1), { ...last, text: `${last.text.replace(/\s*\S*$/, "").replace(/[,;:.]$/, "")}…`, last: true }];
}

/** The pages the library adds in front: half title, facts, and "About This Book". Always three: a summary is written while
    the reader already has the book open, and may not move the pages after it. */
export function frontPages(record: BookRecord, width: number, measure: (t: string) => number): Printed[] {
  const facts = known([["Genre", record.genre], ["Dates from", record.published], ["Edition", record.edition], ["Reading", record.status]]);
  const rows = known([["Length", record.pages ? `${record.pages} pages` : undefined], ["Reading time", record.pages ? hours(record.pages) : undefined], ["Text from", record.source], ["Full text", record.textless ? "Not in Smriti yet" : undefined], ["Summary by", record.summary && !record.mine ? "Sarvam AI" : undefined], ["Kept for", record.mine ? "You alone" : undefined]]);
  const quote = !record.summary && !!record.opening;
  const body = record.summary ?? record.opening ?? record.missing ?? "";
  const lines = setLines(body, width * (1 - 2 * TYPE.side), measure, TYPE.indent);
  const first = FULL - HEADING - (quote ? 2 : 0) - (rows.length ? rows.length * 1.35 + 1.5 : 0);
  const about = paginate(lines, Math.floor(first));
  return [
    { kind: "half", record },
    { kind: "facts", record, rows: facts },
    { kind: "about", record, quote, lines: about.length > 1 ? cutShort(about[0]) : (about[0] ?? []), rows },
  ];
}

type Stored = { page_no: number; text: string };
type Measure = (t: string) => number;
const set = new WeakMap<Stored, { width: number; measure: Measure; lines: Line[] }>();

/** One stored page in lines. Remembered, as a book is put together again whenever more of it comes. */
export function linesOf(stored: Stored, width: number, measure: Measure): Line[] {
  const known = set.get(stored);
  if (known?.width === width && known.measure === measure) return known.lines;
  let at = 0;
  const lines = setLines(stored.text, width * (1 - 2 * TYPE.side), measure, TYPE.indent, stored.page_no > 1).map((l) => {
    const line = { ...l, no: stored.page_no, at };
    at += letters(l.text);
    return line;
  });
  set.set(stored, { width, measure, lines });
  return lines;
}

/** Pages of the book itself, one running text. A printed page carries the numbers of the stored pages it shows, which
    are the numbers the reader and its answers use. While `more` is to come, a page not yet full is held back. */
export function textPages(record: BookRecord, stored: Stored[], more: boolean, width: number, measure: Measure): Printed[] {
  const lines = stored.flatMap((s) => linesOf(s, width, measure));
  const pages = paginate(lines, FULL).map((l): Printed => {
    const [from, to] = [l[0].no, l[l.length - 1].no];
    return { kind: "text", record, lines: l, folio: from === to ? `${from}` : `${from}–${to}` };
  });
  return more ? pages.slice(0, -1) : pages;
}

/** Where a quote stands. Its offsets are into the stored page, before any setting. */
export const markOf = (no: number, stored: string, start: number, end: number, active: boolean): Mark => ({ no, from: letters(stored.slice(0, start)), to: letters(stored.slice(0, end)), active });

export const touches = (l: Line, m: Mark) => l.no === m.no && l.at !== undefined && l.at < m.to && l.at + letters(l.text) > m.from;

/** The same pages with quotes lit. A page without one stays the very same object, so it isn't printed again. */
export function withMarks(pages: Printed[], marks: Mark[]): Printed[] {
  if (!marks.length) return pages;
  return pages.map((p) => {
    if (p.kind !== "text") return p;
    const own = marks.filter((m) => p.lines.some((l) => touches(l, m)));
    return own.length ? { ...p, marks: own } : p;
  });
}

/** The printed page to open for stored page `no`: the last one that starts on it or before it. Saving the page it
    starts on and coming back leads here again. */
export function printedAt(pages: Printed[], no: number): number {
  let found = pages.findIndex((p) => p.kind === "text");
  pages.forEach((p, i) => {
    if (p.kind === "text" && (p.lines[0].no ?? 0) <= no) found = i;
  });
  return found;
}

/** Where stored page `no` begins in print. */
export const startsAt = (pages: Printed[], no: number): number => Math.max(printedAt(pages, 0), pages.findIndex((p) => p.kind === "text" && p.lines.some((l) => (l.no ?? 0) >= no)));

/** The first real sentences of a book, past its title and contents. */
export function openingOf(stored: { text: string }[], most = 430): string | undefined {
  const p = stored.flatMap((s) => s.text.split(/\n\s*\n/)).find((t) => t.length > 160 && /[a-z][.!?]/.test(t));
  if (!p) return undefined;
  const sentences = p.replace(/_/g, "").replace(/\s+/g, " ").trim().match(/.+?[.!?]["”’)]*(?=\s|$)|.+$/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if (out && (out + s).length > most) break;
    out = `${out} ${s.trim()}`.trim();
  }
  return out.length > most * 1.4 ? `${out.slice(0, most).replace(/\s\S*$/, "")}…` : out;
}

/** A printed page in plain words, for a screen reader. */
export function wordsOf(page: Printed | undefined): string {
  if (!page) return "";
  const list = (rows: [string, string][]) => rows.map(([k, v]) => `${k}: ${v}.`).join(" ");
  const run = (lines: Line[]) => lines.map((l) => l.text).filter(Boolean).join(" ");
  switch (page.kind) {
    case "half":
      return page.record.title;
    case "facts":
      return `${page.record.title}, by ${page.record.author}. ${list(page.rows)}`;
    case "about":
      return `About This Book. ${page.quote ? "It begins: " : ""}${run(page.lines)} ${list(page.rows)}`;
    case "text":
      return `Page ${page.folio}. ${run(page.lines)}`;
  }
}
