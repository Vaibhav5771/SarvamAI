"""Writes api/library_books.json: the hall's titles whose whole text is free, and where each begins.

    curl -s --compressed -o CATALOGUE.csv https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv
    api/.venv/Scripts/python.exe tools/library-books/make.py CATALOGUE.csv TEXTS_DIR

TEXTS_DIR keeps the downloaded texts, so a second run asks Gutenberg for nothing. Add a line to BOOKS and run it again.

A book gets in only if the shelf's own title is the whole of it, and it is free in the US and in India: everybody who wrote,
translated or edited it died before 1966. Gutenberg doesn't always know when somebody died: KNOWN says so for those it doesn't.
"""

import csv
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "api"))

from ingest.gutenberg import fetch_gutenberg_text  # noqa: E402
from seed import library_pages  # noqa: E402

LAST_YEAR = 1965  # India: sixty years after the year of the author's death

KNOWN = {  # what the catalogue leaves open, checked by hand
    "Laozi": -500, "Hogarth, D. J.": 1942, "Simont": 1955, "Middlemore, S. G. C. (Samuel George Chetwynd)": 1890,
    "Forester, Thomas": 1888, "Thomson, Alexander, M.D.": 1801, "Caesar, Julius, 100 BCE-44 BCE": -44,
    "McDevitte, W. A. (William Alexander)": 1890, "Vitruvius Pollio": -15, "Lawson, Robert W. (Robert William)": 1960,
}

