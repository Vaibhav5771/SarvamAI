import type { Book } from "../InteriorScene/books";
import { type Line, paginate, setLines } from "./typeset";

/** What the library knows about a book. Whatever is missing is left off the page. */
export type BookRecord = {
  title: string;
  author: string;
  genre: string;
  year?: number;
  edition?: string;
  /** the reader's own bookmark, in words */
  status?: string;
  summary?: string;
  /** the book's own first sentences, when there is no summary */
  opening?: string;
  pages?: number;
  source?: string;
  /** why there is no text to show, when there is none */
  missing?: string;
};

/** One printed page. The first is on the right, as in any book. */
export type Printed =
  | { kind: "half"; record: BookRecord }
  | { kind: "facts"; record: BookRecord; rows: [string, string][] }
  | { kind: "about"; record: BookRecord; heading: boolean; quote: boolean; lines: Line[]; rows: [string, string][]; folio: string }
  | { kind: "text"; record: BookRecord; lines: Line[]; folio: string };

/** Pixels of a printed page. Its width follows the book's. */
export const PAGE_HEIGHT = 1400;
export const pageSize = (book: Book, width: number) => ({ width: Math.round((PAGE_HEIGHT * width) / (book.h - 0.007)), height: PAGE_HEIGHT });
export const TYPE = { weight: 500, size: 33, lead: 49, top: 150, foot: 128, side: 0.105, indent: 40 };
/** Lines on a full page. */
export const FULL = Math.floor((PAGE_HEIGHT - TYPE.top - TYPE.foot) / TYPE.lead);
const HEADING = 4; // lines the heading of "About This Book" takes

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
const PER_HOUR = 60; // a page of the text is about 230 words, a minute's reading

function hours(pages: number) {
  const h = pages / PER_HOUR;
  return h < 1 ? `About ${Math.max(5, Math.round(pages / 5) * 5)} minutes` : h < 1.75 ? "About an hour" : `About ${Math.round(h)} hours`;
}
const known = (rows: [string, string | undefined][]) => rows.filter((r): r is [string, string] => !!r[1]);

/** End a quotation early, and say so. */
function cutShort(lines: Line[]): Line[] {
  const last = lines[lines.length - 1];
  return [...lines.slice(0, -1), { ...last, text: `${last.text.replace(/\s*\S*$/, "").replace(/[,;:.]$/, "")}…`, last: true }];
}

/** The pages the library adds in front: half title, facts, and "About This Book" over as many pages as it needs. */
export function frontPages(record: BookRecord, width: number, measure: (t: string) => number): Printed[] {
  const facts = known([["Genre", record.genre], ["Published", record.year?.toString()], ["Edition", record.edition], ["Reading", record.status]]);
  const rows = known([["Length", record.pages ? `${record.pages} pages` : undefined], ["Reading time", record.pages ? hours(record.pages) : undefined], ["Text from", record.source]]);
  const quote = !record.summary && !!record.opening;
  const body = record.summary ?? record.opening ?? record.missing ?? "";
  const lines = setLines(body, width * (1 - 2 * TYPE.side), measure, TYPE.indent);
  const first = FULL - HEADING - (quote ? 2 : 0) - (rows.length ? rows.length * 1.35 + 1.5 : 0);
  let about = paginate(lines, Math.floor(first), FULL);
  if (quote && about.length > 1) about = [cutShort(about[0])]; // a few first sentences, not a second page of them
  return [
    { kind: "half", record },
    { kind: "facts", record, rows: facts },
    ...(about.length ? about : [[]]).map((l, i): Printed => ({ kind: "about", record, heading: i === 0, quote, lines: l, rows: i === 0 ? rows : [], folio: ROMAN[i + 2] ?? "" })),
  ];
}

/** Pages of the book itself, one running text. A printed page carries the numbers of the stored pages it shows, which
    are the numbers the reader and its answers use. While `more` is to come, a page not yet full is held back. */
export function textPages(record: BookRecord, stored: { page_no: number; text: string }[], more: boolean, width: number, measure: (t: string) => number): Printed[] {
  const lines = stored.flatMap(({ page_no, text }, i) => setLines(text, width * (1 - 2 * TYPE.side), measure, TYPE.indent, i > 0).map((l) => ({ ...l, no: page_no })));
  const pages = paginate(lines, FULL).map((l): Printed => {
    const [from, to] = [l[0].no, l[l.length - 1].no];
    return { kind: "text", record, lines: l, folio: from === to ? `${from}` : `${from}–${to}` };
  });
  return more ? pages.slice(0, -1) : pages;
}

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
      return `${page.heading ? "About This Book. " : ""}${page.quote && page.heading ? "It begins: " : ""}${run(page.lines)} ${list(page.rows)}`;
    case "text":
      return `Page ${page.folio}. ${run(page.lines)}`;
  }
}
