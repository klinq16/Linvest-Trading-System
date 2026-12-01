import math
from datetime import date, timedelta

import pytest

from stock_platform.modules.technicals.risk import (
    level,
    LIQUIDITY_BANDS,
    market_context,
    max_drawdown,
    risk_metrics,
    stock_risk,
    volatility,
)


def bars(closes, volume=1_000_000, start=date(2024, 1, 1)):
    out, day = [], start
    for close in closes:
        while day.weekday() >= 5:
            day += timedelta(days=1)
        out.append({"time": day.isoformat(), "close": close, "volume": volume})
        day += timedelta(days=1)
    return out


def test_drawdown_reports_depth_peak_and_trough():
    closes = [100, 120, 90, 60, 80, 130]
    dd = max_drawdown([(str(i), c) for i, c in enumerate(closes)], 6)
    assert dd["value"] == pytest.approx(60 / 120 - 1)
    assert (dd["peak"], dd["trough"]) == ("1", "3")


def test_volatility_is_annualised_daily_stdev():
    closes = [(str(i), 100.0) for i in range(80)]
    assert volatility(closes, 60) == 0
    alternating = [(str(i), 100 if i % 2 else 102) for i in range(80)]
    assert volatility(alternating, 60) > 0.25


def test_liquidity_level_more_trading_is_lower_risk():
    assert level(20e9, LIQUIDITY_BANDS, False) == "low"
    assert level(3e9, LIQUIDITY_BANDS, False) == "medium"
    assert level(0.5e9, LIQUIDITY_BANDS, False) == "high"


def test_risk_metrics_plain_language_and_short_history():
    assert risk_metrics(bars([10] * 30))["state"] == "insufficient"
    stock = bars([100 + 10 * math.sin(i / 7) for i in range(300)], volume=200_000)
    bench = bars([1000 + 20 * math.sin(i / 7) for i in range(300)])
    result = risk_metrics(stock, bench)
    assert result["state"] == "ready" and "3y" not in result["windows"]
    one = result["windows"]["1y"]
    assert one["volatility"] > one["benchmark_volatility"]
    # 110 * 200k = 22 million VND/session: far below the 5 bn rule floor.
    assert result["liquidity"]["level"] == "high"
    assert any("5 tỷ" in o for o in result["observations"])
    assert result["beta"] is not None and result["beta"] > 1


def test_unadjusted_split_is_flagged_in_risk():
    closes = [100.0] * 100 + [50.0] * 100  # 2:1 split left unadjusted on HOSE
    result = stock_risk(bars(closes), bars([1000.0] * 200), "HOSE")
    assert len(result["adjustment_flags"]) == 1
    assert any("vượt biên độ" in o for o in result["observations"])


def test_market_context_trend_and_breadth():
    ctx = market_context(
        bars([1000 + i for i in range(60)]),
        {"advances": 300, "declines": 100, "unchanged": 50, "as_of": "2026-11-27"},
    )
    assert ctx["above_ema50"] is True and ctx["breadth"] == 0.75


def test_observations_use_vietnamese_number_and_date_format():
    from stock_platform.modules.technicals.risk import vn_date, vn_number

    assert vn_number(1234.56) == "1.234,6" and vn_number(0.64, 2) == "0,64"
    assert vn_date("2026-01-29") == "29/01/2026"


def test_stored_bars_require_one_year_and_fresh_data():
    from datetime import date, timedelta

    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from sqlalchemy.pool import StaticPool

    from stock_platform.modules.technicals.risk import stored_bars
    from stock_platform.persistence.database import Base
    from stock_platform.persistence.models import DailyPrice

    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    today = date.today()
    with Session(engine) as db:
        for i in range(300):
            day = (today - timedelta(days=i)).isoformat()
            db.add(DailyPrice(ticker="AAA", time=day, open=1, high=1, low=1, close=1,
                              volume=1, source="t", basis="t", fetched_at="t"))
            db.add(DailyPrice(ticker="OLD", time=(today - timedelta(days=i + 30)).isoformat(),
                              open=1, high=1, low=1, close=1, volume=1, source="t",
                              basis="t", fetched_at="t"))
        for i in range(100):
            db.add(DailyPrice(ticker="SHORT", time=(today - timedelta(days=i)).isoformat(),
                              open=1, high=1, low=1, close=1, volume=1, source="t",
                              basis="t", fetched_at="t"))
        db.commit()
        bars = stored_bars(db, "AAA")
        assert len(bars) == 300 and bars[0]["time"] < bars[-1]["time"]
        assert stored_bars(db, "OLD") is None  # last bar 30 days old
        assert stored_bars(db, "SHORT") is None  # under one year
        assert stored_bars(db, "NONE") is None


def test_period_returns_stock_vs_index():
    from stock_platform.modules.technicals.risk import period_returns

    closes = [(str(i), 100.0 + i) for i in range(300)]
    bench = [(str(i), 1000.0) for i in range(100)]
    r = period_returns(closes, bench)
    assert r["1T"]["stock"] == pytest.approx(399 / 378 - 1)  # 21 sessions back
    assert r["1T"]["benchmark"] == 0
    assert r["1N"]["benchmark"] is None  # index history shorter than 250
