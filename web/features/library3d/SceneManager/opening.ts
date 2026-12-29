/** How much of the hall has come. Kept free of three, as the page that shows it is there before three is. */

let awaited: ReadonlySet<string> = new Set();
const come = new Set<string>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export const opening = {
  /** Every file the hall needs, known before the first is asked for: a total that grew on the way would make the number fall. */
  expect(files: string[]) {
    awaited = new Set(files);
    tell();
  },
  /** Told of every file that arrives, also of those the hall doesn't wait for, and of some twice. */
  arrived(file: string) {
    if (!awaited.has(file) || come.has(file)) return;
    come.add(file);
    tell();
  },
  /** After a failure all of them are asked for again. */
  forget() {
    come.clear();
    tell();
  },
  /** In whole percent. Never 100: with every file here, the hall still has to be drawn. */
  percent: () => (awaited.size ? Math.min(99, Math.floor((come.size / awaited.size) * 100)) : 0),
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
