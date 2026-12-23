/* Pure helpers for showing a slice of a page on the shelf hero. */

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const sentences = (s: string) => norm(s).split(/(?<=[.!?])\s+/).filter(Boolean);

function capStart(s: string, max: number) {
  return s.length <= max ? s : `…${s.slice(s.length - max).replace(/^\S*\s/, "")}`;
}

function capEnd(s: string, max: number) {
  return s.length <= max ? s : `${s.slice(0, max).replace(/\s\S*$/, "")}…`;
}

/** The sentence before and after a cited sentence, or null if it isn't on the page. */
export function sliceAroundCited(
  pageText: string,
  cited: string,
): { lead: string; cited: string; tail: string } | null {
  const text = norm(pageText);
  const target = norm(cited);
  const at = text.indexOf(target);
  if (!target || at < 0) return null;

  const before = sentences(text.slice(0, at));
  const after = sentences(text.slice(at + target.length));
  const lead = before.length ? `${capStart(before[before.length - 1], 220)} ` : "";
  const tail = after.length ? ` ${capEnd(after[0], 160)}` : "";
  return { lead, cited: target, tail };
}

/** The page's first sentences, up to about 320 characters. */
export function openingLines(pageText: string, max = 320): string {
  let out = "";
  for (const s of sentences(pageText)) {
    if ((out + " " + s).trim().length > max) return out ? `${out}…` : capEnd(s, max);
    out = (out + " " + s).trim();
  }
  return out;
}
