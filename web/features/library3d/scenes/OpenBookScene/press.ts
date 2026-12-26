import * as THREE from "three";

import type { Book } from "../InteriorScene/books";
import { printPage } from "./BookInformationSpread";
import { PAGE_HEIGHT, type Printed } from "./bookPages";

const KEPT = 10; // sheets in memory: the open spread, the ones on both sides of it, and a few more

type Sheet = { texture: THREE.CanvasTexture<HTMLCanvasElement>; page: Printed | undefined; family: string; used: number };

/** Prints pages when they are first looked at, keeps the latest few, and prints one again when its content changes. */
export class Press {
  private sheets = new Map<number, Sheet>();
  private clock = 0;
  pages: Printed[] = [];
  family = "serif";

  constructor(private book: Book, private width: number, private cloth: string) {}

  /** The paper for page `no`; the first page is 0 and lies on the right. */
  sheet(no: number): THREE.Texture {
    const page = this.pages[no];
    let sheet = this.sheets.get(no);
    if (!sheet) {
      const old = this.sheets.size >= KEPT ? [...this.sheets].reduce((a, b) => (b[1].used < a[1].used ? b : a)) : null;
      if (old) this.sheets.delete(old[0]);
      sheet = old?.[1] ?? { texture: this.blank(), page: undefined, family: "", used: 0 };
      sheet.family = "";
      this.sheets.set(no, sheet);
    }
    sheet.used = ++this.clock;
    if (sheet.page !== page || sheet.family !== this.family) {
      const c = sheet.texture.image.getContext("2d");
      const css = getComputedStyle(document.documentElement);
      const amber = { wash: css.getPropertyValue("--citation"), rule: css.getPropertyValue("--citation-rule") };
      if (c) printPage(c, this.width, page, no % 2 === 1, this.book, { family: this.family, cloth: this.cloth, amber });
      Object.assign(sheet, { page, family: this.family });
      sheet.texture.needsUpdate = true;
    }
    return sheet.texture;
  }

  private blank() {
    const canvas = document.createElement("canvas");
    canvas.width = this.width;
    canvas.height = PAGE_HEIGHT;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  }

  dispose() {
    for (const { texture } of this.sheets.values()) texture.dispose();
    this.sheets.clear();
  }
}
