"""Shared rule semantics, entry events, position exits and independent API."""

import pandas as pd
import test_ml
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from stock_platform.api.main import app
from stock_platform.modules.ml.backtest import simulate
from stock_platform.modules.recommendations import service
from stock_platform.modules.recommendations.logic import (
    VERSION,
    entry_checks,
    exits,
    qualified,
)
from stock_platform.persistence.models import DailyPrice, MarketSnapshot
from test_ml import sample_prices, scores

db = (
    test_ml.db
)  # Reuse the isolated database fixture without application state leakage.


def passing_row():
    return {
        "price_ema29": 0.1,
        "price_ema50": 0.15,
        "ema_spread": 0.01,
        "macd_gap": 0.001,
        "macd_pct": 0.01,
        "macd_signal_pct": 0.009,
        "rsi14": 60.0,
        "volume_ratio": 1.2,
        "market_ema50": 0.1,
        "adv20": 6e9,
        "atr_pct": 0.02,
    }


def test_all_entry_conditions_and_missing_values():
    row = passing_row()
    assert qualified(row)
    assert len(entry_checks(row)) == 7
    for name in ("price_ema29", "ema_spread", "volume_ratio", "market_ema50"):
        assert not qualified({**row, name: None})
    assert not qualified({**row, "rsi14": 71})
    assert not qualified({**row, "adv20": 4e9})
    assert qualified({**row, "rsi14": 50, "adv20": 5e9})


def test_entry_only_when_conditions_newly_become_true(monkeypatch):
    rows = pd.DataFrame(
        [
            {
                **passing_row(),
                "ticker": "VCB",
                "time": pd.Timestamp(f"2026-11-{d}"),
                "volume_ratio": v,
            }
            for d, v in [(23, 0.8), (24, 1.2), (25, 1.3), (26, 0.8), (27, 1.2)]
        ]
    )
    monkeypatch.setattr(service, "dataset", lambda _: rows)
    result = service.rule_rows(None)
    assert result.rule_entry.tolist() == [False, True, False, False, True]


def test_exits_ema_stop_and_time_have_explicit_reasons():
    assert exits(100, 90, 80, 5) == []
    assert len(exits(100, 100, 80, 5)) == 1
    assert len(exits(100, 90, 100, 5)) == 1
    assert len(exits(100, 90, 80, 20)) == 1


def test_rule_exit_at_next_open_after_closed_ema_signal():
    prices = sample_prices(banks=1)
    rows = scores(prices).iloc[:25].copy()
    rows["rule_entry"] = False
    rows.loc[rows.index[0], "rule_entry"] = True
    rows["price_ema50"] = 0.1
    rows["atr_pct"] = 0.5  # Keep the stop away; isolate the EMA exit.
    rows.loc[rows.index[3], "price_ema50"] = -0.01
    result = simulate(prices, rows, mode="rule_v1", capital=1e8)
    assert result["trades"] == 1
    trade = result["trade_log"][0]
    assert trade["time"] == str(rows.iloc[4].time.date())
    # The web trade log: entry at the next open, exit reason, prices with slippage.
    assert trade["entry_time"] == str(rows.iloc[1].time.date())
    assert trade["sessions"] == 3
    assert trade["reason"] == "Giá đóng cửa xuống dưới hoặc bằng EMA50."
    assert trade["entry_price"] > 0 and trade["exit_price"] > 0


def test_rule_live_checks_do_not_change_when_future_prices_change():
    prices = sample_prices()
    cutoff = prices.time.sort_values().unique()[270]
    before = service.rule_rows(prices)
    prices.loc[prices.time > cutoff, ["open", "high", "low", "close"]] *= 2
    after = service.rule_rows(prices)
    fields = ["macd_gap", "rule_qualified", "rule_entry"]
    pd.testing.assert_frame_equal(
        before.loc[before.time <= cutoff, fields],
        after.loc[after.time <= cutoff, fields],
    )


def save_snapshot(engine):
    payload = {
        "ticker": "VCB",
        "version": VERSION,
        "session": "2026-11-27",
        "status": "ready",
        "signal": "wait",
        "checks": [],
        "close": 49000,
        "ema50": 55000,
        "position_inputs": [{"session": "2026-11-23", "atr_prior": 1000}],
        "disclaimer": "research",
    }
    with Session(engine) as s:
        s.add(MarketSnapshot(key="rules:VCB", payload=payload, fetched_at="2026-11-30"))
        for day in [
            "2026-11-23",
            "2026-11-24",
            "2026-11-25",
            "2026-11-26",
            "2026-11-27",
        ]:
            s.add(
                DailyPrice(
                    ticker="VNINDEX",
                    time=day,
                    open=100,
                    high=110,
                    low=90,
                    close=100,
                    volume=1000,
                    source="fixture",
                    basis="unverified",
                    fetched_at="2026-11-30",
                )
            )
        s.commit()


def test_rules_api_independent_of_active_ml_model(db, monkeypatch):
    save_snapshot(db)
    monkeypatch.setattr(service, "is_stale", lambda *args: False)
    client = TestClient(app)
    result = client.get("/api/v1/stocks/VCB/rules")
    assert result.status_code == 200
    assert result.json()["status"] == "ready"
    assert "position_inputs" not in result.json()
    assert client.get("/api/v1/stocks/FPT/rules").json()["status"] == "insufficient_data"
    assert client.get("/api/v1/stocks/UNKNOWN/rules").status_code == 404


def test_holding_position_validation_and_sell(db, monkeypatch):
    save_snapshot(db)
    monkeypatch.setattr(service, "is_stale", lambda *args: False)
    client = TestClient(app)
    url = "/api/v1/stocks/VCB/rules"
    assert client.get(url + "?entry_date=2026-11-23").status_code == 400
    assert client.get(url + "?entry_date=2026-11-23&entry_price=-1").status_code == 422
    assert (
        client.get(url + "?entry_date=2026-12-01&entry_price=52000").status_code == 400
    )
    result = client.get(url + "?entry_date=2026-11-23&entry_price=52000").json()
    assert result["holding"]["signal"] == "sell"
    assert result["holding"]["stop"] == 50000
    assert result["holding"]["holding_sessions"] == 5
    assert result["holding"]["settled"]


def test_stale_data_never_reports_a_fresh_buy_or_hold(db, monkeypatch):
    save_snapshot(db)
    monkeypatch.setattr(service, "is_stale", lambda *args: True)
    result = (
        TestClient(app)
        .get("/api/v1/stocks/VCB/rules?entry_date=2026-11-23&entry_price=52000")
        .json()
    )
    assert result["status"] == "stale"
    assert result["holding"]["signal"] == "insufficient_data"
