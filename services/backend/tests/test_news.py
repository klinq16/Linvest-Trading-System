from contextlib import nullcontext
from datetime import UTC, datetime
from threading import Event, Lock
from types import SimpleNamespace

import httpx
import pytest
from bs4 import BeautifulSoup
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from stock_platform.api.main import app
from stock_platform.modules.news import ingest
from stock_platform.modules.news.cafef import canonical, parse_company_article
from stock_platform.modules.news.common import VN, group_news, window
from stock_platform.modules.news.service import news_payload
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import (
    Dataset,
    NewsArticle,
    NewsCoverage,
    NewsSyncRun,
    Symbol,
)


@pytest.fixture
def store(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(ingest, "Session", factory)
    with factory.begin() as db:
        db.add(
            Dataset(
                id="test",
                active=True,
                created_at="2026-01-01T00:00:00+00:00",
                manifest={},
            )
        )
        db.flush()
        db.add(
            Symbol(
                dataset_id="test",
                ticker="VCB",
                name="Vietcombank",
                exchange="HOSE",
                sector="Ngân hàng",
                industry="",
                icb4="",
            )
        )

    def sessions():
        with factory() as db:
            yield db

    app.dependency_overrides[get_session] = sessions
    yield factory
    app.dependency_overrides.clear()
    engine.dispose()


def test_calendar_grouping_and_publication():
    now = datetime(2026, 11, 29, 10, tzinfo=VN)
    assert window(30, now)[0].isoformat() == "2026-10-31T00:00:00+07:00"

    def item(title, day=27):
        return {
            "title": title,
            "category": "dividend",
            "published_at": f"2026-11-{day}T12:00:00+07:00",
        }

    groups = group_news(
        [
            item("VCB trả cổ tức 10%"),
            item("VCB: trả cổ tức 10%"),
            item("VCB trả cổ tức 20%"),
            item("VCB trả cổ tức 10%", 20),
        ]
    )
    assert len(groups) == 3 and len(groups[0]["articles"]) == 2
    soup = BeautifulSoup(
        '<span itemprop="datePublished" datetime="2026-11-27T12:39:00+07:00"></span>',
        "html.parser",
    )
    assert (
        parse_company_article(soup, "VCB", "/a.chn?utm_source=x", "VCB tăng vốn")[
            "published_at"
        ]
        == "2026-11-27T12:39:00+07:00"
    )
    with pytest.raises(ValueError):
        parse_company_article(soup, "VCB", "/a.chn", "AVCBX unrelated")
    soup = BeautifulSoup(
        '<span id="x_lblNgay">Thứ 6, 27/11/2026, 10:59</span>', "html.parser"
    )
    assert parse_company_article(soup, "VCB", "/a.chn", "VCB thông báo")[
        "published_at"
    ].endswith("10:59:00+07:00")
    with pytest.raises(ValueError):
        parse_company_article(
            BeautifulSoup("<p>Tin khác 27/11/2026 10:59</p>", "html.parser"),
            "VCB",
            "/a.chn",
            "VCB",
        )
    with pytest.raises(ValueError):
        canonical("https://evil.example/a.chn")


def test_dry_run_replay_and_failure_keep_history(store, monkeypatch):
    now = datetime.now(UTC).isoformat()
    article = {
        "symbol": "VCB",
        "title": "VCB tăng vốn",
        "url": "https://cafef.vn/test.chn",
        "summary": "Nội dung nguồn",
        "source": "CafeF",
        "published_at": now,
        "category": "capital",
    }
    monkeypatch.setattr(ingest, "collect", lambda *args: ([dict(article)], 0))
    monkeypatch.setattr(ingest, "FEEDS", {})
    assert ingest.sync_news("VCB", dry_run=True)["matched"] == 1
    with store() as db:
        assert db.scalar(select(func.count()).select_from(NewsArticle)) == 0
        assert db.scalar(select(func.count()).select_from(NewsSyncRun)) == 0
    assert ingest.sync_news("VCB")["added"] == 1
    assert ingest.sync_news("VCB")["updated"] == 1
    with store() as db:
        assert db.scalar(select(func.count()).select_from(NewsArticle)) == 1
        last = db.get(NewsCoverage, "VCB").last_success_at

    def fail(*args):
        raise httpx.ConnectError("secret-should-never-be-logged")

    monkeypatch.setattr(ingest, "collect", fail)
    result = ingest.sync_news("VCB")
    assert result["coverage"] == "failed" and "secret" not in str(result)
    with store() as db:
        assert db.scalar(select(func.count()).select_from(NewsArticle)) == 1
        assert db.get(NewsCoverage, "VCB").last_success_at == last
        assert news_payload(db, "VCB")["sync_status"] == "error"


def test_api_filter_validation_and_calendar_cutoff(store):
    with store.begin() as db:
        for i, (date, title, kind) in enumerate(
            [
                ("2026-10-30T16:59:59+00:00", "Old", "other"),
                ("2026-10-30T17:00:00+00:00", "VCB cổ tức", "dividend"),
                ("2026-11-27T00:00:00+00:00", "VCB tăng vốn", "capital"),
                ("2099-01-01T00:00:00+00:00", "Future", "other"),
            ]
        ):
            db.add(
                NewsArticle(
                    id=str(i),
                    ticker="VCB",
                    title=title,
                    url=f"https://cafef.vn/{i}.chn",
                    source="CafeF",
                    published_at=date,
                    fetched_at=date,
                    summary="",
                    category=kind,
                )
            )
    with store() as db:
        result = news_payload(db, "VCB", now=datetime(2026, 11, 29, 10, tzinfo=VN))
        assert result["article_count"] == 2
        # Chip counts cover every category, independent of the category filter.
        assert sum(result["category_counts"].values()) == result["total"]
        filtered = news_payload(db, "VCB", kind="dividend", now=datetime(2026, 11, 29, 10, tzinfo=VN))
        assert filtered["category_counts"] == result["category_counts"]
        assert (
            news_payload(
                db, "VCB", kind="dividend", now=datetime(2026, 11, 29, 10, tzinfo=VN)
            )["total"]
            == 1
        )
        assert (
            news_payload(
                db, "VCB", query="tăng vốn", now=datetime(2026, 11, 29, 10, tzinfo=VN)
            )["total"]
            == 1
        )
    with TestClient(app) as client:
        assert client.get("/api/v1/stocks/VCB/news").status_code == 200
        assert client.get("/api/v1/stocks/INVALID/news").status_code == 404
        for query in ["days=0", "days=91", "page=0", "category=invalid"]:
            assert client.get("/api/v1/stocks/VCB/news?" + query).status_code == 422


def test_parallel_batch_is_bounded_shares_rss_and_isolates_errors(
    store, monkeypatch, tmp_path, capsys
):
    from stock_platform.modules.news import batch

    monkeypatch.setattr(batch, "Session", store)
    monkeypatch.setattr(batch, "collection_lock", nullcontext)
    with store.begin() as db:
        for ticker in ("FPT", "HPG"):
            db.add(
                Symbol(
                    dataset_id="test",
                    ticker=ticker,
                    name=ticker,
                    exchange="HOSE",
                    sector="Other",
                    industry="",
                    icb4="",
                )
            )
    snapshot = (("source", (), None),)
    calls = []
    monkeypatch.setattr(batch, "fetch_rss", lambda: calls.append("rss") or snapshot)
    lock, entered = Lock(), Event()
    counts = {"active": 0, "max": 0}

    def sync(ticker, days, dry_run, *, rss_snapshot):
        assert rss_snapshot is snapshot
        with lock:
            counts["active"] += 1
            counts["max"] = max(counts["max"], counts["active"])
            if counts["active"] == 2:
                entered.set()
        try:
            assert entered.wait(3), "Two workers did not overlap"
            if ticker == "FPT":
                raise ValueError("sensitive-exception-content")
            return {
                "ticker": ticker,
                "matched": 1,
                "coverage": "partial",
                "errors": [],
                "added": 1,
                "updated": 0,
            }
        finally:
            with lock:
                counts["active"] -= 1

    monkeypatch.setattr(batch, "sync_news", sync)
    output = tmp_path / "benchmark.json"
    assert batch.run_batch(all_stocks=True, workers=2, benchmark_file=output) is False
    import json

    evidence = json.loads(output.read_text("utf8"))
    assert counts["max"] == 2 and calls == ["rss"]
    assert evidence["summary"]["total"] == 3
    assert evidence["summary"]["failed"] == 1
    assert {r["ticker"] for r in evidence["results"]} == {"VCB", "FPT", "HPG"}
    assert (
        "sensitive-exception-content"
        not in output.read_text("utf8") + capsys.readouterr().out
    )


def test_sector_diverse_sample_is_reproducible_and_bounded():
    from stock_platform.modules.news.batch import select_tickers

    symbols = [
        SimpleNamespace(ticker=f"T{i:03}", sector=f"S{i % 10}") for i in range(200)
    ]
    first = select_tickers(symbols, all_stocks=True, limit=100)
    assert first == select_tickers(symbols, all_stocks=True, limit=100)
    assert len(first) == len(set(first)) == 100
    assert len({symbols[int(t[1:])].sector for t in first}) == 10
    assert select_tickers(symbols, tickers=[" t001 ", "T002", "T001"]) == [
        "T001",
        "T002",
    ]


def test_rss_company_matching_ignores_image_attributes_and_urls():
    from email.utils import format_datetime

    from defusedxml import ElementTree
    from stock_platform.modules.news.ingest import parse_article

    now = datetime.now(UTC)
    xml = f"""<item><title>Market news</title><link>https://example.com/article</link>
    <pubDate>{format_datetime(now)}</pubDate><description><![CDATA[
    <a href="https://example.com/FIT"><img src="https://images.example/a.jpg?fit=crop"/></a><br/>Other company news
    ]]></description></item>"""
    assert parse_article(ElementTree.fromstring(xml), "FIT", now) is None
    item = ElementTree.fromstring(
        xml.replace("Other company news", "FIT announces results")
    )
    result = parse_article(item, "FIT", now)
    assert result and result["summary"] == "FIT announces results"


def test_ambiguous_tickers_need_name_or_market_context():
    from stock_platform.modules.news.common import mentions_stock

    sentence = "Nam Long và hai doanh nghiệp khác; tan chảy; bac si"
    for ticker in ("HAI", "NAM", "TAN", "BAC"):
        assert not mentions_stock(sentence, ticker)
    # Upper-case ambiguous ticker alone is still not enough evidence.
    assert not mentions_stock("DAT tăng trưởng mạnh", "DAT")
    assert mentions_stock("Cổ phiếu DAT tăng trần trên HOSE", "DAT")
    # Ordinary tickers keep matching in upper case, never in lower case.
    assert mentions_stock("FPT công bố kết quả", "FPT")
    assert not mentions_stock("fpt công bố kết quả", "FPT")
    # Distinctive company name is accepted even without the ticker.
    assert mentions_stock(
        "Vinamilk báo lãi quý 3", "VNM", "Công ty Cổ phần Sữa Việt Nam"
    ) is False
    assert mentions_stock(
        "Sữa Việt Nam báo lãi quý 3", "VNM", "Công ty Cổ phần Sữa Việt Nam"
    )


def test_legal_and_business_categories_take_priority_correctly():
    from stock_platform.modules.news.common import category

    assert category("UBCKNN xử phạt cổ đông lớn vì vi phạm công bố") == "legal"
    assert category("Cổ phiếu bị đưa vào diện cảnh báo trên HOSE") == "legal"
    assert category("Công ty trúng thầu dự án 500 tỷ đồng") == "business"
    assert category("Chia cổ tức 15% bằng tiền") == "dividend"
    assert category("Thông tin khác") == "other"


def test_sentiment_needs_enough_scored_headlines():
    from stock_platform.modules.fundamental.analysis.sentiment import analyze_news

    now = "2026-11-27T10:00:00"
    one = analyze_news([{"title": "Lợi nhuận tăng trưởng mạnh", "published_at": now}])
    assert one.n_scored == 1
    neutral = analyze_news([{"title": "Thông báo họp", "published_at": now}] * 4)
    assert neutral.n_scored == 0


def test_category_matches_whole_words_only():
    from stock_platform.modules.news.common import category

    # "khỏi top" folds to "khoi top", which must not count as "khởi tố".
    title = "Công ty đánh bật PV GAS khỏi top 10 lớn nhất thị trường"
    assert category(title) == "other"
    assert category("Khởi tố nguyên lãnh đạo công ty") == "legal"
    assert category("Lãi quý 3 tăng mạnh") == "earnings"
