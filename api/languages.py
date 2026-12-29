"""The languages of the app: the eleven that Sarvam both answers in and says aloud
(checked 29 Dec 2026). Saaras hears twelve more, which neither the chat model nor
Bulbul has. web/lib/languages.ts lists the same ones."""

import json
from pathlib import Path
from typing import NamedTuple


class Language(NamedTuple):
    name: str
    script: str
    # Both are women's, always (the user's rule, 29 Dec 2026). A short name is of Bulbul v3, where v4 has no other woman.
    voice: str  # Smriti's own
    narrator: str  # of audiobooks; never the same one, as the ledger tells narration by its voice


LANGUAGES = {
    "en-IN": Language("English", "Latin", "simran_en_customer", "aditi_en_stories"),
    "hi-IN": Language("Hindi", "Devanagari", "aparna_hi_customer", "roopa_hi_narration"),
    "mr-IN": Language("Marathi", "Devanagari", "ishita_mr_conversational", "mrunal_mr_narration"),
    "bn-IN": Language("Bengali", "Bengali", "roopa_bn_conversational", "suhani"),
    "gu-IN": Language("Gujarati", "Gujarati", "pooja_gu_customer", "pooja_gu_conversational"),
    "kn-IN": Language("Kannada", "Kannada", "chaitra_kn_conversation", "suchitra_kn_narration"),
    "ml-IN": Language("Malayalam", "Malayalam", "anagha_ml_companion", "pooja"),
    "od-IN": Language("Odia", "Odia", "ipsita_or_customer", "barsha_or_stories"),
    "pa-IN": Language("Punjabi", "Gurmukhi", "ishita", "roopa"),
    "ta-IN": Language("Tamil", "Tamil", "thenmozhi_ta_customer", "meenakshi_ta_narration"),
    "te-IN": Language("Telugu", "Telugu", "kavitha_te_conversation", "lavanya_te_narration"),
}

# Smriti's fixed lines. Those in English, Hindi and Marathi stand in the code that says them, the others in words/.
_WORDS = {path.stem: json.loads(path.read_text(encoding="utf-8")) for path in sorted((Path(__file__).parent / "words").glob("*.json"))}


def words(*keys: str) -> dict:
    """The same line in each language of words/, by language."""
    found = dict(_WORDS)
    for key in keys:
        found = {code: lines[key] for code, lines in found.items()}
    return found


def heard_as(code: str) -> str:
    """Saaras' live service has a code of its own for Odia."""
    return "or-IN" if code == "od-IN" else code
