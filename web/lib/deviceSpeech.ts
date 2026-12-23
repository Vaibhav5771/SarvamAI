"use client";

// Many Windows Chrome installs ship no mr-IN voice at all (Edge/Android
// usually do). Inspected at runtime, never assumed -- falls back toward a
// language more likely to exist rather than failing silently.
const FALLBACK_CHAIN: Record<string, string[]> = {
  "mr-IN": ["mr-IN", "hi-IN", "en-IN"],
  "hi-IN": ["hi-IN", "en-IN"],
  "en-IN": ["en-IN"],
};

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
  const chain = FALLBACK_CHAIN[languageCode] ?? [languageCode, "en-IN"];

  let chosen: SpeechSynthesisVoice | undefined;
  let chosenLang = chain[chain.length - 1];
  for (const candidate of chain) {
    chosen = voices.find((voice) => voice.lang === candidate);
    if (!chosen) {
      const prefix = candidate.split("-")[0];
      chosen = voices.find((voice) => voice.lang.startsWith(prefix));
    }
    if (chosen) {
      chosenLang = candidate;
      break;
    }
  }

  if (chosenLang !== languageCode) {
    console.warn(`device TTS: no voice for ${languageCode}, falling back to ${chosenLang}`);
  }

  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  if (chosen) utterance.voice = chosen;
  utterance.lang = chosenLang;
  await new Promise<void>((resolve) => {
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    synth.speak(utterance);
  });
  return chosenLang;
}
