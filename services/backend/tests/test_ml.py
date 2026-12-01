"""Temporal correctness, execution costs, migrations and read-only API contracts."""

from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from stock_platform.api.main import app
from stock_platform.modules.ml import features, jobs, training
from stock_platform.modules.ml.backtest import performance, simulate
from stock_platform.modules.ml.store import activation_issues
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import (
    DailyPrice,
    Dataset,
    MLModel,
    MLPrediction,
    Symbol,
)


def sample_prices(n=330, banks=2):
    dates = pd.bdate_range("2020-01-01", periods=n)
    parts = []
    for j, ticker in enumerate(["VNINDEX"] + [f"B{i}" for i in range(banks)]):
        close = 100 + 0.02 * np.arange(n) + 6 * np.sin(np.arange(n) / 13 + j)
        parts.append(
            pd.DataFrame(
                {
                    "ticker": ticker,
                    "time": dates,
                    "open": close - 0.2,
                    "high": close + 1,
                    "low": close - 1,
                    "close": close,
                    "volume": 1e9,
                    "basis": "unverified",
                }
            )
        )
    return pd.concat(parts, ignore_index=True)


def test_features_never_change_when_future_prices_change():
    prices = sample_prices()
    cutoff = sorted(prices.time.unique())[270]
    original = features.dataset(prices)
    prices.loc[prices.time > cutoff, ["open", "high", "low", "close", "volume"]] *= 2
    changed = features.dataset(prices)
    pd.testing.assert_frame_equal(
        original.loc[original.time <= cutoff, features.FEATURES],
        changed.loc[changed.time <= cutoff, features.FEATURES],
    )


def test_label_is_next_open_to_twenty_sessions_later_and_tail_is_unlabeled():
    prices = sample_prices()
    rows = features.dataset(prices)
    bar = rows.iloc[0]
    stock = prices[prices.ticker == bar.ticker].set_index("time")
    assert bar.entry_time == stock.index[200]
    assert bar.label_end == stock.index[220]
    assert bar.forward_return == pytest.approx(
        features.net_return(stock.open.iloc[200], stock.open.iloc[220])
    )
    assert rows.groupby("ticker").tail(21).label.isna().all()


def test_gap_does_not_forward_fill_a_candle_or_label():
    prices = sample_prices()
    gap = sorted(prices.time.unique())[260]
    prices = prices[~((prices.ticker == "B0") & (prices.time == gap))]
    rows = features.dataset(prices)
    assert rows[(rows.ticker == "B0") & (rows.time == gap)].empty
    assert (
        rows[(rows.ticker == "B0") & (rows.time < gap) & (rows.label_end >= gap)]
        .label.isna()
        .all()
    )


def test_short_gap_keeps_indicators_long_gap_restarts_warmup():
    prices = sample_prices()
    days = sorted(prices.time.unique())
    keys = ["price_ema29", "ema_spread", "macd_pct", "rsi14", "atr_pct", "adv20", "volume_ratio"]
    # One missing session: the very next session still has every rule input.
    short = prices[~((prices.ticker == "B0") & (prices.time == days[260]))]
    rows = features.dataset(short)
    after = rows[(rows.ticker == "B0") & (rows.time == days[261])]
    assert not after.empty and after[keys].notna().all(axis=None)
    # A suspension longer than the limit restarts EMA50 warm-up.
    gap = days[260 : 261 + features.MAX_GAP_SESSIONS]
    long = prices[~((prices.ticker == "B0") & prices.time.isin(gap))]
    rows = features.dataset(long)
    resumed = rows[(rows.ticker == "B0") & (rows.time == days[261 + features.MAX_GAP_SESSIONS])]
    assert resumed.empty or resumed.price_ema50.isna().all()


def test_date_split_purges_every_symbol_by_label_end():
    rows = features.dataset(sample_prices())
    cutoff = rows.time.max() - pd.Timedelta(days=40)
    split = features.split_before(rows, cutoff)
    assert (split.label_end < cutoff).all()
    assert len(split.ticker.unique()) == 2


def test_ema_seed_and_invalid_candles():
    assert features.ema(pd.Series([10, 20, 30, 60, 10]), 3).dropna().tolist() == [
        20,
        40,
        25,
    ]
    assert not features.valid_bar(
        {"open": 100, "close": 100, "high": 99, "low": 90, "volume": 10}
    )


def test_coverage_gate_refuses_short_history():
    assert not training.coverage(sample_prices())["ready"]


def test_flat_cash_does_not_create_a_sharpe_from_rounding_noise():
    result = performance([1e9, 1e9 + 1e-7, 1e9 - 1e-7, 1e9])
    assert result["sharpe"] == 0
    assert result["return"] == 0


