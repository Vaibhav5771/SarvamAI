import type { AgentStep } from "../../components/kokonutui/ai-loading.tsx";
import type { Upload } from "../library3d/scenes/InteriorScene/books.ts";

/** What a reader writes on the card of a book they bring. */
export type BookForm = { title: string; author: string; genre: string; about: string; on_shelf: boolean; audiobook: boolean };

/** Bringing a book, from the computer on the front desk to its place in the library. */
export type Desk =
  | { at: "idle"; problem?: string }
  | { at: "reading"; id: number; done: number; pages: number }
  | { at: "form"; id: number; pages: number; english: boolean; form: BookForm; saving?: boolean; problem?: string }
  | { at: "saved"; book: Upload; on_shelf: boolean; audiobook: boolean };

/** GET /books/{id}/status, and /books/draft */
export type Status = {
  book_id: number;
  state: "reading" | "draft" | "failed" | "saved" | "ready";
  pages_done: number;
  n_pages: number;
  problem: string | null;
  english: boolean;
  form: Pick<BookForm, "title" | "author" | "genre" | "about"> | null;
};

/** The API's reasons (api/routes/books.py), in words for the reader. */
const PROBLEMS: Record<string, string> = {
  not_pdf: "That file isn’t a PDF. Please choose another.",
  broken: "I couldn’t open that PDF. It may be damaged.",
  locked: "That PDF is locked with a password. Unlock it first, then bring it again.",
  empty: "I found no words in that PDF.",
  too_big: "That file is larger than 40 MB.",
  too_long: "That book has more than 600 pages.",
  long_scan: "That PDF is a scan. I can read scans of up to 50 pages.",
  scans_spent: "I’ve read all the scanned pages I can for today. PDFs with real text still work.",
  day_spent: "I’ve done all I can for today. Please bring it again tomorrow.",
  sarvam: "Sarvam couldn’t read that scan just now. Try again in a moment.",
  shelf_full: "You have 20 books here already. Remove one first.",
  interrupted: "I was interrupted while reading. Please bring it again.",
  not_english: "Only English books can be read aloud for now. You can still keep it in My Shelf.",
  not_ready: "I’m still reading this book.",
};
export const problemOf = (why: unknown) => (typeof why === "string" && PROBLEMS[why]) || "Something went wrong. Try again in a moment.";

/** The desk as the API knows it. `kept` is what the reader had changed on this book's card before the page was left. */
export function deskFrom(status: Status, kept?: Partial<BookForm> | null): Desk {
  if (status.state === "reading") return { at: "reading", id: status.book_id, done: status.pages_done, pages: status.n_pages };
  if (status.state === "draft" && status.form)
    return { at: "form", id: status.book_id, pages: status.n_pages, english: status.english, form: { on_shelf: false, audiobook: false, ...status.form, ...kept, ...(status.english ? {} : { audiobook: false }) } };
  return status.state === "failed" ? { at: "idle", problem: problemOf(status.problem) } : { at: "idle" };
}

export const isReady = ({ title, author, genre, on_shelf, audiobook }: BookForm) => !!title.trim() && !!author.trim() && !!genre && (on_shelf || audiobook);

/** What is being done with the PDF, for the list on the screen. */
export function stepsOf({ done, pages }: { done: number; pages: number }): AgentStep[] {
  const read = done >= pages;
  return [
    { id: "open", label: "Opened your PDF", status: "done" },
    { id: "read", label: read ? `Read ${pages} pages` : `Reading ${pages} pages`, status: read ? "done" : "running", detail: done ? [`page ${done} of ${pages}`] : undefined },
    { id: "card", label: "Writing its card", status: read ? "running" : "pending" },
  ];
}

/** The book on the desk as the picture needs it; null while there is none. */
export type DeskBook = { id: number; open: boolean; leaving: boolean; title: string; author: string; genre: string; pages: number };

export function onDesk(desk: Desk): DeskBook | null {
  if (desk.at === "idle") return null;
  if (desk.at === "reading") return { id: desk.id, open: true, leaving: false, title: "", author: "", genre: "", pages: desk.pages };
  const { title, author, genre } = desk.at === "form" ? desk.form : desk.book;
  return { id: desk.at === "form" ? desk.id : desk.book.book_id, open: false, leaving: desk.at === "saved", title, author, genre, pages: desk.at === "form" ? desk.pages : desk.book.n_pages };
}

/** What the guide has to say about the desk: her words for each are in api/hall_guide.py. */
export type DeskStage = "frontdesk" | "frontdesk-card" | "frontdesk-saved" | "frontdesk-busy";
export const stageOf = (book: DeskBook | null): DeskStage => (!book ? "frontdesk" : book.open ? "frontdesk-busy" : book.leaving ? "frontdesk-saved" : "frontdesk-card");
