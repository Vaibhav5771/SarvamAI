# Smriti walkthrough video: script and recording plan

## Context

Submission for the Sarvam Year-End Hackathon, "Read More Books" track. Submissions close 30 Dec 2026, which is tomorrow.
The video shows one unbroken journey: sign in, enter the hall, Smriti guides, a book is read and questioned, then
audiobooks. English voiceover, Hindi questions to Smriti, Google sign-in with a spare Gmail.

**Length: 2:07.** The guidelines ask for about 2 minutes, with no hard limit. If it runs long, cut scene 6 first, never 5a to 5c.

## What matters most, in order

1. A Hindi question, a Hindi answer, and the exact sentence lighting up on the page.
2. Smriti turning the question back to the reader, and saving what was understood.
3. A refusal when the book doesn't say it.
4. The walk through the 3D hall with Smriti guiding.
5. Audiobooks. Short.

Items 1 to 3 get about 60 seconds, half the video. They are the product; the hall is why people stay watching.

## Before recording

- **Choose which build to film.** The live site is at the 27 Dec commit. Languages, portraits, the extra readable books and free
  recordings are not live yet. Push them to `master` first, check the live site, then film that, so judges see what the video shows.
- **Spare Gmail, never used on Smriti.** A new account is asked its language by Smriti; a used one isn't. Each full retake of
  scene 3 needs another new account or the guest card.
- **Clean browser profile:** no bookmarks bar, no extensions, notifications off, full screen (F11), zoom 100%.
- **Headphones on**, so Smriti doesn't hear herself.
- **Credits:** check the Sarvam balance. Rehearsals cost money; a spoken turn is about ₹1.45.
- **Rehearse the two Meditations questions.** Fair questions are sometimes refused in Indian languages. Use wording that passes.
- Don't film the solar system. It is still waiting for your approval.

## How to record

- **Tool:** OBS Studio, 1920x1080, 60 fps, MP4 (record as MKV, then remux).
- **Two audio tracks:** desktop audio (Smriti) and microphone (your Hindi questions).
- **Voiceover last,** in a quiet room, over the edited picture. Never narrate while recording the screen.
- **Record each scene as its own take.** Move the mouse slowly, and hold still for 2 seconds at the start and end of every take.
- **In the edit:** cut loading and waiting to about 1 second, lower music under all speech (or use none), add English captions
  for everything, Hindi included. Zoom in on the lit sentence.

## Script

`VO` is your voiceover. `ASK` is what you say to Smriti on camera. Where Smriti speaks, you stay silent.

| # | Time | On screen | Audio |
|---|---|---|---|
| 1 | 0:00–0:10 | Hook: open book, Smriti's sphere, one sentence lights up | **VO:** "You read in English, but think in Hindi. In Smriti, the book answers in your language, and shows you the line." |
| 2 | 0:10–0:20 | Library exterior at golden hour, Continue with Google, card stamped, doors open, walk in | **VO:** "Sign in with Google, get your library card, and walk in." |
| 3 | 0:20–0:35 | Sphere flies from its stand, asks your language, you tap Hindi, she introduces the hall | **VO** (before she speaks): "There is no menu to learn. Smriti asks your language, then guides you." Then let her talk for about 8 seconds, and cut. |
| 4 | 0:35–0:45 | Ask Smriti, cut to the Philosophy cabinet, pick *Meditations*, it opens in your hands | **ASK:** "मुझे दर्शन वाली अलमारी तक ले चलो।" **VO:** "Take a book, and it opens like a real one." |
| 5a | 0:45–1:13 | Read Book, panel opens, start the call, ask; answer plays, sentence lights up | **ASK:** "गुस्सा आए तो क्या करना चाहिए?" **VO** (after the answer): "The answer comes from this book, and that lit sentence is the proof." |
| 5b | 1:13–1:31 | She asks you something back; you answer; "Saved to what you understand" appears | **ASK** (your reply): "अगली बार गुस्सा आने पर मैं जवाब देने से पहले थोड़ा रुकूँगा।" **VO:** "Then she turns the question to you. Explaining it is how you remember it." |
| 5c | 1:31–1:43 | Ask something not in the book; she declines | **ASK:** "क्रिकेट वर्ल्ड कप किसने जीता?" **VO:** "If the book doesn't say it, she doesn't make it up." |
| 6 | 1:43–1:58 | Listen as Audiobook, cut to the desk, headphones on, tablet plays; change language | **VO:** "Too tired to read? Listen in any of eleven languages, and stop to ask about what you heard." Leave 5 seconds of the narration audible. |
| 7 | 1:58–2:07 | Back to the doors, sphere in frame; end card with name and URL | **VO:** "Built on Sarvam: it hears you, answers, speaks and checks itself. Smriti. Read more, and remember it." |

End card: **Smriti**, smriti-library.vercel.app, "Guest card under Log in".

## Voiceover delivery

About 130 words in 2 minutes, so speak slowly and leave silence. Short sentences, no feature lists, no apologising for
loading. Let the first Hindi answer play in full: it is the most convincing 15 seconds in the video.

## Final checks

- Run one full rehearsal on the build you film, timing each scene against the table.
- Check that both Hindi questions give a cited answer and the cricket one is refused.
- Watch the export once muted (captions carry it) and once on a phone (the lit sentence is readable).
- Confirm no personal or work email, API key or browser tab is visible in any frame.
- Final length is about 2 minutes.
