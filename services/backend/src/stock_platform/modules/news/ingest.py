"""Small bounded RSS ingest. Partial coverage is explicit; this is not 30-day search."""

import hashlib
import re
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime

import httpx
from bs4 import BeautifulSoup
from defusedxml import ElementTree
from sqlalchemy import select
from stock_platform.persistence.database import Session
from stock_platform.persistence.models import (
    Dataset,
    NewsArticle,
    NewsCoverage,
    NewsSyncRun,
    Symbol,
)

from .cafef import collect
from .cafef import session as company_session
from .common import category, window

FEEDS = {
    "CafeF": "https://cafef.vn/thi-truong-chung-khoan.rss",
    "VnExpress": "https://vnexpress.net/rss/kinh-doanh.rss",
}


def parse_article(item, ticker: str, now: datetime, days=30):
    title = (item.findtext("title") or "").strip()
    description = BeautifulSoup(
        item.findtext("description") or "", "html.parser"
    ).get_text(" ", strip=True)
    link = (item.findtext("link") or "").strip()
    if not re.search(
        r"(?<![A-Z0-9])" + re.escape(ticker) + r"(?![A-Z0-9])",
        title + " " + description,
        flags=re.IGNORECASE,
    ):
        return None
    if not link.startswith("https://"):
        return None
    try:
        published = parsedate_to_datetime(item.findtext("pubDate") or "")
        if published.tzinfo is None:
            return None
        published = published.astimezone(UTC)
    except (ValueError, TypeError):
        return None
    if not window(days, now)[0] <= published <= now:
        return None
    return {
        "id": hashlib.sha256((ticker + link).encode()).hexdigest(),
        "ticker": ticker,
        "title": title,
        "url": link,
        "source": "",
        "published_at": published.isoformat(),
        "fetched_at": now.isoformat(),
        "summary": description[:350],
        "category": category(title),
    }


def fetch_rss():
    snapshot = []
    for source, url in FEEDS.items():
        try:
            with httpx.Client(
                timeout=12,
                follow_redirects=True,
                headers={"User-Agent": "Linvest/0.1 RSS reader"},
            ) as client:
                response = client.get(url)
                response.raise_for_status()
            if len(response.content) > 5_000_000:
                raise ValueError("RSS too large")
            root = ElementTree.fromstring(response.content)
            if root.tag != "rss":
                raise ValueError("Not RSS")
            snapshot.append((source, tuple(root.findall(".//item")), None))
        except (httpx.HTTPError, ElementTree.ParseError, ValueError) as exc:
            snapshot.append((source, (), type(exc).__name__))
    return tuple(snapshot)


def sync_news(ticker: str, days=30, dry_run=False, *, rss_snapshot=None) -> dict:
    ticker = ticker.upper()
    if not 1 <= days <= 90:
        raise ValueError("days must be 1..90")
    now = datetime.now(UTC)
    found, successful, errors, skipped = {}, [], [], 0
    with Session() as db:
        ds = db.scalar(select(Dataset).where(Dataset.active.is_(True)))
        symbol = (
            db.scalar(
                select(Symbol).where(
                    Symbol.dataset_id == ds.id, Symbol.ticker == ticker
                )
            )
            if ds
            else None
        )
        if not symbol:
            raise ValueError("Ticker not found in active dataset")
        name = symbol.name
    run_id = None
    if not dry_run:
        with Session.begin() as db:
            run = NewsSyncRun(
                ticker=ticker, started_at=now.isoformat(), status="running"
            )
            db.add(run)
            db.flush()
            run_id = run.id
    try:
        with company_session() as client:
            articles, skipped = collect(ticker, days, client, name)
        for article in articles:
            article["ticker"] = article.pop("symbol")
            article["published_at"] = (
                datetime.fromisoformat(article["published_at"])
                .astimezone(UTC)
                .isoformat()
            )
            article["fetched_at"] = now.isoformat()
            article["id"] = hashlib.sha256(
                (ticker + article["url"]).encode()
            ).hexdigest()
            found[article["id"]] = article
        successful.append("CafeF company news")
    except (httpx.HTTPError, ValueError) as exc:
        errors.append("CafeF:" + type(exc).__name__)
    # The batch shares an immutable RSS snapshot; workers only read its elements.
    for source, items, error in (
        rss_snapshot if rss_snapshot is not None else fetch_rss()
    ):
        if error:
            errors.append(source + ":" + error)
            continue
        for item in items:
            article = parse_article(item, ticker, now, days)
            if article:
                article["source"] = source
                if "cafef.vn/" in article["url"]:
                    from .cafef import canonical

                    try:
                        article["url"] = canonical(article["url"])
                    except ValueError:
                        continue
                    article["id"] = hashlib.sha256(
                        (ticker + article["url"]).encode()
                    ).hexdigest()
                found.setdefault(article["id"], article)
        successful.append(source + " RSS")
    result = {
        "ticker": ticker,
        "matched": len(found),
        "checked_sources": successful,
        "errors": errors,
        "skipped": skipped,
        "coverage": "partial" if successful else "failed",
    }
    if dry_run:
        return {**result, "articles": list(found.values())}
    with Session.begin() as db:
        added = updated = 0
        for article in found.values():
            existing = db.get(NewsArticle, article["id"])
            if existing:
                for key, value in article.items():
                    setattr(existing, key, value)
                updated += 1
            else:
                db.add(NewsArticle(**article))
                added += 1
        coverage = db.get(NewsCoverage, ticker)
        if not coverage:
            coverage = NewsCoverage(
                ticker=ticker, state="pending", checked_at=now.isoformat(), note=""
            )
            db.add(coverage)
        coverage.state = result["coverage"]
        coverage.checked_at = datetime.now(UTC).isoformat()
        if successful:
            coverage.last_success_at = coverage.checked_at
        coverage.note = (
            "Nguồn đã kiểm tra: " + ", ".join(successful) + ". "
            if successful
            else "Không truy cập được nguồn tin. "
        ) + "Độ phủ một phần; không bảo đảm mọi tin trong 30 ngày."
        if errors:
            coverage.note += " Nguồn lỗi: " + ", ".join(errors) + "."
        run = db.get(NewsSyncRun, run_id)
        run.finished_at = coverage.checked_at
        run.status = ("partial" if errors else "ok") if successful else "error"
        run.added, run.updated, run.skipped = added, updated, skipped
        run.error_type = ", ".join(errors)[:80] or None
    return {**result, "added": added, "updated": updated}