def test_activation_requires_improvement_over_baseline():
    assert activation_issues(
        {
            "status": "evaluated",
            "family": "logistic",
            "threshold": 0.6,
            "validation": {
                "logistic": {
                    "brier": 0.26,
                    "baseline_brier": 0.25,
                    "calibration_error": 0.05,
                }
            },
        }
    )


def test_artifact_tamper_is_rejected_before_deserialization(tmp_path, monkeypatch):
    pytest.importorskip("joblib")
    monkeypatch.setattr(jobs, "ROOT", tmp_path)
    folder = tmp_path / "models" / "test"
    folder.mkdir(parents=True)
    path = folder / "serving.joblib"
    path.write_bytes(b"not a trusted artifact")
    model = MLModel(payload={"artifact": str(path), "artifact_hash": "wrong"})
    with pytest.raises(ValueError, match="checksum"):
        jobs.artifact_for(model)


def scores(prices):
    rows = features.dataset(prices)
    rows["probability"] = 0.9
    return rows


def test_simulator_holds_twenty_sessions_and_pays_costs():
    prices = sample_prices(banks=1)
    rows = scores(prices).iloc[:25]
    run = simulate(prices, rows)
    assert run["trades"] == 1
    stock = prices[prices.ticker == "B0"].set_index("time")
    buy, sell = stock.open.iloc[200], stock.open.iloc[220]
    assert run["trade_log"][0]["return"] == pytest.approx(
        features.net_return(buy, sell)
    )


def test_simulator_does_not_use_execution_day_low_to_fill_open_order():
    prices = sample_prices(banks=1)
    rows = scores(prices).iloc[:25]
    before = simulate(prices, rows)
    prices.loc[prices.ticker == "B0", ["high", "low"]] *= 0.3
    after = simulate(prices, rows)
    assert before["trade_log"] == after["trade_log"]


def test_simulator_does_not_advance_unsettled_cash():
    prices = sample_prices(banks=1)
    rows = scores(prices).iloc[:24]
    run = simulate(prices, rows)
    # First sale at index21, no new position until sale proceeds settle at index23.
    assert run["trades"] == 1
    assert run["open_positions"] == 1


def test_partial_sale_counts_as_one_completed_trade():
    prices = sample_prices(banks=1)
    rows = scores(prices).iloc[:25].copy()
    # Constrain sale participation to half the initial position for two sessions.
    rows.loc[rows.index[20:22], "adv20"] = 5e9
    run = simulate(prices, rows)
    assert run["trades"] == 1


