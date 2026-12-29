"""Writes api/recordings.json: for each of the library's books, the parts of a full reading by LibriVox's volunteers.
They are in the public domain, and archive.org sends the sound itself.

    api/.venv/Scripts/python.exe tools/library-books/recordings.py

LibriVox often has a book several times. PICKED says which, by its numbers, where the plain search would choose wrongly;
several numbers are one work in several volumes. What it prints is to be read through.
"""

import json
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[2]
API = "https://librivox.org/api/feed/audiobooks/"
FIRST_FOUR = {"Meditations": "Marcus Aurelius", "Walden": "Henry David Thoreau", "The Art of War": "Sun Tzu", "The Prince": "Niccolò Machiavelli"}

# Title on our shelf -> LibriVox's numbers; [] when it has none that will do
PICKED: dict[str, list[int]] = {
    "Moby-Dick": [753],
    "Edison: His Life and Inventions": [707],
    "The Ten Books on Architecture": [3208],
    "Anna Karenina": [1545, 3273, 4311, 4488, 4495, 4544, 4625, 4585],
    "War and Peace": [722, 1016, 1253, 1626, 1698, 1834, 1973, 2088, 2465, 2562, 2813, 3028, 3207, 3668, 3859, 4016, 4104],
    "Crime and Punishment": [755],
    "Les Misérables": [894, 2614, 3158, 3608, 3762],
    "Don Quixote": [21533],
    "Mrs Dalloway": [16099],
    "On the Origin of Species": [615],
    "The Descent of Man": [4384, 4721, 4866],
    "The Histories": [2198, 2401, 3101],
    "The Conquest of Gaul": [4732],
    "The French Revolution": [16866, 16991, 17089],
    "Tao Te Ching": [419],
    "Confessions": [2601],  # the other is Outler's translation, who died in 1989
    "Essays": [5147, 6844, 7129],
    "Discourse on Method": [269],
    "Leviathan": [875, 1875],
    "A Treatise of Human Nature": [2656, 3349],
    "Thus Spoke Zarathustra": [509],
    "The Wealth of Nations": [1756, 2222, 2810, 4069],
    "The Maltese Falcon": [22259],
    "The Life of Samuel Johnson": [],  # theirs is the whole of it, ours an abridgement
}


def plain(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"^(the|a|an) ", "", re.sub(r"[^a-z0-9]+", " ", text).strip())


def ask(client: httpx.Client, **query) -> list[dict]:
    for _ in range(3):
        try:
            res = client.get(API, params={"format": "json", "extended": 1, **query})
            if res.status_code == 404:
                return []
            books = res.raise_for_status().json().get("books", [])
            return books if isinstance(books, list) else list(books.values())
        except (httpx.HTTPError, ValueError):
            continue
    raise SystemExit(f"LibriVox did not answer for {query}")


def whole(book: dict) -> bool:
    parts = book.get("sections") or []
    return book["language"] == "English" and bool(parts) and all(p.get("listen_url") and int(p.get("playtime") or 0) for p in parts)


def find(client: httpx.Client, title: str, author: str) -> list[dict]:
    pick = PICKED.get(title)
    if isinstance(pick, list):
        return [ask(client, id=number)[0] for number in pick]
    name = pick or title
    surname = plain(author).split()[-1]
    asked = re.sub(r"^(The|A|An) ", "", name).replace("’", "'")
    found = [
        b for b in ask(client, title=f"^{asked}", limit=20)
        if whole(b) and any(surname == plain(a["last_name"]).split(" ")[-1] for a in b["authors"] if a["last_name"]) and "dramatic" not in b["title"].lower()
    ]
    same = [b for b in found if re.sub(r" version \d+$", "", plain(b["title"])) == plain(name)]
    return (same or found)[:1]


def main() -> None:
    wanted = FIRST_FOUR | {b["title"]: b["author"] for b in json.loads((ROOT / "api/library_books.json").read_text(encoding="utf-8"))}
    out = {}
    with httpx.Client(timeout=40, follow_redirects=True) as client, ThreadPoolExecutor(4) as pool:
        for title, books in zip(wanted, pool.map(lambda t: find(client, *t), wanted.items())):
            parts = [
                [re.sub(r"\s+", " ", p["title"]).strip(), int(p["playtime"]), re.sub(r"^http://|^https://www\.", "https://", p["listen_url"].replace("http://www.", "https://"))]
                for b in books for p in b["sections"]
            ]
            hours = sum(p[1] for p in parts) / 3600
            print(f"{title[:36]:36} {len(parts):4} parts {hours:6.1f} h  {[(b['id'], b['title'][:60]) for b in books]}")
            if parts:
                out[title] = parts
    lines = ",\n".join(f"  {json.dumps(t, ensure_ascii=False)}: {json.dumps(p, ensure_ascii=False)}" for t, p in out.items())
    (ROOT / "api/recordings.json").write_text(f"{{\n{lines}\n}}\n", encoding="utf-8", newline="\n")
    print(len(out), "of", len(wanted))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
