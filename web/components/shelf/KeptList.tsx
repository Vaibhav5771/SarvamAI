"use client";

import { useEffect, useState } from "react";

import { useApi } from "@/lib/api";
import { cn } from "@/lib/utils";

type Kept = { title: string; author: string; on_shelf: boolean; favourite: boolean };

/** Books the reader kept or marked in the reading hall. Most have no text in Smriti, so they are names here, not covers to open. */
export function KeptList({ container }: { container: string }) {
  const { apiFetch } = useApi();
  const [books, setBooks] = useState<Kept[]>([]);

  useEffect(() => {
    let gone = false;
    void (async () => {
      // a dropped connection is tried again, as in useShelf; without an answer the list just isn't there
      for (let i = 0; i < 3 && !gone; i++) {
        try {
          const res = await apiFetch("/kept");
          if (res.ok && !gone) setBooks((await res.json()) as Kept[]);
          return;
        } catch {}
      }
    })();
    return () => {
      gone = true;
    };
  }, [apiFetch]);

  if (!books.length) return null;
  return (
    <section aria-labelledby="kept-h" className={cn(container, "pb-16")}>
      <div className="border-t border-border pt-10 lg:grid lg:grid-cols-[16rem_1fr] lg:gap-12">
        <div>
          <h2 id="kept-h" className="font-serif text-[1.375rem] font-normal tracking-[-0.015em]">
            Kept from the library
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">Books you put on your shelf or marked in the reading hall.</p>
        </div>
        <ul className="mt-6 divide-y divide-border border-y border-border lg:mt-0">
          {books.map((b) => (
            <li key={`${b.title}-${b.author}`} className="flex items-baseline justify-between gap-6 py-4">
              <span className="font-serif text-[1.0625rem] leading-book">
                {b.title} <span className="text-muted-foreground">· {b.author}</span>
              </span>
              {b.favourite && <span className="shrink-0 font-serif text-xs tracking-[0.14em] text-muted-foreground uppercase">Favourite</span>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
