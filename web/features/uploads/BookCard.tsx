"use client";

import { type ComponentProps, type FormEvent, type ReactNode, useId } from "react";

import { cn } from "@/lib/utils";

import hall from "../library3d/data/interior.json" with { type: "json" };
import { type BookForm, isReady } from "./state";

const LONGEST = { title: 200, author: 200, about: 400 };

function Line({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="card-label block">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function Tick({ children, ...input }: ComponentProps<"input">) {
  return (
    <label className="card-tick">
      <input type="checkbox" {...input} />
      <span>{children}</span>
    </label>
  );
}

type Props = { form: BookForm; /** the narrator can read it */ english: boolean; saving?: boolean; problem?: string; onWrite: (change: Partial<BookForm>) => void; onSave: () => void; className?: string };

/** The card of a book the reader brings: the library card's own sister. Smriti writes on it first, the reader has the last word. */
export function BookCard({ form, english, saving, problem, onWrite, onSave, className }: Props) {
  const kept = form.on_shelf || form.audiobook;
  const ready = isReady(form);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready && !saving) onSave();
  };
  return (
    <form aria-label="Book card" onSubmit={submit} className={cn("library-card book-card", className)}>
      <header className="card-head">
        <p className="card-brand">
          Smriti <span lang="hi">स्मृति</span>
        </p>
        <p className="card-kind">Book card</p>
      </header>

      <fieldset disabled={saving} className="card-body">
        <Line label="Title">{(id) => (
            // A long title takes a second line; Enter still sends the card.
            <textarea
              id={id}
              rows={1}
              value={form.title}
              maxLength={LONGEST.title}
              required
              placeholder="What is it called?"
              onChange={(e) => onWrite({ title: e.target.value.replace(/\s*\n\s*/g, " ") })}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }}
              className="card-input card-title card-fresh"
            />
          )}</Line>
        <div className="grid grid-cols-[1.25fr_1fr] gap-[4cqw]">
          <Line label="Author">{(id) => <input id={id} value={form.author} maxLength={LONGEST.author} required autoComplete="off" placeholder="Who wrote it?" onChange={(e) => onWrite({ author: e.target.value })} className="card-input card-fresh" />}</Line>
          <Line label="Genre">
            {(id) => (
              <select id={id} value={form.genre} required onChange={(e) => onWrite({ genre: e.target.value })} className="card-input card-choice card-fresh">
                <option value="" disabled>
                  Choose
                </option>
                {hall.genres.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            )}
          </Line>
        </div>
        <Line label="About">{(id) => <textarea id={id} rows={3} value={form.about} maxLength={LONGEST.about} placeholder="A few words, if you like" onChange={(e) => onWrite({ about: e.target.value })} className="card-input card-fresh resize-none leading-[1.35]" />}</Line>
        <div className="grid gap-[1.6cqw]" role="group" aria-label="Where to keep it">
          <Tick checked={form.on_shelf} onChange={(e) => onWrite({ on_shelf: e.target.checked })}>
            Keep in My Shelf
          </Tick>
          <Tick checked={form.audiobook} disabled={!english} onChange={(e) => onWrite({ audiobook: e.target.checked })}>
            {english ? "Add to Audiobooks" : "Audiobooks: English only for now"}
          </Tick>
        </div>
        <button type="submit" disabled={!ready || saving} className="card-save">
          {saving ? "Saving…" : !kept ? "Tick where to keep it" : ready ? "Save book" : "Fill in title, author and genre"}
        </button>
        {problem && (
          <p role="alert" className="card-label text-(--brick)">
            {problem}
          </p>
        )}
      </fieldset>

      <svg aria-hidden viewBox="0 0 200 46" className="card-art">
        <path d="M4 44V20h52V8h72v12h68v24M56 44V20M128 20v8H72M72 28v16M4 28h52M128 28h68M4 36h52M128 36h68M17 20v24M30 20v24M43 20v24M145 20v24M162 20v24M179 20v24M66 12v10M70 12v10M84 12v10M88 12v10M102 12v10M106 12v10M118 12v10M94 44V32h12v12M100 32v12" />
      </svg>
    </form>
  );
}
