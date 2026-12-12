from __future__ import annotations

import asyncio
import html
import os
import re
import time
from datetime import datetime, timezone
from typing import Any

import httpx


COMPANIES_HOUSE_BASE = "https://find-and-update.company-information.service.gov.uk"
COMPANIES_HOUSE_SEARCH = f"{COMPANIES_HOUSE_BASE}/search/companies"
BROWSER_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
}


def _strip_tags(raw: str) -> str:
    cleaned = re.sub(r"<[^>]+>", " ", raw)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _parse_incorporation_age_days(meta_text: str) -> int | None:
    m = re.search(r"Incorporated on\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})", meta_text, flags=re.IGNORECASE)
    if not m:
        return None
    for fmt in ("%d %B %Y", "%d %b %Y"):
        try:
            dt = datetime.strptime(m.group(1).strip(), fmt).replace(tzinfo=timezone.utc)
            delta = (datetime.now(timezone.utc) - dt).days
            return max(0, delta)
        except ValueError:
            continue
    return None


def _parse_companies_house_html(page_html: str) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    blocks = re.findall(r'<li class="type-company"[^>]*>(.*?)</li>', page_html, flags=re.DOTALL | re.IGNORECASE)
    for blk in blocks[:5]:
        title_m = re.search(
            r'<a[^>]*href="(/company/([A-Z0-9]+))"[^>]*>(.*?)</a>',
            blk,
            flags=re.DOTALL | re.IGNORECASE,
        )
        if not title_m:
            continue
        href, number, raw_title = title_m.group(1), title_m.group(2), title_m.group(3)
        meta_m = re.search(r'<p class="meta crumbtrail"[^>]*>(.*?)</p>', blk, flags=re.DOTALL | re.IGNORECASE)
        meta_text = _strip_tags(meta_m.group(1)) if meta_m else ""
        all_ps = re.findall(r"<p[^>]*>(.*?)</p>", blk, flags=re.DOTALL | re.IGNORECASE)
        addr_text = _strip_tags(all_ps[-1]) if len(all_ps) >= 2 else ""
        status = "Dissolved" if "dissolved" in meta_text.lower() else "Active"
        age_days = _parse_incorporation_age_days(meta_text)
        results.append(
            {
                "name": _strip_tags(raw_title),
                "company_number": number,
                "status": status,
                "meta": meta_text,
                "age_days": age_days,
                "address": addr_text,
                "url": f"{COMPANIES_HOUSE_BASE}{href}",
            }
        )
    return results


def _parse_officers_html(page_html: str, limit: int = 4) -> list[dict[str, Any]]:
    officers: list[dict[str, Any]] = []
    for idx in range(1, 20):
        name_m = re.search(
            rf'id="officer-name-{idx}"[^>]*>.*?<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>',
            page_html,
            flags=re.DOTALL | re.IGNORECASE,
        )
        if not name_m:
            if idx > 3 and officers:
                break
            continue
        href, raw_name = name_m.group(1), name_m.group(2)
        role_m = re.search(rf'id="officer-role-{idx}"[^>]*>(.*?)</dd>', page_html, flags=re.DOTALL | re.IGNORECASE)
        status_m = re.search(rf'id="officer-status-tag-{idx}"[^>]*>(.*?)</span>', page_html, flags=re.DOTALL | re.IGNORECASE)
        appt_m = re.search(rf'id="officer-appointed-on-{idx}"[^>]*>(.*?)</dd>', page_html, flags=re.DOTALL | re.IGNORECASE)
        addr_m = re.search(rf'id="officer-address-value-{idx}"[^>]*>(.*?)</dd>', page_html, flags=re.DOTALL | re.IGNORECASE)

        status = _strip_tags(status_m.group(1)) if status_m else "Active"
        officers.append(
            {
                "name": _strip_tags(raw_name),
                "role": _strip_tags(role_m.group(1)) if role_m else "Director",
                "status": status,
                "appointed_on": _strip_tags(appt_m.group(1)) if appt_m else "",
                "address": _strip_tags(addr_m.group(1)) if addr_m else "",
                "url": f"{COMPANIES_HOUSE_BASE}{href}",
                "other_companies": [],
            }
        )
        if len(officers) >= limit * 2:
            break
    officers.sort(key=lambda o: 0 if o["status"].lower() == "active" else 1)
    return officers[:limit]


