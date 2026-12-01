"""Market-wide coverage, causal execution, aggregation and atomic publication."""

import hashlib
import json
from datetime import date, datetime
from types import SimpleNamespace

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from test_ml import sample_prices

from stock_platform.api.main import app
from stock_platform.modules.ml.store import VN
from stock_platform.modules.recommendations import market, market_data
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import Catalog, Dataset, MarketSnapshot, Symbol


@pytest.fixture
def market_store(tmp_path, monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(market, "Session", factory)
    monkeypatch.setattr(market_data, "Session", factory)
    monkeypatch.setattr(market_data, "ROOT", tmp_path)
    monkeypatch.setattr(market_data, "PRICE_DIR", tmp_path / "prices")
    market_data.PRICE_DIR.mkdir()
    with factory() as db:
        db.add(Dataset(id="demo", active=True, manifest={}, created_at="2026-01-01"))
        db.flush()
        for ticker, sector in [
            ("VCB", "Bank"),
            ("FPT", "Technology"),
            ("IPO", "New sector"),
            ("MISS", "New sector"),
        ]:
            db.add(
                Symbol(
                    dataset_id="demo",
                    ticker=ticker,
                    name=ticker,
                    exchange="HOSE",
                    sector=sector,
                    industry=sector,
                    icb4=sector,
                    website="",
                )
            )
        db.add(Catalog(dataset_id="demo", data={"items": {}, "ratios": {}}))
        db.commit()
        _, symbols = market_data.universe(db)
    prices = sample_prices(n=600, banks=2).replace(
        {"ticker": {"B0": "VCB", "B1": "FPT"}}
    )
    ipo = prices[prices.ticker == "FPT"].tail(100).copy().assign(ticker="IPO")
    prices = pd.concat([prices, ipo], ignore_index=True)
    results = {}
    for ticker, frame in prices.groupby("ticker"):
        frame = frame.copy()
        frame["time"] = frame.time.dt.strftime("%Y-%m-%d")
        path = market_data.PRICE_DIR / f"{ticker}.parquet"
        frame.to_parquet(path, index=False)
        results[ticker] = {
            "ticker": ticker,
            "status": "ok",
            "file_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
    results["MISS"] = {"ticker": "MISS", "status": "no_data"}
    manifest = {
        "dataset_id": "demo",
        "symbols": symbols,
        "results": results,
        "finished_at": "2026-01-01",
    }
    (tmp_path / "sync-manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

    def session():
        with factory() as db:
            yield db

    app.dependency_overrides[get_session] = session
    try:
        yield factory, manifest
    finally:
        app.dependency_overrides.pop(get_session, None)
        engine.dispose()


def test_full_market_publish_covers_banks_other_sectors_and_missing_data(market_store):
    factory, _ = market_store
    result = market.build(years=1)
    assert (
        result["requested"] == 4 and result["eligible"] == 2 and result["sectors"] == 3
    )
    with factory() as db:
        report = db.get(MarketSnapshot, market.PUBLIC_KEY).payload
        assert report["excluded"] == 2
        assert report["exclusions"] == {"insufficient_history": 1, "no_data": 1}
        fpt = db.get(MarketSnapshot, market.stock_key(result["run_id"], "FPT")).payload
        assert (
            fpt["summary"]["eligible"]
            and fpt["backtest"]["results"]["rule_v1"]["trades"] >= 0
        )
        assert "equity" not in fpt["backtest"]["results"]["rule_v1"]
        assert report["overall"]["count"] == 2
        assert len(report["overall"]["equity"]) > 100
    # A repeated build is deterministic even when fetch timestamps change.
    assert market.build(years=1)["run_id"] == result["run_id"]


def test_read_api_pagination_filters_and_no_recomputation(market_store, monkeypatch):
    result = market.build(years=1)

    def forbidden(*a, **k):
        raise AssertionError("Web must not recompute or collect")

    monkeypatch.setattr(market, "build", forbidden)
    monkeypatch.setattr(market_data, "sync", forbidden)
    with TestClient(app) as client:
        root = "/api/v1/backtests/rules"
        assert client.get(root).json()["eligible"] == 2
        page = client.get(root + "/stocks?limit=2").json()
        assert len(page["items"]) == 2 and page["total"] == 4 and page["has_more"]
        second = client.get(root + "/stocks?limit=2&offset=2").json()
        assert not second["has_more"]
        assert {r["ticker"] for r in page["items"]}.isdisjoint(
            r["ticker"] for r in second["items"]
        )
        assert client.get(root + "/stocks?scope=eligible").json()["total"] == 2
        assert client.get(root + "/stocks?scope=excluded").json()["total"] == 2
        assert (
            client.get(root + "/stocks?sector=Technology").json()["items"][0]["ticker"]
            == "FPT"
        )
        assert client.get(root + "/stocks?q=fpt").json()["total"] == 1
        assert client.get(root + "/stocks?limit=101").status_code == 422
        assert client.get(root + "/sector?name=Technology").json()["count"] == 1
        assert "stocks" not in client.get(root + "/sector?name=Technology").json()
        assert client.get(root + "/sector?name=Unknown").status_code == 404
        detail = client.get(root + f"/stocks/FPT?run_id={result['run_id']}").json()
        assert detail["summary"]["eligible"] and "position_inputs" not in detail
        assert client.get(root + "/stocks/NONE").status_code == 404
        # Historical backtest is readable; old data cannot become a fresh live buy.
        live = client.get("/api/v1/stocks/FPT/rules").json()
        assert live["status"] == "stale" and live["signal"] == "wait"
        assert live["backtest"]


def test_failed_build_does_not_replace_published_run(market_store, monkeypatch):
    factory, _ = market_store
    with factory() as db:
        db.add(
            MarketSnapshot(
                key=market.PUBLIC_KEY,
                payload={"run_id": "previous", "dataset_id": "demo"},
                fetched_at="2026-01-01",
            )
        )
        db.commit()

    def fail(*a):
        raise RuntimeError("Storage unavailable")

    monkeypatch.setattr(market, "_write_batch", fail)
    with pytest.raises(RuntimeError):
        market.build(years=1)
    with factory() as db:
        assert db.get(MarketSnapshot, market.PUBLIC_KEY).payload["run_id"] == "previous"


def test_published_results_are_hidden_when_dataset_changes(market_store):
    factory, _ = market_store
    market.build(years=1)
    with factory() as db:
        db.get(Dataset, "demo").active = False
        db.add(
            Dataset(id="replacement", active=True, manifest={}, created_at="2026-01-01")
        )
        db.commit()
    with TestClient(app) as client:
        assert client.get("/api/v1/backtests/rules").json()["status"] == "pending"
        assert client.get("/api/v1/backtests/rules/stocks").status_code == 404


def test_aggregation_uses_account_nav_and_trade_weighted_win_rate():
    days = pd.date_range("2026-01-01", periods=3)

    def item(values, trades, win):
        result = {
            "equity": [
                {"time": str(t.date()), "value": v * market.CAPITAL / 100}
                for t, v in zip(days, values)
            ],
            "trades": trades,
            "win_rate": win,
            "open_positions": 0,
        }
        return {"backtest": {"results": {"rule_v1": result, "hold": result}}}

    result = market.aggregate(
        [item([100, 200, 100], 1, 1), item([100, 100, 200], 3, 0)], days
    )
    assert result["results"]["rule_v1"]["return"] == pytest.approx(0.5)
    assert result["results"]["rule_v1"]["max_drawdown"] == 0
    assert result["results"]["rule_v1"]["trades"] == 4
    assert result["results"]["rule_v1"]["win_rate"] == pytest.approx(0.25)
    assert market.aggregate([], days)["status"] == "insufficient_data"


def test_provider_validation_rejects_future_invalid_and_ambiguous_candles():
    today = int(datetime(2026, 11, 30, tzinfo=VN).timestamp())
    future = int(datetime(2026, 12, 1, tzinfo=VN).timestamp())
    raw = [
        {
            "symbol": "FPT",
            "t": [today, future],
            "o": [100, 100],
            "h": [110, 110],
            "l": [90, 90],
            "c": [105, 105],
            "v": [0, 100],
        }
    ]
    bars, rejected = market_data.parse_bars(raw, "FPT", date(2026, 11, 30))
    assert len(bars) == 1 and bars[0]["volume"] == 0 and rejected == 1
    with pytest.raises(ValueError):
        market_data.parse_bars(raw, "VCB", date(2026, 11, 30))
    raw[0]["h"] = [110]
    with pytest.raises(ValueError):
        market_data.parse_bars(raw, "FPT", date(2026, 11, 30))
    raw[0].update(t=[today, today], h=[110, 110], c=[105, 106])
    with pytest.raises(ValueError):
        market_data.parse_bars(raw, "FPT", date(2026, 11, 30))


def test_collector_reuses_valid_cache_but_never_corrupt_data(tmp_path, monkeypatch):
    monkeypatch.setattr(market_data, "PRICE_DIR", tmp_path)
    monkeypatch.setattr(market_data, "closed_cutoff", lambda: date(2026, 11, 30))
    monkeypatch.setattr(market_data.time, "sleep", lambda _: None)
    raw = [
        {
            "symbol": "FPT",
            "t": [int(datetime(2026, 11, 30, tzinfo=VN).timestamp())],
            "o": [100],
            "h": [110],
            "l": [90],
            "c": [105],
            "v": [0],
        }
    ]
    calls = []

    def post(*a, **k):
        calls.append(1)
        return SimpleNamespace(raise_for_status=lambda: None, json=lambda: raw)

    monkeypatch.setattr(
        market_data, "_threads", SimpleNamespace(client=SimpleNamespace(post=post))
    )
    assert market_data.collect_one("FPT")["status"] == "ok"
    assert market_data.collect_one("FPT")["cached"] and len(calls) == 1
    (tmp_path / "FPT.parquet").write_bytes(b"corrupt")
    assert market_data.collect_one("FPT")["status"] == "ok" and len(calls) == 2


def test_band_violation_flags_unadjusted_split_but_not_normal_moves():
    import pandas as pd
    from stock_platform.modules.recommendations.market_data import suspected_adjustments

    days = pd.bdate_range("2026-01-01", periods=40)
    close = [100.0] * 40
    close[10] = 106.5  # +6.5% on HOSE: normal ceiling move
    close[11:] = [106.5 / 1.5] * 29  # 1:1.5 bonus issue left unadjusted (-33%)
    prices = pd.DataFrame({"time": days, "close": close})
    hits = suspected_adjustments(prices, "HOSE", days)
    assert [d for d, _ in hits] == [str(days[11].date())]
    # The same -33% is not flagged on a session after a long suspension.
    gap = prices.drop(index=range(5, 11))
    assert suspected_adjustments(gap, "HOSE", days, max_gap=5) == []
    # UPCoM band is wider: a 14% move is a normal trade there, not on HOSE.
    close2 = [100.0] * 5 + [114.0] * 5
    p2 = pd.DataFrame({"time": days[:10], "close": close2})
    assert suspected_adjustments(p2, "UPCOM", days) == []
    assert len(suspected_adjustments(p2, "HOSE", days)) == 1


def test_compact_equity_is_base_100_and_keeps_last_session():
    from stock_platform.modules.recommendations.market import compact_equity

    days = [f"2026-01-{d:02d}" for d in range(1, 13)]
    results = {
        "rule_v1": {"equity": [{"time": t, "value": 1e8 + i * 1e6} for i, t in enumerate(days)]},
        "hold": {"equity": [{"time": t, "value": 2e8} for t in days]},
    }
    points = compact_equity(results, step=5)
    assert [p["time"] for p in points] == [days[0], days[5], days[10], days[11]]
    assert points[0] == {"time": days[0], "rule_v1": 100.0, "hold": 100.0}
    assert points[-1]["rule_v1"] == 111.0
    assert compact_equity({}) == []
