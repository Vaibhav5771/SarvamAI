/** A portrait for a reader with no photo of their own, always the same for the same seed.
    DiceBear (MIT) draws it here in the browser, in Zoish's "Notionists" style (CC0), so nothing
    about the reader is sent anywhere. Import this lazily: the style is some 60 kB. */
import { Avatar, Style } from "@dicebear/core/lite";
import notionists from "@dicebear/styles/notionists.json";

export const drawnPhoto = (seed: string) => new Avatar(new Style(notionists), { seed }).toDataUri();
