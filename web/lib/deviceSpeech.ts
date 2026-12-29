"use client";

// Many Windows Chrome installs ship no mr-IN voice at all (Edge/Android
// usually do). Inspected at runtime, never assumed -- falls back toward a
// language more likely to exist rather than failing silently.
const FALLBACK_CHAIN: Record<string, string[]> = {
  "mr-IN": ["mr-IN", "hi-IN", "en-IN"],
  "hi-IN": ["hi-IN", "en-IN"],
  "en-IN": ["en-IN"],
  "od-IN": ["or-IN"],
};

// Smriti is a woman, but a browser doesn't say whether a voice is: only the names tell. These are the voices
// of Windows, Edge, macOS and Chrome in our languages and in English.
const WOMEN = /\b(female|heera|neerja|kalpana|swara|aarohi|tanishaa|dhwani|sapna|sobhana|subhasini|vaani|pallavi|shruti|zira|aria|jenny|michelle|ana|emma|ava|hazel|susan|libby|sonia|maisie|natasha|catherine|clara|linda|samantha|karen|moira|tessa|fiona|victoria|allison|lekha|veena|isha|vani|geeta|soumya|ananya|aashi|kavya|piya)(multilingual|expressive)?\b|^google (us english|हिन्दी)/i;
const MEN = /\b(male|aarav|kunal|rehaan|arjun|ravi|prabhat|hemant|madhur|manohar|bashkar|niranjan|gagan|midhun|sukant|ojas|valluvar|mohan|david|mark|guy|christopher|eric|roger|steffan|brian|andrew|george|ryan|thomas|william|james|liam|richard|sean|connor|mitchell|rishi|daniel|alex|fred|albert|ralph|junior|bruce|tom|aaron|arthur|gordon|lee|oliver|eddy|reed|rocko|grandpa)(multilingual|expressive)?\b/i;

/** The first language of `chain` that a woman speaks here. One whose name says nothing (Android's) will do
 * where no woman is known; a man never does. */
export function womansVoice<V extends { name: string; lang: string }>(voices: V[], chain: string[]): { voice: V; lang: string } | null {
  for (const lang of chain) {
    const codes = voices.map((v) => v.lang.replace("_", "-")); // Android writes hi_IN
    const near = [
      ...voices.filter((_, i) => codes[i] === lang),
      ...voices.filter((_, i) => codes[i] !== lang && codes[i].split("-")[0] === lang.split("-")[0]),
    ];
    const voice = near.find((v) => WOMEN.test(v.name)) ?? near.find((v) => !MEN.test(v.name));
    if (voice) return { voice, lang };
  }
  return null;
}

function getVoicesAsync(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const existing = synth.getVoices();
    if (existing.length > 0) {
      resolve(existing);
      return;
    }
    // Chrome loads voices asynchronously; getVoices() can race ahead of it.
    synth.onvoiceschanged = () => resolve(synth.getVoices());
  });
}

/** Speaks `text` via the browser's own voices -- the production fallback
 * when Sarvam TTS is unavailable (dev engine, or a 402/429). Returns the
 * language actually used, in case the caller wants to log the degrade. */
export async function speakWithDeviceVoice(
  text: string,
  languageCode: string,
): Promise<string> {
  if (typeof window === "undefined" || !window.speechSynthesis) return languageCode;

  const synth = window.speechSynthesis;
  const voices = await getVoicesAsync();
  const chain = FALLBACK_CHAIN[languageCode] ?? [languageCode] /* an English voice can't read the other scripts at all */;

  const found = womansVoice(voices, chain);
  synth.cancel();
  if (!found) {
    console.warn(`device TTS: no woman's voice for ${languageCode}, staying silent`);
    return languageCode; // the words are on the screen; the browser's own pick could be a man
  }
  const { voice: chosen, lang: chosenLang } = found;

  if (chosenLang !== languageCode) {
    console.warn(`device TTS: no voice for ${languageCode}, falling back to ${chosenLang}`);
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = chosen;
  utterance.lang = chosenLang;
  await new Promise<void>((resolve) => {
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    synth.speak(utterance);
  });
  return chosenLang;
}
