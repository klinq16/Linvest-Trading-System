"""CafeF paginated, ticker-associated news; publication dates come from articles."""

import re
import time
from datetime import datetime
from urllib.parse import urljoin, urlsplit, urlunsplit

import httpx
from bs4 import BeautifulSoup

from .common import VN, category, folded, timestamp, window

ENDPOINT = "https://cafef.vn/du-lieu/Ajax/Events_RelatedNews_New.aspx"


def canonical(url):
    parts = urlsplit(urljoin("https://cafef.vn", url))
    if parts.hostname not in ("cafef.vn", "www.cafef.vn") or not parts.path.endswith(
        ".chn"
    ):
        raise ValueError("Unsupported article URL")
    return urlunsplit(("https", "cafef.vn", parts.path, "", ""))


def session():
    return httpx.Client(
        timeout=25,
        follow_redirects=True,
        transport=httpx.HTTPTransport(retries=2),
        headers={"User-Agent": "Linvest/0.1 company news reader"},
    )


def get(client, url, **kwargs):
    for attempt in range(3):
        try:
            response = client.get(url, **kwargs)
        except httpx.TransportError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)
            continue
        if response.status_code not in (429, 500, 502, 503, 504) or attempt == 2:
            break
        time.sleep(2**attempt)
    response.raise_for_status()
    if urlsplit(str(response.url)).hostname not in ("cafef.vn", "www.cafef.vn"):
        raise ValueError("Unexpected source redirect")
    return BeautifulSoup(response.content, "html.parser")


def parse_company_article(soup, symbol, url, title, name=""):
    node = soup.select_one('[itemprop="datePublished"][datetime]')
    if node:
        published = datetime.fromisoformat(node["datetime"])
        if published.tzinfo is None:
            published = published.replace(tzinfo=VN)
    else:
        node = soup.select_one('[id$="lblNgay"]')
        match = re.search(
            r"(\d{2}/\d{2}/\d{4}),?\s+(\d{1,2}:\d{2})",
            node.get_text(" ", strip=True) if node else "",
        )
        if not match:
            raise ValueError("Missing verified publication date")
        published = datetime.strptime(
            " ".join(match.groups()), "%d/%m/%Y %H:%M"
        ).replace(tzinfo=VN)
    # Only search article content, never sidebar or related headlines.
    body = soup.select_one(
        '.detail-content, .detail__content, [id$="divNewsContent"], [id$="NewsContent1"]'
    )
    description = soup.select_one('meta[name="description"]')
    summary = description.get("content", "").strip()[:350] if description else ""
    text = folded(
        " ".join([title, summary, body.get_text(" ", strip=True) if body else ""])
    )
    aliases = [symbol.lower(), folded(name)]
    if not any(
        re.search(r"(?<!\w)" + re.escape(alias) + r"(?!\w)", text)
        for alias in aliases
        if alias
    ):
        raise ValueError("Article does not identify stock")
    return {
        "symbol": symbol,
        "title": title,
        "url": canonical(url),
        "summary": summary,
        "published_at": timestamp(published).isoformat(),
        "source": "CafeF",
        "category": category(title),
    }


def collect(symbol, days=30, client=None, name=""):
    client = client or session()
    start, end = window(days)
    records, seen, skipped = [], set(), 0
    previous_page = None
    for page in range(1, 51):
        soup = get(
            client,
            ENDPOINT,
            params={
                "symbol": symbol,
                "floorID": 0,
                "configID": 0,
                "PageIndex": page,
                "PageSize": 20,
                "Type": 2,
            },
        )
        container = soup.select_one("#divEvents")
        if container is None:
            raise ValueError("Unrecognized company news response")
        links = container.select("a.docnhanhTitle[href]")
        signature = tuple(a["href"] for a in links)
        if not links:
            break
        if signature == previous_page:
            raise ValueError("Source pagination repeated")
        previous_page = signature
        older = False
        for link in links:
            listing = link.find_parent("li")
            match = re.search(
                r"\d{2}/\d{2}/\d{4}\s+\d{2}:\d{2}",
                listing.get_text(" ", strip=True) if listing else "",
            )
            if (
                match
                and datetime.strptime(match[0], "%d/%m/%Y %H:%M").replace(tzinfo=VN)
                < start
            ):
                older = True
                continue
            try:
                url = canonical(link["href"])
                if url in seen:
                    continue
                seen.add(url)
                item = parse_company_article(
                    get(client, url), symbol, url, link.get_text(" ", strip=True), name
                )
                if start <= timestamp(item["published_at"]) <= end:
                    records.append(item)
                else:
                    skipped += 1
            except ValueError:
                skipped += 1
            time.sleep(0.15)
        if older:
            break
    else:
        raise ValueError("Source pagination limit exceeded")
    return records, skipped