@pytest.fixture
def db(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add(
            Dataset(id="test", active=True, created_at="2026-11-30", manifest={})
        )
        session.add_all(
            [
                Symbol(
                    dataset_id="test",
                    ticker=t,
                    name=t,
                    exchange="HOSE",
                    sector=sector,
                    industry="",
                    icb4="",
                )
                for t, sector in [("VCB", "Ngân hàng"), ("FPT", "Công nghệ")]
            ]
        )
        session.commit()
    app.dependency_overrides[get_session] = lambda: Session(engine)
    monkeypatch.setattr(jobs, "Session", lambda: Session(engine))
    yield engine
    app.dependency_overrides.clear()
    engine.dispose()


def test_api_empty_unsupported_and_unknown(db):
    client = TestClient(app)
    assert (
        client.get("/api/v1/stocks/VCB/recommendation").json()["status"]
        == "no_active_model"
    )
    assert (
        client.get("/api/v1/stocks/FPT/recommendation").json()["status"]
        == "unsupported"
    )
    assert client.get("/api/v1/stocks/UNKNOWN/recommendation").status_code == 404
    assert client.get("/api/v1/models/missing/evaluation").status_code == 404


def test_api_does_not_expose_artifacts_and_suppresses_stale_buy(db):
    with Session(db) as s:
        s.add(
            MLModel(
                version="v1",
                created_at="2026-11-30",
                active=True,
                payload={
                    "artifact": "secret-local-path",
                    "artifact_hash": "secret",
                    "evaluation": {"brier": 0.2},
                },
            )
        )
        s.flush()
        s.add(
            MLPrediction(
                ticker="VCB",
                session="2020-01-01",
                version="v1",
                created_at="2020-01-01",
                payload={"signal": "buy", "score": 80, "factors": []},
            )
        )
        s.commit()
    client = TestClient(app)
    result = client.get("/api/v1/stocks/VCB/recommendation").json()
    assert result["stale"] and result["signal"] == "wait"
    assert "secret" not in client.get("/api/v1/models/v1/evaluation").text


def test_sync_repeat_revisions_closed_sessions_and_partial_failure(db, monkeypatch):
    stamp = "2020-01-02"
    bar = {
        "time": stamp,
        "open": 100,
        "high": 110,
        "low": 90,
        "close": 101,
        "volume": 1000,
    }
    monkeypatch.setattr(
        jobs.ssi,
        "prices",
        lambda *args: {"bars": [bar], "source": "SSI", "stale": False},
    )
    assert jobs.sync()["failed"] == 0
    assert jobs.sync()["failed"] == 0
    with Session(db) as s:
        assert s.scalar(select(func.count()).select_from(DailyPrice)) == 2
    bar["close"] = 102
    jobs.sync()
    from stock_platform.persistence.models import PriceRevision

    with Session(db) as s:
        assert s.scalar(select(func.count()).select_from(PriceRevision)) == 2
    monkeypatch.setattr(
        jobs.ssi,
        "prices",
        lambda *args: {"bars": [bar], "source": "SSI", "stale": True},
    )
    assert jobs.sync()["failed"] == 2


def test_promotion_rejects_unqualified_candidate(db):
    with Session(db) as s:
        s.add(
            MLModel(
                version="bad",
                active=False,
                created_at="2026-11-30",
                payload={"serving_ready": False},
            )
        )
        s.commit()
    with pytest.raises(ValueError, match="not_eligible"):
        jobs.promote("bad")


def test_real_estimator_calibration_and_prediction():
    pytest.importorskip("sklearn")
    rows = features.dataset(sample_prices(1000, 3))
    boundary = rows.time.max() + pd.Timedelta(days=1)
    for family in ("logistic", "catboost"):
        if family == "catboost":
            pytest.importorskip("catboost")
        artifact = training.fit(rows, family, boundary)
        prediction = training.predict(artifact, rows.tail(5))
        assert np.isfinite(prediction).all()
        assert ((prediction >= 0) & (prediction <= 1)).all()


def test_migration_upgrade_and_downgrade(tmp_path, monkeypatch):
    from alembic import command
    from alembic.config import Config
    from pydantic import SecretStr
    from stock_platform.core.settings import settings

    backend = Path(__file__).resolve().parents[1]
    monkeypatch.setattr(
        settings,
        "database_url",
        SecretStr("sqlite:///" + (tmp_path / "migration.db").as_posix()),
    )
    monkeypatch.setattr(settings, "direct_database_url", SecretStr(""))
    config = Config(str(backend / "alembic.ini"))
    config.set_main_option("script_location", str(backend / "migrations"))
    command.upgrade(config, "head")
    command.downgrade(config, "0003")
    command.upgrade(config, "head")


def test_prediction_repeat_is_immutable_and_stores_simulation(db, monkeypatch):
    from stock_platform.modules.ml import training

    prices = sample_prices(330, 1)
    prices["ticker"] = prices.ticker.replace({"B0": "VCB"})
    with Session(db) as s:
        for row in prices.itertuples():
            s.add(
                DailyPrice(
                    ticker=row.ticker,
                    time=str(row.time.date()),
                    open=row.open,
                    high=row.high,
                    low=row.low,
                    close=row.close,
                    volume=row.volume,
                    source="fixture",
                    basis="unverified",
                    fetched_at="2026-11-30",
                )
            )
        s.add(
            MLModel(
                version="live",
                active=True,
                created_at="2026-11-30",
                payload={"threshold": 0.6, "probability_visible": True},
            )
        )
        s.commit()
    monkeypatch.setattr(
        jobs,
        "artifact_for",
        lambda model: {"background": {name: 0 for name in features.FEATURES}},
    )
    monkeypatch.setattr(
        training, "predict", lambda artifact, rows: np.full(len(rows), 0.7)
    )
    assert jobs.predict()["writes"] == 1
    monkeypatch.setattr(
        training, "predict", lambda artifact, rows: np.full(len(rows), 0.9)
    )
    assert jobs.predict()["writes"] == 0
    with Session(db) as s:
        saved = s.scalar(select(MLPrediction))
        assert saved.payload["probability"] == 0.7
        assert saved.payload["simulation"]["holding"] is False


def test_complete_training_produces_separate_holdout_and_serving_artifacts(
    tmp_path, monkeypatch
):
    pytest.importorskip("sklearn")
    pytest.importorskip("catboost")
    monkeypatch.setattr(training, "ROOT", tmp_path)
    # Smaller panel for lifecycle verification; the real coverage gate is tested separately.
    monkeypatch.setattr(
        training,
        "coverage",
        lambda prices: {"ready": True, "eligible": ["B0", "B1", "B2"], "banks": 3},
    )
    result = training.train(sample_prices(1400, 3), "fixture")
    assert result["status"] == "evaluated"
    assert result["evaluation"]["samples"] > 0
    assert (tmp_path / "models/fixture/evaluation.joblib").exists()
    assert (tmp_path / "models/fixture/serving.joblib").exists()
    assert (tmp_path / "models/fixture/holdout_predictions.parquet").exists()
    assert result["snapshot_hash"]
    assert len(result["code_hashes"]) == 3
