# Smriti

A 3D library where you talk to a book in your own language, and it answers from its own pages and shows you the line.

*Smriti* (स्मृति) means memory. Built for the Sarvam Year-End Hackathon 2026, track **Read More Books**.

**Try it: https://smriti-library.vercel.app**

No sign-up needed: choose **Log in**, pick **Guest reader**, then **Take the guest card**. Use Chrome on a computer, with headphones, and allow
the microphone.

## The problem

Many Indian readers read in English but think in Hindi, Marathi, Tamil or another language. Hard books get abandoned halfway, and what is read is
soon forgotten. Smriti lets you ask a book about itself aloud, in your language, and then makes you explain the idea back, which is how it stays.

## What it does

- **Walk into a library.** Smriti, a voice guide, asks your language and takes you to a shelf.
- **Read.** 105 classics from Project Gutenberg open in your hands. You can also bring your own PDF.
- **Ask aloud.** A hands-free call: just talk, and speak over her to interrupt. She answers from the book, and the sentence she used lights up on the page.
- **Get an honest no.** If the pages don't support an answer, she says so instead of inventing one.
- **Be asked back.** Smriti asks you to apply the idea to your own life, judges your reply, and saves what you understood.
- **Listen.** Sit down at the audiobook desk, and stop to ask about what you just heard. 92 of the books also have a free LibriVox recording in English.

A question to try in *Meditations*, on the Philosophy shelves: "गुस्सा आए तो क्या करना चाहिए?" (What should I do when I get angry?)

## Languages

Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, Odia and English.

## Sarvam products used

| Product | What it does here | Code |
|---|---|---|
| Saaras v4, speech-to-text | Hears the reader live during a call | [api/routes/listen.py](api/routes/listen.py) |
| Sarvam-105B Conversations | Answers from the book, guides the library, translates audiobook pages, writes book summaries | [api/answer.py](api/answer.py), [api/hall_guide.py](api/hall_guide.py) |
| Sarvam Prism, Decisions API | Checks that the pages support an answer, tells a question from a reply, scores what the reader understood | [api/gate.py](api/gate.py), [api/intent.py](api/intent.py), [api/score.py](api/score.py) |
| Bulbul v4 Flash, text-to-speech | Smriti's voice and the audiobook narrators. Bulbul v3 covers a few voices | [api/speech.py](api/speech.py), [api/languages.py](api/languages.py) |
| Doc AI Parse | Reads scanned PDFs | [api/ingest/scan.py](api/ingest/scan.py) |
| EmbeddingGemma 2, through Sarvam's API | Finds the pages closest to a question | [api/embed.py](api/embed.py) |

## How an answer is made

1. Saaras turns speech into text, and Prism decides whether it is a question, a reply or a request.
2. The question is compared with every page of the book, and the closest pages are taken.
3. Prism judges whether those pages support an answer. If not, Smriti refuses, before the chat model is called. A question about the whole book
   skips this step: its answer must quote the pages word for word instead.
4. Sarvam-105B answers from those pages and quotes the sentence it used, which lights up on the page.
5. Bulbul speaks the answer, and then the question back to the reader.

The web app is Next.js with Three.js, on Vercel. The API is FastAPI with SQLite, on Google Cloud. Signing in is by Clerk.

## Run it yourself

You need Python 3.12, Node.js 24, a [Sarvam API key](https://dashboard.sarvam.ai) and a free [Clerk](https://clerk.com) application.

**API**, in one terminal:

```bash
cd api
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env           # then fill in SARVAM_API_KEY and CLERK_SECRET_KEY
uvicorn main:app --port 8000
```

The first start downloads the books from Project Gutenberg. The first four come before the server answers, the others over some minutes while it runs.

**Web app**, in another terminal:

```bash
cd web
npm ci
cp .env.example .env.local     # then fill in the two Clerk keys, of the same application
npm run dev
```

Open http://localhost:3000.

By default Smriti speaks with the browser's own voice, which costs nothing. For Sarvam's voices, set `TTS_ENGINE=sarvam` in `api/.env`. Listening always
uses Saaras, and answers always use Sarvam's models, so both need credits.

## Tests

```bash
cd api && python -m pytest -m "not network"
cd web && npx tsc --noEmit && npm run lint && node --test $(find features lib -name '*.test.mjs')
```

Every push runs them, and what passes on `master` goes live. See [deploy/README.md](deploy/README.md).

## Limits

- The public site may spend ₹50 a day on Sarvam, for all readers together. After that, new answers and new narration wait until the next day (UTC).
  Reading goes on.
- A PDF with text may have up to 600 pages, a scanned one up to 50.
- Fair questions are still sometimes refused, more often in Indian languages than in English. Asking in other words usually helps.
- No native speaker has checked Smriti's fixed lines in the eight languages beyond English, Hindi and Marathi yet.

## More

- [docs/core.md](docs/core.md): the decisions, the costs and why
- [web/features/library3d/README.md](web/features/library3d/README.md): how the 3D library works

## Team

- Vaibhav Pardeshi, [@Vaibhav5771](https://github.com/Vaibhav5771)
- Divya Pardeshi, [@divyapradeshi-dotcom](https://github.com/divyapradeshi-dotcom)

## Credits

Books from [Project Gutenberg](https://www.gutenberg.org), recordings by [LibriVox](https://librivox.org) volunteers. Portraits from Wikimedia Commons
([credits](web/public/library/portraits/credits.txt)), planet surfaces by Solar System Scope, CC BY 4.0 ([credits](web/public/library/planets/credits.txt)).
