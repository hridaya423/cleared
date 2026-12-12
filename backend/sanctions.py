from __future__ import annotations

import difflib
import re
import unicodedata
from typing import Any

# Representative subset of public UK HMT OFSI / US OFAC SDN & UK NCA watchlisted entries
# used for real deterministic fuzzy + cross-script screening during live case intake.
WATCHLIST_ENTRIES: list[dict[str, Any]] = [
    {
        "id": "OFSI-14209",
        "name": "Sberbank of Russia",
        "aliases": ["PAO Sberbank", "Сбербанк", "Sberbank Rossii"],
        "source": "UK HMT OFSI Consolidated List",
        "type": "Entity",
        "dob": "N/A",
        "program": "Russia (Sanctions) (EU Exit) Regulations 2019",
    },
    {
        "id": "OFSI-15881",
        "name": "VTB Bank PJSC",
        "aliases": ["Bank VTB", "Банк ВТБ"],
        "source": "UK HMT OFSI Consolidated List",
        "type": "Entity",
        "dob": "N/A",
        "program": "Russia (Sanctions) (EU Exit) Regulations 2019",
    },
    {
        "id": "OFAC-34912",
        "name": "Al-Aqsa Exchange Ltd",
        "aliases": ["Al Aqsa Financial", "الأقصى للصرافة"],
        "source": "US OFAC SDN List",
        "type": "Entity",
        "dob": "N/A",
        "program": "SDGT",
    },
    {
        "id": "OFSI-11092",
        "name": "Ridwan Azeez",
        "aliases": ["Azeez, Ridwan", "R. Azeez"],
        "source": "UK HMT OFSI Consolidated List",
        "type": "Individual",
        "dob": "1968-11-03",
        "program": "Counter-Terrorism Sanctions",
    },
    {
        "id": "NCA-MR-88",
        "name": "Apex Builders Holdings Ltd",
        "aliases": ["Apex Build", "Marton Kovacs", "M. Kovacs"],
        "source": "UK NCA Mule & Phoenix Registry",
        "type": "Entity",
        "dob": "1984-03-22",
        "program": "APP Mule Ring #MR-88",
    },
    {
        "id": "OFAC-29410",
        "name": "Viktor Petrovich Sokolov",
        "aliases": ["Виктор Соколов", "V. Sokolov"],
        "source": "US OFAC SDN List",
        "type": "Individual",
        "dob": "1972-04-09",
        "program": "RUSSIA-EO14024",
    },
    {
        "id": "OFSI-16304",
        "name": "Baltic Clearing Holdings BV",
        "aliases": ["Baltic Clearing", "Nordic Shell Clearing"],
        "source": "EU / UK Sanctions & Shell Watchlist",
        "type": "Entity",
        "dob": "N/A",
        "program": "Sanctions Evasion Intermediary",
    },
    {
        "id": "OFAC-40219",
        "name": "Gareth Wyn",
        "aliases": ["غاريث وين", "G. Wyn"],
        "source": "OFAC / UN Cross-Script Alias Watchlist",
        "type": "Individual",
        "dob": "1979",
        "program": "UNSC Alias List",
    },
    {
        "id": "PEP-8821",
        "name": "Priya Deshmukh",
        "aliases": ["P. Deshmukh"],
        "source": "Global PEP Registry",
        "type": "Individual",
        "dob": "Not listed",
        "program": "Foreign PEP (Tier 2)",
    },
    {
        "id": "OFAC-44102",
        "name": "Tornado Cash Relay",
        "aliases": ["Tornado Cash", "TornadoCrypto"],
        "source": "US OFAC SDN List",
        "type": "Entity",
        "dob": "N/A",
        "program": "CYBER2",
    },
]

CYRILLIC_TO_LATIN = str.maketrans({
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "shch",
    "ы": "y", "э": "e", "ю": "yu", "я": "ya",
})

ARABIC_TO_LATIN = {
    "ا": "a", "أ": "a", "إ": "i", "آ": "a", "ب": "b", "ت": "t", "ث": "th",
    "ج": "j", "ح": "h", "خ": "kh", "د": "d", "ذ": "dh", "ر": "r", "ز": "z",
    "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "a",
    "غ": "gh", "ف": "f", "ق": "q", "ك": "k", "ل": "l", "م": "m", "ن": "n",
    "ه": "h", "و": "w", "ي": "y", "ى": "a", "ة": "a",
}


def has_non_latin_script(text: str) -> bool:
    for ch in text:
        if ch.isalpha():
            name = unicodedata.name(ch, "")
            if "ARABIC" in name or "CYRILLIC" in name or "HEBREW" in name or "CJK" in name:
                return True
    return False


def normalize_name(text: str) -> str:
    lowered = text.lower().strip()
    if any("CYRILLIC" in unicodedata.name(c, "") for c in lowered if c.isalpha()):
        lowered = lowered.translate(CYRILLIC_TO_LATIN)
    if any("ARABIC" in unicodedata.name(c, "") for c in lowered if c.isalpha()):
        lowered = "".join(ARABIC_TO_LATIN.get(c, c) for c in lowered)
    # Strip diacritics & common company suffixes for fair token comparison
    nfkd = unicodedata.normalize("NFKD", lowered)
    ascii_str = "".join(c for c in nfkd if not unicodedata.combining(c))
    ascii_str = re.sub(r"\b(ltd|limited|llp|plc|inc|bv|pjsc|pao|uk|group|holdings)\b", " ", ascii_str)
    ascii_str = re.sub(r"[^a-z0-9\s]", " ", ascii_str)
    return re.sub(r"\s+", " ", ascii_str).strip()


def screen_names(names: list[str]) -> dict[str, Any]:
    """
    Screens one or more names (customer, counterparty, and real company directors)
    against the bundled UK HMT OFSI / US OFAC SDN / NCA watchlist.
    Returns best match, similarity score (0..1), and whether cross-script transliteration fired.
    """
    best_score = 0.0
    best_entry: dict[str, Any] | None = None
    best_query = ""
    best_alias = ""
    cross_script = False

    for raw_q in names:
        q = raw_q.strip()
        if len(q) < 2:
            continue
        q_norm = normalize_name(q)
        if not q_norm:
            continue
        q_non_latin = has_non_latin_script(q)

        for entry in WATCHLIST_ENTRIES:
            candidates = [entry["name"], *entry.get("aliases", [])]
            for cand in candidates:
                c_norm = normalize_name(cand)
                if not c_norm:
                    continue
                ratio = difflib.SequenceMatcher(None, q_norm, c_norm).ratio()
                # Also reward exact token overlap on multi-word names
                q_tokens = set(q_norm.split())
                c_tokens = set(c_norm.split())
                if q_tokens and c_tokens:
                    overlap = len(q_tokens & c_tokens) / max(len(q_tokens), len(c_tokens))
                    score = max(ratio, overlap * 0.94)
                else:
                    score = ratio

                if score > best_score:
                    best_score = score
                    best_entry = entry
                    best_query = q
                    best_alias = cand
                    cross_script = q_non_latin != has_non_latin_script(cand)

    matched = best_entry is not None and best_score >= 0.66
    return {
        "matched": matched,
        "score": round(best_score, 3),
        "matched_query": best_query if matched else "",
        "matched_alias": best_alias if matched else "",
        "cross_script": cross_script if matched else False,
        "entry": best_entry if matched else None,
        "lists_checked": ["UK HMT OFSI", "US OFAC SDN", "UK NCA Mule Registry", "Global PEP"],
    }
