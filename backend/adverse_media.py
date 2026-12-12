from __future__ import annotations

import os
import re
import time
from typing import Any
from urllib.parse import urlparse

import httpx

FIRECRAWL_SEARCH = "https://api.firecrawl.dev/v2/search"

HIGH_TERMS = [
    "money laundering", "laundering", "sanctioned", "sanctions breach", "charged", "convicted",
    "arrested", "indicted", "ponzi", "bribery", "corruption", "terror", "seized", "money mule",
    "embezzle", "jailed", "sentenced", "fraudster",
]
LOW_TERMS = ["fraud", "scam", "fined", "fine ", "investigation", "probe", "lawsuit", "penalty", "complaint", "sanctions"]

_SUFFIXES = re.compile(r"\b(limited|ltd|plc|llp|inc|group|holdings|uk|the|bank|pjsc|ojsc)\b\.?", re.IGNORECASE)


def _core_tokens(name: str) -> list[str]:
    stripped = _SUFFIXES.sub(" ", name)
    return [t for t in re.findall(r"[\w']+", stripped.lower()) if len(t) > 2]


def _classify(text: str) -> tuple[str, list[str]]:
    lower = f" {text.lower()} "
    high = [t for t in HIGH_TERMS if t in lower]
    if high:
        return "high", high[:3]
    low = [t.strip() for t in LOW_TERMS if t in lower]
    if low:
        return "low", low[:3]
    return "none", []


async def adverse_media_search(name: str, *, limit: int = 6, timeout: float = 7.0) -> dict[str, Any]:
    """Live Firecrawl web + news search for adverse media on a person or company."""
    key = os.getenv("FIRECRAWL_API_KEY", "").strip()
    started = time.perf_counter()
    base = {"query": name, "source": "Firecrawl search", "live_ok": False, "items": [], "high": 0, "low": 0}
    if not key or not name.strip():
        return {**base, "elapsed_ms": 0, "error_note": "Firecrawl key not set"}

    query = f'"{name}" fraud OR laundering OR sanctions OR fined OR charged OR scam'
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                FIRECRAWL_SEARCH,
                headers={"Authorization": f"Bearer {key}"},
                json={"query": query, "limit": limit, "sources": ["news", "web"]},
            )
        resp.raise_for_status()
        data = resp.json().get("data", {})
    except Exception as exc:
        return {**base, "elapsed_ms": round((time.perf_counter() - started) * 1000), "error_note": type(exc).__name__}

    tokens = _core_tokens(name)
    seen: set[str] = set()
    items: list[dict[str, Any]] = []
    for kind in ("news", "web"):
        for r in data.get(kind, []) or []:
            url = r.get("url") or ""
            title = (r.get("title") or "").strip()
            snippet = (r.get("snippet") or r.get("description") or "").strip()
            if not url or url in seen or not title:
                continue
            seen.add(url)
            blob = f"{title} {snippet}"
            mentions = not tokens or any(t in blob.lower() for t in tokens)
            severity, terms = _classify(blob) if mentions else ("none", [])
            domain = urlparse(url).netloc.replace("www.", "")
            if "google." in domain:
                domain = "news"
            items.append({
                "title": title,
                "url": url,
                "snippet": snippet[:240],
                "date": r.get("date") or "",
                "domain": domain,
                "kind": kind,
                "severity": severity,
                "terms": terms,
                "mentions_subject": mentions,
            })
    items.sort(key=lambda i: {"high": 0, "low": 1, "none": 2}[i["severity"]])
    items = items[:limit]
    return {
        **base,
        "live_ok": True,
        "items": items,
        "high": sum(1 for i in items if i["severity"] == "high"),
        "low": sum(1 for i in items if i["severity"] == "low"),
        "elapsed_ms": round((time.perf_counter() - started) * 1000),
        "error_note": None,
    }
