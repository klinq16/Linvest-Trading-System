from datetime import UTC, datetime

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
