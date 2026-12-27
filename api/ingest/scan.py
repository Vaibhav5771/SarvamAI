"""PDFs that are pictures of pages, read by Sarvam's Document AI. It costs about
₹0.44 a page, so this is only ever asked for what has no text of its own."""

import io
import json
import time
import zipfile
from collections.abc import Callable, Iterator

import httpx
import pypdfium2 as pdfium

from ingest.pdf import PDF_LOCK, Page, Unreadable
from sarvam import get_client as _get_client

MOST_PAGES = 50
PER_JOB = 20  # Parse takes no more
WAIT_S = 180
POLL_S = 1.5
DONE = {"completed", "partially_completed", "failed", "rejected"}
NOT_TEXT = {"header", "footer", "page-header", "page-footer", "page-number", "image", "picture"}


def _parts(doc: pdfium.PdfDocument) -> Iterator[tuple[int, bytes]]:
    for start in range(0, len(doc), PER_JOB):
        with PDF_LOCK:
            part = pdfium.PdfDocument.new()
            part.import_pages(doc, list(range(start, min(start + PER_JOB, len(doc)))))
            out = io.BytesIO()
            part.save(out)
            part.close()
        yield start, out.getvalue()


def _parse(data: bytes) -> dict[int, str]:
    """The text of each page of one part, by its number there, from 1."""
    client = _get_client()
    job = client.doc_ai.parse(
        file=[("book.pdf", io.BytesIO(data), "application/pdf")],  # never the reader's own file name
        language="en-IN",
        request_options={"additional_body_parameters": {"output_format": "md"}},
    )
    until = time.monotonic() + WAIT_S
    while (status := client.doc_ai.get_status(job_id=job.job_id).status.lower()) not in DONE:
        if time.monotonic() > until:
            raise Unreadable("sarvam")
        time.sleep(POLL_S)
    if status not in ("completed", "partially_completed"):
        raise Unreadable("sarvam")
    archive = httpx.get(client.doc_ai.get_download_url(job_id=job.job_id).url, timeout=60)
    archive.raise_for_status()
    pages = {}
    with zipfile.ZipFile(io.BytesIO(archive.content)) as z:
        for name in z.namelist():
            if "/metadata/page_" not in name:
                continue
            page = json.loads(z.read(name))
            blocks = sorted(page.get("blocks") or [], key=lambda b: b.get("reading_order") or 0)
            pages[page["page_num"]] = "\n\n".join(b["text"].strip() for b in blocks if b.get("layout_tag") not in NOT_TEXT and (b.get("text") or "").strip())
    return pages


def scan_pages(doc: pdfium.PdfDocument, labels: list[str], paid: Callable[[int], None], tell: Callable[[int], None] = lambda done: None) -> list[Page]:
    """`paid` hears of every page Sarvam has been given, also when a later part fails."""
    out = []
    for start, data in _parts(doc):
        size = min(PER_JOB, len(doc) - start)
        texts = _parse(data)
        paid(size)
        out += [Page(labels[start + i], texts.get(i + 1, "")) for i in range(size)]
        tell(start + size)
    return [p for p in out if any(c.isalpha() for c in p.text)]