# title on the shelf: (Gutenberg's numbers, author in full, edition, the first words of the book itself)
BOOKS: dict[str, tuple[list[int], str, str, str]] = {
    # fiction
    "Pride and Prejudice": ([42671], "Jane Austen", "Edited by R. W. Chapman", "It is a truth universally acknowledged"),
    "Emma": ([158], "Jane Austen", "Project Gutenberg", "Emma Woodhouse, handsome"),
    "Jane Eyre": ([1260], "Charlotte Brontë", "Project Gutenberg", "There was no possibility of taking a walk"),
    "Wuthering Heights": ([768], "Emily Brontë", "Project Gutenberg", "1801—I have just returned"),
    "Middlemarch": ([145], "George Eliot", "Project Gutenberg", "Who that cares much to know"),
    "Great Expectations": ([1400], "Charles Dickens", "Project Gutenberg", "My father’s family name being Pirrip"),
    "Bleak House": ([1023], "Charles Dickens", "Project Gutenberg", "London. Michaelmas"),
    "David Copperfield": ([766], "Charles Dickens", "Project Gutenberg", "Whether I shall turn out to be the hero"),
    "Moby-Dick": ([2701], "Herman Melville", "Project Gutenberg", "Call me Ishmael."),
    "The Scarlet Letter": ([33], "Nathaniel Hawthorne", "Project Gutenberg", "A throng of bearded men"),
    "Little Women": ([514], "Louisa May Alcott", "Project Gutenberg", "“Christmas won’t be Christmas"),
    "Anna Karenina": ([1399], "Leo Tolstoy", "Translated by Constance Garnett", "Happy families are all alike"),
    "War and Peace": ([2600], "Leo Tolstoy", "Translated by Louise and Aylmer Maude", "“Well, Prince, so Genoa"),
    "Crime and Punishment": ([2554], "Fyodor Dostoevsky", "Translated by Constance Garnett", "On an exceptionally hot evening"),
    "Dead Souls": ([1081], "Nikolai Gogol", "Translated by D. J. Hogarth", "To the door of an inn"),
    "Fathers and Sons": ([47935], "Ivan Turgenev", "Translated by C. J. Hogarth", "\"Well, Peter?"),
    "Madame Bovary": ([2413], "Gustave Flaubert", "Translated by Eleanor Marx-Aveling", "We were in class when"),
    "Les Misérables": ([135], "Victor Hugo", "Translated by Isabel F. Hapgood", "In 1815, M. Charles"),
    "The Red and the Black": ([44747], "Stendhal", "Translated by Horace B. Samuel", "The little town of Verrières can pass"),
    "Don Quixote": ([996], "Miguel de Cervantes", "Translated by John Ormsby", "In a village of La Mancha"),
    "The Home and the World": ([7166], "Rabindranath Tagore", "Translated by Surendranath Tagore", "MOTHER, today there comes back"),
    "Ulysses": ([4300], "James Joyce", "Project Gutenberg", "Stately, plump Buck Mulligan"),
    "Dubliners": ([2814], "James Joyce", "Project Gutenberg", "There was no hope for him this time"),
    "Mrs Dalloway": ([71865], "Virginia Woolf", "Project Gutenberg", "Mrs. Dalloway said she would buy"),
    "The Great Gatsby": ([64317], "F. Scott Fitzgerald", "Project Gutenberg", "In my younger and more vulnerable years"),
    "Frankenstein": ([84], "Mary Shelley", "Project Gutenberg", "You will rejoice to hear"),
    "Dracula": ([345], "Bram Stoker", "Project Gutenberg", "_3 May. Bistritz._"),
    "The Portrait of a Lady": ([2833, 2834], "Henry James", "Project Gutenberg", "Under certain circumstances there are few hours"),
    "Heart of Darkness": ([219], "Joseph Conrad", "Project Gutenberg", "The Nellie, a cruising yawl"),
    "Lord Jim": ([5658], "Joseph Conrad", "Project Gutenberg", "He was an inch, perhaps two, under six feet"),
    # science
    "On the Origin of Species": ([1228], "Charles Darwin", "First edition, 1859", "When on board H.M.S."),
    "The Descent of Man": ([2300], "Charles Darwin", "Second edition", "The nature of the following work"),
    "Opticks": ([33504], "Isaac Newton", "Fourth edition", "My Design in this Book"),
    "Relativity": ([30155], "Albert Einstein", "Translated by Robert W. Lawson", "In your schooldays most of you"),
    "Micrographia": ([15491], "Robert Hooke", "Project Gutenberg", "As in _Geometry_, the most natural way"),
    "Sidereus Nuncius": ([46036], "Galileo Galilei", "Translated by Edward Stafford Carlos", "IN the present small treatise"),
    "The Insect World": ([18350], "Jean-Henri Fabre", "Translated by Bernard Miall", "Fame is the daughter of Legend"),
    "Experimental Researches in Electricity": ([14986], "Michael Faraday", "Volume 1 of 3", "1. The power which electricity of tension"),
    "The Chemical History of a Candle": ([14474], "Michael Faraday", "Edited by William Crookes", "I purpose, in return"),
    "The Voyage of the Beagle": ([944], "Charles Darwin", "Project Gutenberg", "AFTER having been twice driven back"),
    # technology
    "On the Economy of Machinery and Manufactures": ([4238], "Charles Babbage", "Project Gutenberg", "1. There exists, perhaps, no single"),
    "Passages from the Life of a Philosopher": ([57532], "Charles Babbage", "Project Gutenberg", "What is there in a name?"),
    "Experiments with Alternate Currents": ([13476], "Nikola Tesla", "A lecture of 1892", "I cannot find words to express"),
    "The Early History of the Airplane": ([25420], "Orville and Wilbur Wright", "Project Gutenberg", "Though the subject of aerial navigation"),
    "Edison: His Life and Inventions": ([820], "Frank Lewis Dyer and Thomas Commerford Martin", "Project Gutenberg", "THE year 1847 marked"),
    "The History of the Telephone": ([819], "Herbert N. Casson", "Project Gutenberg", "In that somewhat distant year 1875"),
    "The Ten Books on Architecture": ([20239], "Vitruvius", "Translated by Morris Hicky Morgan", "1. While your divine intelligence"),
    "How It Works": ([28553], "Archibald Williams", "Project Gutenberg", "If ice be heated above"),
    "The Growth of the Steam-Engine": ([35916], "Robert H. Thurston", "Project Gutenberg", "One of the greatest of modern philosophers"),
    "Lives of the Engineers": ([27710], "Samuel Smiles", "The Locomotive: George and Robert Stephenson", "In no quarter of England"),
    "My Life and Work": ([7213], "Henry Ford", "With Samuel Crowther", "We have only started on our development"),
    # history
    "The Histories": ([2707, 2456], "Herodotus", "Translated by G. C. Macaulay", "This is the Showing forth"),
    "History of the Peloponnesian War": ([7142], "Thucydides", "Translated by Richard Crawley", "Thucydides, an Athenian, wrote"),
    "The Twelve Caesars": ([6400], "Suetonius", "Translated by Alexander Thomson", "I. Julius Caesar, the Divine"),
    "The Conquest of Gaul": ([10657], "Julius Caesar", "Translated by W. A. McDevitte, with the Civil War", "I.--All Gaul is divided"),
    "The Civilization of the Renaissance in Italy": ([2074], "Jacob Burckhardt", "Translated by S. G. C. Middlemore", "This work bears the title of an essay"),
    "The French Revolution": ([1301], "Thomas Carlyle", "Project Gutenberg", "President Hénault, remarking"),
    # philosophy
    "The Republic": ([1497], "Plato", "Translated by Benjamin Jowett", "I went down yesterday to the Piraeus"),
    "Symposium": ([1600], "Plato", "Translated by Benjamin Jowett", "Concerning the things about which you ask"),
    "Nicomachean Ethics": ([8438], "Aristotle", "Translated by D. P. Chase", "Every art, and every science"),
    "Politics": ([6762], "Aristotle", "Translated by William Ellis", "As we see that every city"),
    "Discourses": ([10661], "Epictetus", "A selection, translated by George Long", "OF THE THINGS WHICH ARE IN OUR POWER"),
    "Tao Te Ching": ([216], "Laozi", "Translated by James Legge", "Ch. 1. 1. The Tao that can be trodden"),
    "The Analects": ([3330], "Confucius", "Translated by James Legge", "CHAPTER I. 1. The Master said"),
    "Confessions": ([3296], "Augustine of Hippo", "Translated by E. B. Pusey", "Great art Thou, O Lord"),
    "The Consolation of Philosophy": ([14328], "Boethius", "Translated by H. R. James", "Who wrought my studious numbers"),
    "Essays": ([3600], "Michel de Montaigne", "Translated by Charles Cotton", "The most usual way of appeasing"),
    "Discourse on Method": ([59], "René Descartes", "Translated by John Veitch", "Good sense is, of all things"),
    "Ethics": ([3800], "Baruch Spinoza", "Translated by R. H. M. Elwes", "I. By that which is self--caused"),
    "Leviathan": ([3207], "Thomas Hobbes", "Project Gutenberg", "Nature (the art whereby God"),
    "A Treatise of Human Nature": ([4705], "David Hume", "Project Gutenberg", "Nothing is more usual and more natural"),
    "Critique of Pure Reason": ([4280], "Immanuel Kant", "Translated by J. M. D. Meiklejohn", "That all our knowledge begins with experience"),
    "The Social Contract": ([46333], "Jean-Jacques Rousseau", "With the Discourses, translated by G. D. H. Cole", "I mean to inquire if"),
    "Candide": ([19942], "Voltaire", "Project Gutenberg", "In a castle of Westphalia"),
    "On Liberty": ([34901], "John Stuart Mill", "Project Gutenberg", "The subject of this Essay is not"),
    "Beyond Good and Evil": ([4363], "Friedrich Nietzsche", "Translated by Helen Zimmern", "SUPPOSING that Truth is a woman"),
    "Thus Spoke Zarathustra": ([1998], "Friedrich Nietzsche", "Translated by Thomas Common", "When Zarathustra was thirty years old"),
    "Pragmatism": ([5116], "William James", "Project Gutenberg", "In the preface to that admirable collection"),
    # business
    "The Wealth of Nations": ([3300], "Adam Smith", "Project Gutenberg", "The annual labour of every nation"),
    "Principles of Scientific Management": ([6435], "Frederick Winslow Taylor", "Project Gutenberg", "The principal object of management"),
    # biography
    "Autobiography": ([148], "Benjamin Franklin", "Edited by Charles W. Eliot", "Dear Son: I have ever had pleasure"),
    "The Life of Samuel Johnson": ([1564], "James Boswell", "Abridged by Charles G. Osgood", "Had Dr. Johnson written his own life"),
    "Parallel Lives": ([674], "Plutarch", "Dryden’s translation, revised by A. H. Clough", "As geographers, Sosius"),
    "Narrative of the Life": ([23], "Frederick Douglass", "Project Gutenberg", "I was born in Tuckahoe"),
    "Up from Slavery": ([2376], "Booker T. Washington", "Project Gutenberg", "I was born a slave on a plantation"),
    "Autobiography of a Yogi": ([7452], "Paramahansa Yogananda", "First edition, 1946", "The characteristic features of Indian culture"),
    "Eminent Victorians": ([2447], "Lytton Strachey", "Project Gutenberg", "HENRY EDWARD MANNING was born"),
    # mystery
    "A Study in Scarlet": ([244], "Arthur Conan Doyle", "Project Gutenberg", "In the year 1878 I took my degree"),
    "The Sign of the Four": ([2097], "Arthur Conan Doyle", "Project Gutenberg", "Sherlock Holmes took his bottle"),
    "The Hound of the Baskervilles": ([2852], "Arthur Conan Doyle", "Project Gutenberg", "Mr. Sherlock Holmes, who was usually very late"),
    "The Valley of Fear": ([3289], "Arthur Conan Doyle", "Project Gutenberg", "“I am inclined to think"),
    "The Moonstone": ([155], "Wilkie Collins", "Project Gutenberg", "I address these lines"),
    "The Woman in White": ([583], "Wilkie Collins", "Project Gutenberg", "This is the story of what a Woman’s"),
    "The Maltese Falcon": ([77600], "Dashiell Hammett", "Project Gutenberg", "SAMUEL SPADE’S jaw was long"),
    "Whose Body?": ([58820], "Dorothy L. Sayers", "Project Gutenberg", "“Oh, damn!” said Lord Peter"),
    "The Innocence of Father Brown": ([204], "G. K. Chesterton", "Project Gutenberg", "Between the silver ribbon of morning"),
    "Trent’s Last Case": ([2568], "E. C. Bentley", "Project Gutenberg", "Between what matters and what seems to matter"),
    "The Mystery of the Yellow Room": ([1685], "Gaston Leroux", "Project Gutenberg", "It is not without a certain emotion"),
    "The Lodger": ([2014], "Marie Belloc Lowndes", "Project Gutenberg", "Robert Bunting and Ellen his wife"),
    "The Thirty-Nine Steps": ([558], "John Buchan", "Project Gutenberg", "I returned from the City about three"),
    "The Mystery of Edwin Drood": ([564], "Charles Dickens", "Project Gutenberg", "An ancient English Cathedral"),
}


