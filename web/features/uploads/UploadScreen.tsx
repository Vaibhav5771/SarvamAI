"use client";

import { ArrowRight, Headphones, Library, Plus } from "lucide-react";
import type { ReactNode } from "react";

import AILoadingState from "@/components/kokonutui/ai-loading";
import FileUpload, { type UploadHelpers } from "@/components/kokonutui/file-upload";
import { cn } from "@/lib/utils";

import { Cover } from "../audiobooks/Cover";
import { clothOf, isPale } from "../library3d/scenes/InteriorScene/ownBooks";
import { type Desk, stepsOf } from "./state";

const PDF = [".pdf"];
/** Kokonut's File Upload set into the screen: no box of its own, and while a file goes up it takes the drop zone's place. */
const INSET =
  "mx-0 max-w-none border-0 bg-transparent p-0 shadow-none dark:bg-transparent [&>button]:rounded-2xl [&>button]:border-white/20 [&>button]:bg-white/4 [&>button]:py-7 " +
  "[&>button:hover]:border-white/40 [&>button:hover]:bg-white/7 [&>button[aria-disabled]]:hidden [&>ul~div]:hidden [&>ul:has(li)]:mt-2 [&>ul:has(li)]:rounded-2xl [&>ul:has(li)]:border [&>ul:has(li)]:border-white/12 [&>ul:has(li)]:bg-white/4 [&>ul:has(li)]:px-2.5";
const MOST_BYTES = 40 * 1024 * 1024;

type Props = {
  desk: Desk;
  /** the size the screen is laid out in; it is scaled to its place in the picture */
  upright: boolean;
  onSend: (file: File, helpers: UploadHelpers) => Promise<void>;
  onShelf: () => void;
  onListen: () => void;
  onClear: () => void;
};

const STAGES = ["Upload", "Bind", "Card", "Keep"];
const stageAt = { idle: 0, reading: 1, form: 2, saved: 3 };

function Action({ main, children, onClick }: { main?: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="desk-action" data-main={main || undefined}>
      {children}
    </button>
  );
}

/** What is on the screen of the front desk's computer. Its upload and its list of steps are Kokonut UI's File Upload and AI Loading. */
export function UploadScreen({ desk, upright, onSend, onShelf, onListen, onClear }: Props) {
  const now = stageAt[desk.at];
  return (
    <div className="desk-screen dark flex flex-col text-foreground scheme-dark">
      <span aria-hidden className="desk-glow absolute inset-0" />
      <header className="relative flex h-10 shrink-0 items-center justify-between px-5">
        <p className="font-serif text-[0.9375rem]">Front desk</p>
        <ol aria-label="Steps" className="flex items-center gap-1.5">
          {STAGES.map((name, i) => (
            <li key={name} aria-current={i === now ? "step" : undefined} className="desk-stage" data-done={i < now || undefined}>
              <span className={cn(i !== now && "sr-only")}>{name}</span>
            </li>
          ))}
        </ol>
      </header>

      <div key={desk.at} className={cn("relative flex min-h-0 flex-1 animate-in duration-500 fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none", upright ? "flex-col justify-center gap-3 px-5 pb-5" : "items-center gap-6 px-6 pb-8")}>
        {desk.at === "idle" && (
          <>
            <div className={upright ? undefined : "w-40 shrink-0"}>
              <h2 className="desk-title">Bring your own book</h2>
              {!upright && <p className="mt-3 text-[0.8125rem] leading-relaxed text-pretty text-muted-foreground">I’ll read your PDF and bind it into a book for this library.</p>}
            </div>
            <div className="min-w-0 flex-1 max-h-max">
              <FileUpload multiple={false} acceptedFileTypes={PDF} maxFileSize={MOST_BYTES} onUpload={onSend} className={cn(INSET, upright && "[&:has(li)>button]:hidden")} />
              <p role={desk.problem ? "alert" : undefined} className={cn("mt-2.5 text-xs leading-snug text-pretty", desk.problem ? "text-partial" : "text-muted-foreground")}>
                {desk.problem ?? "Up to 600 pages. Only you can see it. Sarvam AI reads its text."}
              </p>
            </div>
          </>
        )}

        {desk.at === "reading" && (
          <>
            <div className={upright ? undefined : "w-40 shrink-0"}>
              <h2 className="desk-title">Binding your book</h2>
              <button type="button" onClick={onClear} className="desk-quiet mt-3">
                Cancel
              </button>
            </div>
            <AILoadingState steps={stepsOf(desk)} collapseWhenDone={false} className="min-w-0 flex-1 justify-start" />
          </>
        )}

        {desk.at === "form" && (
          <div className="mx-auto max-w-sm text-center">
            <p className="font-mono text-xs text-muted-foreground tabular-nums">{desk.pages} pages, bound</p>
            <h2 className="desk-title mt-2">Check its card</h2>
            <p className="mx-auto mt-3 max-w-72 text-sm leading-relaxed text-pretty text-muted-foreground">I filled it in from the first pages. Put right what is wrong, and tick where the book is kept.</p>
            <p className="mt-4 flex items-center justify-center gap-4">
              <button type="button" onClick={onClear} className="desk-quiet">
                Use another PDF
              </button>
              <ArrowRight aria-hidden className="desk-point size-4 text-foreground/80" />
            </p>
          </div>
        )}

        {desk.at === "saved" && (
          <>
            {!upright && (
              <Cover
                book={{ id: desk.book.book_id, title: desk.book.title, author: desk.book.author, genre: "", pages: 0, page: null, begins: 1, cloth: clothOf(desk.book.book_id, desk.book.genre), dark: isPale(clothOf(desk.book.book_id, desk.book.genre)) }}
                className="w-32 shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <h2 role="status" className="desk-title">
                {desk.on_shelf ? "It’s on your shelf" : "It’s on the tablets"}
              </h2>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                {desk.book.title}, {desk.book.author}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {desk.on_shelf && (
                  <Action main onClick={onShelf}>
                    <Library aria-hidden />
                    Take me to My Shelf
                  </Action>
                )}
                {desk.audiobook && (
                  <Action main={!desk.on_shelf} onClick={onListen}>
                    <Headphones aria-hidden />
                    Listen
                  </Action>
                )}
                <Action onClick={onClear}>
                  <Plus aria-hidden />
                  Add another
                </Action>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
