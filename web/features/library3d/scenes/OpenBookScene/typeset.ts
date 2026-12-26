/** Sets running text in lines and pages. No drawing here: `measure` gives the width of some words. */

export type Line = { text: string; /** the stored page it comes from */ no?: number; /** centred, in small capitals */ head?: boolean; /** starts a paragraph, so it is indented */ first?: boolean; /** ends one, so it isn't stretched */ last?: boolean };
type Measure = (text: string) => number;

/** Gutenberg marks emphasis with underscores, which no printed page shows. */
const clean = (text: string) => text.replace(/_/g, "").replace(/--+/g, "—").replace(/\s+/g, " ").trim();
const isHead = (p: string) => p.length < 70 && /\p{Lu}/u.test(p) && p === p.toUpperCase();

/** One paragraph in lines of `width`. The first is shorter by `indent`. */
export function wrap(text: string, width: number, measure: Measure, indent = 0): string[] {
  const lines: string[] = [];
  let line = "";
  const room = () => width - (lines.length ? 0 : indent);
  for (const word of clean(text).split(" ").filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= room()) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    // a word longer than the line, or a script without spaces
    while (measure(line) > room()) {
      const letters = [...line];
      let n = letters.length - 1;
      while (n > 1 && measure(letters.slice(0, n).join("")) > room()) n--;
      if (n < 1) break;
      lines.push(letters.slice(0, n).join(""));
      line = letters.slice(n).join("");
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Paragraphs, parted by blank lines, as lines ready to print. An empty line is a space of one line. `on` when it goes on from other text. */
export function setLines(text: string, width: number, measure: Measure, indent: number, on = false): Line[] {
  const lines: Line[] = [];
  let after: "nothing" | "head" | "body" = on ? "body" : "nothing";
  for (const p of text.split(/\n\s*\n/).map(clean).filter(Boolean)) {
    if (isHead(p)) {
      if (after === "body") lines.push({ text: "" });
      lines.push(...wrap(p, width, measure).map((t) => ({ text: t, head: true })));
      after = "head";
      continue;
    }
    if (after === "head") lines.push({ text: "" });
    const opens = after === "body";
    const set = wrap(p, width, measure, opens ? indent : 0);
    set.forEach((t, i) => lines.push({ text: t, ...(i === 0 && opens && { first: true }), ...(i === set.length - 1 && { last: true }) }));
    after = "body";
  }
  return lines;
}

/** Cut lines into pages, the first of `first` lines and the rest of `rest`. No page starts with a space or ends with a heading. */
export function paginate(lines: Line[], first: number, rest = first): Line[][] {
  const pages: Line[][] = [];
  let from = 0;
  while (from < lines.length) {
    while (from < lines.length && !lines[from].text) from++;
    if (from >= lines.length) break;
    let to = Math.min(lines.length, from + (pages.length ? rest : first));
    if (to < lines.length) {
      let back = to;
      while (back > from + 1 && (lines[back - 1].head || !lines[back - 1].text)) back--;
      if (back > from + 1) to = back;
    }
    pages.push(lines.slice(from, to));
    from = to;
  }
  return pages;
}