def died(person: str) -> int | None:
    name = re.sub(r"\s*\[[^\]]*\]$", "", person.strip())
    if name in KNOWN:
        return KNOWN[name]
    m = re.search(r"(?:-|, )(\d{1,4})\??( BCE)?$", name)
    return None if m is None else -int(m[1]) if m[2] else int(m[1])


def text_of(number: int, kept: Path) -> str:
    file = kept / f"{number}.txt"
    if not file.exists():
        file.write_text(fetch_gutenberg_text(number), encoding="utf-8", newline="\n")
        time.sleep(2)  # Gutenberg asks programs to go slowly
    return file.read_text(encoding="utf-8").lstrip("\ufeff")


def main(catalogue: Path, kept: Path) -> None:
    csv.field_size_limit(10**9)
    with catalogue.open(encoding="utf-8") as f:
        people = {row["Text#"]: row["Authors"] for row in csv.DictReader(f)}
    shelves = {t for books in json.loads((ROOT / "api/hall_books.json").read_text(encoding="utf-8")).values() for t, _ in books}
    kept.mkdir(parents=True, exist_ok=True)
    out, wrong = [], []
    for title, (numbers, author, edition, starts) in BOOKS.items():
        if title not in shelves:
            wrong.append(f"{title}: not on a shelf")
        for number in numbers:
            for person in people.get(str(number), "").split(";"):
                year = died(person)
                if year is None or year > LAST_YEAR:
                    wrong.append(f"{title}: when did {person.strip() or 'its author'} die? ({year})")
        texts = [text_of(n, kept) for n in numbers]
        if any(re.search(r"copyrighted Project Gutenberg", t[:3000], re.I) for t in texts):
            wrong.append(f"{title}: Gutenberg's copy is copyrighted")
        pages = library_pages(texts)
        at = next((n for n, p in enumerate(pages, 1) if starts in p), None)
        if at is None:
            wrong.append(f"{title}: its first words are nowhere: {starts}")
        else:
            page = pages[at - 1]
            print(f"{title[:34]:34} {len(pages):5} pages, longest {max(map(len, pages)):5}, begins on {at:4}: {page[page.find(starts):][:60]!r}")
        out.append({"title": title, "gutenberg": numbers, "author": author, "edition": edition, "starts": starts})
    if wrong:
        sys.exit("\n".join(wrong))
    lines = ",\n".join("  " + json.dumps(b, ensure_ascii=False) for b in out)
    (ROOT / "api/library_books.json").write_text(f"[\n{lines}\n]\n", encoding="utf-8", newline="\n")
    print(len(out), "books")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sys.stdout.reconfigure(encoding="utf-8")
    main(Path(sys.argv[1]), Path(sys.argv[2]))
