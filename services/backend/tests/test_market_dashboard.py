import time

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from stock_platform.api.main import app
from stock_platform.integrations.ssi import SSIClient
from stock_platform.modules.market import heatmap, performance
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import Dataset, MarketSnapshot, Symbol


@pytest.fixture
def market_store():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory.begin() as db:
        db.add(
            Dataset(id="market-test", active=True, created_at="2026-11-29", manifest={})
        )
        db.flush()
        for ticker in ["VAB", "VCB", "VNM"]:
            db.add(
                Symbol(
                    dataset_id="market-test",
                    ticker=ticker,
                    name=ticker,
                    exchange="HOSE",
                    sector="Bank",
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


def test_autocomplete_prefix_and_index_validation(market_store):
    with TestClient(app) as client:
        r = client.get("/api/v1/symbols?q=v&page_size=8")
        assert r.status_code == 200
        assert [s["ticker"] for s in r.json()["items"]] == ["VCB", "VNM", "VAB"]
        assert client.get("/api/v1/symbols?q=vcb").json()["items"][0]["ticker"] == "VCB"
        assert client.get("/api/v1/market/heatmap").json()["state"] == "pending"
        assert client.get("/api/v1/market/heatmap?period=bad").status_code == 422
        assert client.get("/api/v1/indices/INVALID/prices").status_code == 404


def test_price_performance_uses_calendar_reference_and_preserves_missing():
    bars = [
        {"time": "2026-10-25", "close": 100},
        {"time": "2026-10-29", "close": 150},
        {"time": "2026-11-27", "close": 120},
    ]
    assert performance(bars, "1m") == pytest.approx(20)
    assert performance(bars, "1d") == pytest.approx(-20)
    assert performance(bars, "3m") is None
    assert performance([], "1d") is None


def test_heatmap_same_session_weight_and_median(market_store):
    def row(ticker, value, ret, day="2026-11-27"):
        return {
            "ticker": ticker,
            "name": ticker,
            "sector": "Bank",
            "market_cap": value,
            "as_of": day,
            "returns": {"1m": ret},
        }

    with market_store.begin() as db:
        db.add(
            MarketSnapshot(
                key="heatmap",
                fetched_at="2026-11-29",
                payload={
                    "dataset_id": "market-test",
                    "rows": [
                        row("VCB", 100, 10),
                        row("VNM", 200, -20),
                        row("VAB", 50, None),
                        row("OLD", 1000, 99, "2026-11-26"),
                        row("MISSING", None, 20),
                    ],
                    "as_of": "2026-11-27",
                    "source": "SSI",
                    "basis": "test",
                    "total": 5,
                    "errors": [],
                },
            )
        )
    with market_store() as db:
        data = heatmap(db, "market-test")
        # OLD (last trade before the common session) stays on the map by size
        # but has no comparable return, so the sector median is unchanged.
        assert data["represented"] == 4 and data["stale_count"] == 1
        assert data["sectors"][0]["value"] == 1350
        assert data["sectors"][0]["performance"] == -5
        assert data["sectors"][0]["comparable"] == 2
        # Cap-weighted: VCB start 100/1.1, VNM start 200/0.8 -> -40.9 on 340.9.
        bank = data["sectors"][0]
        assert round(bank["weighted_performance"], 2) == round(
            (300 - (100 / 1.1 + 200 / 0.8)) / (100 / 1.1 + 200 / 0.8) * 100, 2
        )
        assert round(bank["contribution"], 6) == round(bank["weighted_performance"], 6)
        old = next(c for c in data["sectors"][0]["children"] if c["ticker"] == "OLD")
        assert old["stale_price"] is True and old["performance"] is None
        assert heatmap(db, "different-dataset")["state"] == "pending"


def test_each_index_has_distinct_cache_and_uses_index_query():
    def handle(request):
        if request.url.path.endswith("auth/token"):
            return httpx.Response(
                200,
                json={"accessToken": "test", "expiresAt": (time.time() + 3600) * 1000},
            )
        symbol = request.url.params.get("index")
        assert symbol in ["VNINDEX", "HNXINDEX", "UPCOMINDEX"]
        assert "symbol" not in request.url.params
        value = {"VNINDEX": 1600, "HNXINDEX": 250, "UPCOMINDEX": 100}[symbol]
        if request.url.path.endswith("indexSummary"):
            return httpx.Response(
                200, json=[{"indexValue": value, "tradingDate": "2026/11/27"}]
            )
        return httpx.Response(
            200,
            json={
                "data": [{"tradingDate": "2026/11/27", "close": value}],
                "pagesCount": 1,
            },
        )

    client = SSIClient("key", "secret", httpx.MockTransport(handle))
    for symbol, value in [("VNINDEX", 1600), ("HNXINDEX", 250), ("UPCOMINDEX", 100)]:
        assert client.index(symbol)["price"] == value
        assert client.prices(symbol)["bars"][0]["close"] == value


def test_long_history_uses_contiguous_small_windows_and_handles_no_content():
    from datetime import date, timedelta

    windows = []

    def handle(request):
        if request.url.path.endswith("auth/token"):
            return httpx.Response(
                200,
                json={"accessToken": "test", "expiresAt": (time.time() + 3600) * 1000},
            )
        start = date.fromisoformat(request.url.params["from"].replace("/", "-"))
        end = date.fromisoformat(request.url.params["to"].replace("/", "-"))
        assert (end - start).days <= 89
        if windows:
            assert start == windows[-1][1] + timedelta(days=1)
        windows.append((start, end))
        return httpx.Response(
            200,
            json={
                "data": [{"tradingDate": end.isoformat(), "close": 100}],
                "pagesCount": 1,
            },
        )

    client = SSIClient("key", "secret", httpx.MockTransport(handle))
    assert len(client.prices("HNXINDEX", 365)["bars"]) == 5
    assert len(windows) == 5

    def empty(request):
        if request.url.path.endswith("auth/token"):
            return httpx.Response(
                200,
                json={"accessToken": "test", "expiresAt": (time.time() + 3600) * 1000},
            )
        return httpx.Response(200, json={"code": 204, "msg": "No Content"})

    assert (
        SSIClient("key", "secret", httpx.MockTransport(empty)).prices("OLD")["bars"]
        == []
    )
