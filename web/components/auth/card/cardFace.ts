/** What is printed on a library card. Missing parts show as blanks to fill. */
export type CardFace = {
  name?: string;
  email?: string;
  language?: Language;
  photo?: string | null;
  number?: string;
  /** ISO date */
  issued?: string;
};

/** The languages the answers are tuned for (docs/core.md, decision 7), each in its own script. */
export const LANGUAGES = [
  { code: "hi", label: "हिन्दी", english: "Hindi" },
  { code: "mr", label: "मराठी", english: "Marathi" },
  { code: "en", label: "English", english: "English" },
] as const;
export type Language = (typeof LANGUAGES)[number]["code"];

export const languageOf = (code: unknown) => LANGUAGES.find((l) => l.code === code);

/** A short number that is always the same for the same reader. Decoration, not a secret or a key. */
export function cardNumber(userId: string) {
  let h = 2166136261;
  for (const ch of userId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const digits = String(h % 1_000_000).padStart(6, "0");
  return `SM ${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...new Intl.Segmenter().segment(w)][0]?.segment.toUpperCase())
    .join("");
}

/** meera@example.com becomes m•••@example.com, for a list anyone passing by can read. */
export function maskEmail(email: string) {
  const at = email.lastIndexOf("@");
  return at < 1 ? email : `${email[0]}•••${email.slice(at)}`;
}
