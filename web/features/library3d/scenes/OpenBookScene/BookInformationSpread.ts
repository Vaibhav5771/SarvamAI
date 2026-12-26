import { stampCover } from "../InteriorScene/bookModel";
import type { Book } from "../InteriorScene/books";
import { type Mark, PAGE_HEIGHT, type Printed, touches, TYPE } from "./bookPages";
import { letters, type Line } from "./typeset";

const INK = "#17100a";
const SOFT = "#54432f";
const RED = "#8a3324"; // the second ink of an old press, for small ornaments

type Ink = CanvasRenderingContext2D;
type Look = { family: string; /** the colour of its cloth */ cloth: string; /** the wash behind a cited sentence, and the rule beside it */ amber: { wash: string; rule: string } };

/** Ivory paper with a little life in it. `outer` is the side away from the gutter. */
function paper(c: Ink, W: number, H: number, outer: "left" | "right") {
  c.fillStyle = "#f4e7ca";
  c.fillRect(0, 0, W, H);
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    c.fillStyle = r() < 0.5 ? "rgba(120,92,52,.035)" : "rgba(255,253,244,.09)";
    c.fillRect(r() * W, r() * H, 2 + r() * 16, 1 + r() * 2);
  }
  // age gathers at the edges the air reaches
  const x = outer === "left" ? 0 : W;
  const side = c.createLinearGradient(x, 0, outer === "left" ? W * 0.12 : W * 0.88, 0);
  const ends = c.createLinearGradient(0, 0, 0, H);
  for (const [g, stops] of [[side, [[0, 0.13], [1, 0]]], [ends, [[0, 0.09], [0.05, 0], [0.95, 0], [1, 0.09]]]] as const) {
    for (const [at, a] of stops) g.addColorStop(at, `rgba(150,112,60,${a})`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
}

/** Two rules with a lozenge between them. */
function ornament(c: Ink, x: number, y: number, half: number) {
  c.fillStyle = RED;
  c.fillRect(x - half, y - 1, half - 16, 2);
  c.fillRect(x + 16, y - 1, half - 16, 2);
  c.beginPath();
  for (const [dx, dy] of [[0, -8], [8, 0], [0, 8], [-8, 0]]) c.lineTo(x + dx, y + dy);
  c.fill();
}

function folio(c: Ink, W: number, text: string, family: string) {
  c.font = `500 26px ${family}`;
  c.fillStyle = SOFT;
  c.textAlign = "center";
  c.fillText(text, W / 2, PAGE_HEIGHT - 66);
}

/** The amber of a cited sentence, behind the words it covers on one line. `xs` is where each word starts. */
function light(c: Ink, y: number, line: Line, words: string[], xs: number[], marks: Mark[], amber: Look["amber"]) {
  for (const m of marks) {
    if (!touches(line, m)) continue;
    let at = line.at ?? 0;
    const lit = words.flatMap((w, i) => {
      const from = at;
      at += letters(w);
      return at > m.from && from < m.to ? [i] : [];
    });
    if (!lit.length) continue;
    const [first, last] = [lit[0], lit[lit.length - 1]];
    const [x0, x1] = [xs[first] - 9, xs[last] + c.measureText(words[last]).width + 6];
    c.globalAlpha = m.active ? 1 : 0.45;
    c.fillStyle = amber.wash;
    // Twice: this paper is yellow already, under a warm lamp.
    for (let k = 0; k < 2; k++) c.fillRect(x0, y - TYPE.size * 1.02, x1 - x0, TYPE.lead * 0.96);
    c.fillStyle = amber.rule;
    c.fillRect(x0 - 5, y - TYPE.size * 1.02, 5, TYPE.lead * 0.96);
    c.globalAlpha = 1;
  }
}

/** Lines of text from `y` down, stretched to both margins as a printer would. */
function body(c: Ink, W: number, y: number, lines: Line[], family: string, italic = false, marks: Mark[] = [], amber?: Look["amber"]) {
  const [x0, wide] = [W * TYPE.side, W * (1 - 2 * TYPE.side)];
  const font = `${italic ? "italic " : ""}${TYPE.weight} ${TYPE.size}px ${family}`;
  for (const line of lines) {
    const { text, head, first, last } = line;
    if (head) {
      c.font = `500 ${TYPE.size * 0.86}px ${family}`;
      c.letterSpacing = "3px";
      c.fillStyle = INK;
      c.textAlign = "center";
      c.fillText(text, W / 2, y, wide);
      c.letterSpacing = "0px";
    } else if (text) {
      c.font = font;
      c.fillStyle = INK;
      c.textAlign = "left";
      const x = x0 + (first ? TYPE.indent : 0);
      const room = wide - (first ? TYPE.indent : 0);
      const words = text.split(" ");
      const own = c.measureText(text).width;
      const loose = last || words.length < 3 || own < room * 0.6;
      const gap = loose ? c.measureText(" ").width : (room - words.reduce((sum, w) => sum + c.measureText(w).width, 0)) / (words.length - 1);
      let at = x;
      const xs = words.map((w) => {
        const here = at;
        at += c.measureText(w).width + gap;
        return here;
      });
      if (amber) light(c, y, line, words, xs, marks, amber);
      c.fillStyle = INK;
      if (loose) c.fillText(text, x, y, room);
      else words.forEach((w, i) => c.fillText(w, xs[i], y));
    }
    y += TYPE.lead;
  }
  return y;
}

/** Names on the left, what they are on the right, a hairline between rows. */
function table(c: Ink, W: number, y: number, rows: [string, string][], family: string) {
  const [x0, x1] = [W * 0.15, W * 0.85];
  for (const [name, value] of rows) {
    c.fillStyle = "rgba(90,66,40,.28)";
    c.fillRect(x0, y - 43, x1 - x0, 1.5);
    c.textAlign = "left";
    c.fillStyle = SOFT;
    c.font = `italic 500 29px ${family}`;
    c.fillText(name, x0, y);
    c.textAlign = "right";
    c.fillStyle = INK;
    c.font = `500 30px ${family}`;
    c.fillText(value, x1, y, (x1 - x0) * 0.68);
    y += TYPE.lead * 1.35;
  }
  return y;
}

/** A title over as few lines as it needs, no larger than `size`. Returns where it ends. */
function title(c: Ink, W: number, y: number, text: string, size: number, room: number, family: string) {
  c.textAlign = "center";
  c.fillStyle = INK;
  let lines: string[];
  for (;;) {
    c.font = `500 ${size}px ${family}`;
    lines = [""];
    for (const word of text.split(" ")) {
      const next = `${lines[lines.length - 1]} ${word}`.trim();
      if (c.measureText(next).width <= W * 0.76 || !lines[lines.length - 1]) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    if (size < 30 || (lines.length * size * 1.18 <= room && lines.every((l) => c.measureText(l).width <= W * 0.8))) break;
    size *= 0.93;
  }
  for (const line of lines) {
    c.fillText(line, W / 2, y + size * 0.8);
    y += size * 1.18;
  }
  return y;
}

/** The library's own two pages about a book, and the book's own text, set and printed on a page. */
export function printPage(c: Ink, W: number, page: Printed | undefined, verso: boolean, book: Book, { family, cloth, amber }: Look) {
  const H = PAGE_HEIGHT;
  c.textBaseline = "alphabetic";
  paper(c, W, H, verso ? "left" : "right");
  if (!page) return;
  const { record } = page;
  switch (page.kind) {
    case "half": {
      const end = title(c, W, H * 0.3, record.title, 62, 260, family);
      ornament(c, W / 2, end + 46, 90);
      return;
    }
    case "facts": {
      // a small print of its own cover
      const [w, y] = [W * 0.36, 118];
      const h = (w * book.h) / book.d;
      c.save();
      c.translate((W - w) / 2, y);
      c.shadowColor = "rgba(50,32,14,.45)";
      c.shadowBlur = 22;
      c.shadowOffsetY = 9;
      c.fillStyle = cloth;
      c.fillRect(0, 0, w, h);
      c.shadowColor = "transparent";
      c.fillStyle = "rgba(0,0,0,.16)";
      c.fillRect(w * 0.045, 0, 4, h);
      stampCover(c, w, h, book, family);
      c.restore();
      c.textBaseline = "alphabetic";
      let at = title(c, W, y + h + 62, record.title, 66, 200, family);
      c.font = `italic 500 37px ${family}`;
      c.fillStyle = SOFT;
      c.fillText(record.author, W / 2, at + 34, W * 0.78);
      at += 86;
      ornament(c, W / 2, at, 90);
      table(c, W, Math.max(at + 88, H - 150 - page.rows.length * TYPE.lead * 1.35), page.rows, family);
      folio(c, W, "ii", family);
      return;
    }
    case "about": {
      let y = TYPE.top;
      title(c, W, y - 14, "About This Book", 52, 80, family);
      ornament(c, W / 2, y + 88, 90);
      y += TYPE.lead * 3.4;
      if (page.quote) {
        c.font = `500 25px ${family}`;
        c.letterSpacing = "4px";
        c.fillStyle = SOFT;
        c.textAlign = "center";
        c.fillText("IT BEGINS", W / 2, y);
        c.letterSpacing = "0px";
        y += TYPE.lead * 1.3;
      }
      y = body(c, W, y, page.lines, family, page.quote);
      if (page.rows.length) table(c, W, Math.max(y + 44, H - 150 - page.rows.length * TYPE.lead * 1.35), page.rows, family);
      folio(c, W, "iii", family);
      return;
    }
    case "text":
      c.font = `italic 500 26px ${family}`;
      c.fillStyle = SOFT;
      c.textAlign = "center";
      c.fillText(verso ? record.author : record.title, W / 2, 84, W * 0.78);
      body(c, W, TYPE.top + 12, page.lines, family, false, page.marks, amber);
      folio(c, W, page.folio, family);
  }
}
