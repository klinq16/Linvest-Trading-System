"""One calendar window and grouping for stock API and report snapshots."""

from datetime import UTC

from sqlalchemy import select
from stock_platform.persistence.models import NewsArticle, NewsCoverage, NewsSyncRun

from .common import category, group_news, window


def news_payload(db, ticker, days=30, page=1, kind="", query="", now=None):
    start, end = window(days, now)
    cutoff = start.astimezone(UTC).isoformat()
    until = end.astimezone(UTC).isoformat()
    rows = db.scalars(
        select(NewsArticle)
        .where(
            NewsArticle.ticker == ticker,
            NewsArticle.published_at >= cutoff,
            NewsArticle.published_at <= until,
        )
        .order_by(NewsArticle.published_at.desc(), NewsArticle.id)
    )
    items = [
        {
            "title": r.title,
            "url": r.url,
            "source": r.source,
            "published_at": r.published_at,
            "summary": r.summary,
            "category": r.category if r.category != "other" else category(r.title),
        }
        for r in rows
    ]
    groups = group_news(items)
    kinds = {k for k in kind.split(",") if k}
    matched = [
        g
        for g in groups
        if (not kinds or g["category"] in kinds)
        and (
            not query
            or any(
                query.casefold() in (a["title"] + " " + a["summary"]).casefold()
                for a in g["articles"]
            )
        )
    ]
    coverage = db.get(NewsCoverage, ticker)
    run = db.scalar(
        select(NewsSyncRun)
        .where(NewsSyncRun.ticker == ticker)
        .order_by(NewsSyncRun.id.desc())
        .limit(1)
    )
    # Story counts per category in the window (before the category filter, after
    # the text query), so the filter chips can show how many stories each holds.
    counts = {}
    for g in groups:
        if not query or any(
            query.casefold() in (a["title"] + " " + a["summary"]).casefold()
            for a in g["articles"]
        ):
            counts[g["category"]] = counts.get(g["category"], 0) + 1
    return dict(
        items=matched[(page - 1) * 10 : page * 10],
        total=len(matched),
        category_counts=counts,
        article_count=len(items),
        page=page,
        **{"from": cutoff},
        as_of=until,
        coverage=coverage.state if coverage else "pending",
        last_updated=coverage.checked_at if coverage else None,
        last_success_at=coverage.last_success_at if coverage else None,
        sync_status=run.status if run else "pending",
        last_run={
            "added": run.added,
            "updated": run.updated,
            "skipped": run.skipped,
            "error_type": run.error_type,
        }
        if run
        else None,
        note=coverage.note
        if coverage
        else "Chưa thu thập tin cho mã này. Không thể kết luận doanh nghiệp không có tin.",
    )
