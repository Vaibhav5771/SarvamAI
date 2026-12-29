/** The languages of the app, each in its own script: the eleven that Sarvam both answers in and says aloud.
    api/languages.py has the same ones. The first three have buttons of their own; the others are under "More". */
export const LANGUAGES = [
  { code: "hi-IN", label: "हिंदी", name: "Hindi" },
  { code: "mr-IN", label: "मराठी", name: "Marathi" },
  { code: "en-IN", label: "English", name: "English" },
  { code: "bn-IN", label: "বাংলা", name: "Bengali" },
  { code: "gu-IN", label: "ગુજરાતી", name: "Gujarati" },
  { code: "kn-IN", label: "ಕನ್ನಡ", name: "Kannada" },
  { code: "ml-IN", label: "മലയാളം", name: "Malayalam" },
  { code: "od-IN", label: "ଓଡ଼ିଆ", name: "Odia" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ", name: "Punjabi" },
  { code: "ta-IN", label: "தமிழ்", name: "Tamil" },
  { code: "te-IN", label: "తెలుగు", name: "Telugu" },
] as const;

export type Language = (typeof LANGUAGES)[number];
export type LanguageCode = Language["code"];
/** How a reader's account and library card keep it. */
export type LanguageId = "hi" | "mr" | "en" | "bn" | "gu" | "kn" | "ml" | "od" | "pa" | "ta" | "te";

export const MAIN = LANGUAGES.slice(0, 3);
export const MORE = LANGUAGES.slice(3);
/** English first, as the books are in it. */
export const NARRATED = [MAIN[2], MAIN[0], MAIN[1], ...MORE];

export const idOf = (code: LanguageCode) => code.slice(0, 2) as LanguageId;
export const languageOf = (id: unknown): Language | undefined => LANGUAGES.find((l) => idOf(l.code) === id);
/** For a `lang` attribute, and for the browser's own voices. Only Sarvam calls Odia "od". */
export const tagOf = (code: LanguageCode) => (code === "od-IN" ? "or-IN" : code);

// Unicode gives each of these scripts 128 places, one after the other. Marathi can't be told from Hindi by its letters.
const SCRIPTS = ["hi", "bn", "pa", "gu", "or", "ta", "te", "kn", "ml"];
/** The language a text is written in, by its first Indian letter; undefined when it has none.
    The danda (।) is not counted: Bengali, Odia and others share it with Hindi. */
export function scriptOf(text: string): string | undefined {
  const letter = /[\u0900-\u0963\u0966-\u0D7F]/.exec(text);
  return letter ? SCRIPTS[(letter[0].charCodeAt(0) - 0x900) >> 7] : undefined;
}
