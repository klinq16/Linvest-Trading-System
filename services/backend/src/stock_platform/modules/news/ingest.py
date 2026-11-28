"""Small bounded RSS ingest. Partial coverage is explicit; this is not 30-day search."""

import hashlib
import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

import httpx
from defusedxml import ElementTree
from sqlalchemy import select

from stock_platform.persistence.database import Session
from stock_platform.persistence.models import Dataset, NewsArticle, NewsCoverage, Symbol

FEEDS = {
    "CafeF": "https://cafef.vn/thi-truong-chung-khoan.rss",
    "VnExpress": "https://vnexpress.net/rss/kinh-doanh.rss",
}


def parse_article(item, ticker: str, now: datetime):
    title = (item.findtext("title") or "").strip()
    description = item.findtext("description") or ""
    link = (item.findtext("link") or "").strip()
    if not re.search(
        r"(?<![A-Z0-9])" + re.escape(ticker) + r"(?![A-Z0-9])",
        title + " " + description,
        flags=re.I,
    ):
        return None
    if not link.startswith("https://"):
        return None
    try:
        published = parsedate_to_datetime(item.findtext("pubDate") or "")
        if published.tzinfo is None:
            return None
        published = published.astimezone(timezone.utc)
    except (ValueError, TypeError):
        return None
    if not now - timedelta(days=30) <= published <= now:
        return None
    return {
        "id": hashlib.sha256((ticker + link).encode()).hexdigest(),
        "ticker": ticker,
        "title": title,
        "url": link,
        "source": "",
        "published_at": published.isoformat(),
        "fetched_at": now.isoformat(),
    }


def sync_news(ticker: str) -> dict:
    ticker = ticker.upper()
    now = datetime.now(timezone.utc)
    found, successful = {}, []
    with Session() as db:
        ds = db.scalar(select(Dataset).where(Dataset.active.is_(True)))
        if not ds or not db.scalar(
            select(Symbol.id).where(Symbol.dataset_id == ds.id, Symbol.ticker == ticker)
        ):
            raise ValueError("Ticker not found in active dataset")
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
                continue
            root = ElementTree.fromstring(response.content)
            for item in root.findall(".//item"):
                article = parse_article(item, ticker, now)
                if article:
                    article["source"] = source
                    found[article["id"]] = article
            successful.append(source)
        except (httpx.HTTPError, ElementTree.ParseError, ValueError):
            continue
    with Session.begin() as db:
        for article in found.values():
            if not db.get(NewsArticle, article["id"]):
                db.add(NewsArticle(**article))
        coverage = db.get(NewsCoverage, ticker)
        note = (
            (
                "Đã kiểm tra RSS mới nhất: "
                + ", ".join(successful)
                + ". RSS không bảo đảm tìm đủ lịch sử 30 ngày; chỉ gán mã khi xuất hiện rõ trong tiêu đề/mô tả."
            )
            if successful
            else "Không truy cập được RSS trong đợt này. Chưa thể kết luận không có tin."
        )
        if not coverage:
            coverage = NewsCoverage(
                ticker=ticker, state="partial", checked_at=now.isoformat(), note=note
            )
            db.add(coverage)
        coverage.state = "partial" if successful else "failed"
        coverage.checked_at, coverage.note = now.isoformat(), note
    return {
        "ticker": ticker,
        "matched": len(found),
        "checked_sources": successful,
        "coverage": "partial" if successful else "failed",
    }