def _parse_appointments_html(page_html: str, exclude_number: str, limit: int = 3) -> list[dict[str, str]]:
    """
    2nd-hop Companies House parser: extracts OTHER UK companies controlled by this officer
    from /officers/{id}/appointments to catch phoenix/dissolved shell networks live.
    """
    companies: list[dict[str, str]] = []
    seen: set[str] = {exclude_number.upper()}
    for idx in range(1, 16):
        comp_m = re.search(
            rf'id="company-name-{idx}"[^>]*>.*?<a[^>]*href="(/company/([A-Z0-9]+))"[^>]*>(.*?)</a>',
            page_html,
            flags=re.DOTALL | re.IGNORECASE,
        )
        if not comp_m:
            if idx > 4 and companies:
                break
            continue
        href, number, raw_name = comp_m.group(1), comp_m.group(2).upper(), comp_m.group(3)
        if number in seen:
            continue
        seen.add(number)
        status_m = re.search(rf'id="company-status-value-{idx}"[^>]*>(.*?)</dd>', page_html, flags=re.DOTALL | re.IGNORECASE)
        role_m = re.search(rf'id="appointment-type-value-{idx}"[^>]*>(.*?)</dd>', page_html, flags=re.DOTALL | re.IGNORECASE)
        status = _strip_tags(status_m.group(1)) if status_m else "Active"
        companies.append(
            {
                "name": _strip_tags(raw_name),
                "company_number": number,
                "status": status,
                "role": _strip_tags(role_m.group(1)) if role_m else "Director",
                "url": f"{COMPANIES_HOUSE_BASE}{href}",
            }
        )
        if len(companies) >= limit:
            break
    # Surface dissolved/liquidation companies first (highest compliance value)
    companies.sort(key=lambda c: 0 if c["status"].lower() != "active" else 1)
    return companies[:limit]


async def _fetch_html(client: httpx.AsyncClient, url: str, firecrawl_key: str) -> tuple[str, bool]:
    if firecrawl_key:
        try:
            fc_resp = await client.post(
                "https://api.firecrawl.dev/v2/scrape",
                headers={"Authorization": f"Bearer {firecrawl_key}"},
                json={"url": url, "formats": ["rawHtml"]},
                timeout=12.0,
            )
            if fc_resp.status_code == 200:
                page_html = fc_resp.json().get("data", {}).get("rawHtml", "")
                if page_html:
                    return page_html.replace(f'href="{COMPANIES_HOUSE_BASE}/', 'href="/'), True
        except Exception:
            pass
    resp = await client.get(url)
    if resp.status_code == 200:
        return resp.text, False
    return "", False


async def fetch_company_officers(
    company_number: str,
    *,
    limit: int = 3,
    include_second_hop: bool = True,
) -> list[dict[str, Any]]:
    url = f"{COMPANIES_HOUSE_BASE}/company/{company_number}/officers"
    firecrawl_key = os.getenv("FIRECRAWL_API_KEY", "").strip()
    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True, headers=BROWSER_HEADERS) as client:
            page_html, _ = await _fetch_html(client, url, "")
            if not page_html:
                return []
            officers = _parse_officers_html(page_html, limit=limit)

            # 2nd hop: fetch other companies controlled by the top 2 active officers in parallel
            if include_second_hop and officers:
                async def _enrich(off: dict[str, Any]) -> None:
                    try:
                        appt_html, _ = await _fetch_html(client, off["url"], "")
                        if appt_html:
                            off["other_companies"] = _parse_appointments_html(
                                appt_html, exclude_number=company_number, limit=2
                            )
                    except Exception:
                        off["other_companies"] = []

                await asyncio.gather(*(_enrich(o) for o in officers[:2]))

            return officers
    except Exception:
        return []


async def live_companies_house_lookup(
    query: str,
    include_officers: bool = False,
    include_second_hop: bool = True,
) -> dict[str, Any]:
    """
    Live 2-hop UK Companies House OSINT lookup.
    Uses Firecrawl v2 scrape API whenever FIRECRAWL_API_KEY is configured, with automatic direct fallback.
    """
    q = query.strip()
    started = time.perf_counter()
    firecrawl_key = os.getenv("FIRECRAWL_API_KEY", "").strip()
    used_firecrawl = False
    matches: list[dict[str, Any]] = []
    live_ok = False
    error_note: str | None = None

    search_url = f"{COMPANIES_HOUSE_SEARCH}?q={httpx.QueryParams({'q': q})['q']}"

    try:
        async with httpx.AsyncClient(timeout=7.0, follow_redirects=True, headers=BROWSER_HEADERS) as client:
            page_html, used_firecrawl = await _fetch_html(client, search_url, firecrawl_key)
            if page_html:
                matches = _parse_companies_house_html(page_html)
                live_ok = True
            else:
                error_note = "Registry returned empty response"
    except Exception as exc:
        error_note = f"Offline fallback ({type(exc).__name__})"

    officers: list[dict[str, Any]] = []
    if include_officers and matches:
        officers = await fetch_company_officers(
            matches[0]["company_number"],
            limit=3,
            include_second_hop=include_second_hop,
        )

    second_hop_companies = sum(len(o.get("other_companies", [])) for o in officers)
    dissolved_linked = sum(
        1
        for o in officers
        for c in o.get("other_companies", [])
        if c.get("status", "").lower() != "active"
    )

    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    source = "Firecrawl · UK Companies House (live)" if used_firecrawl else "UK Companies House (live)"
    return {
        "query": q,
        "source": source,
        "live_ok": live_ok,
        "elapsed_ms": elapsed_ms,
        "checked_at": datetime.now(timezone.utc).strftime("%H:%M:%S UTC"),
        "search_url": search_url,
        "matches": matches,
        "officers": officers,
        "second_hop_count": second_hop_companies,
        "dissolved_linked_count": dissolved_linked,
        "error_note": error_note,
    }
