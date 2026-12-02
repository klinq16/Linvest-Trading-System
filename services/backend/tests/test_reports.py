import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from stock_platform.api.main import app
from stock_platform.integrations.ssi import SSIError
from stock_platform.modules.reports import builder, snapshot
from stock_platform.modules.reports.builder import (
    ReportOptions,
    cagr,
    valuation_scenarios,
)
from stock_platform.modules.technicals.indicators import (
    analyze_bars,
    ema,
    normalize_comparison,
    rsi,
)
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import Annual, Catalog, Dataset, Symbol


def test_technical_endpoint_includes_original_ohlc_and_source(monkeypatch):
    from stock_platform.api import reports

    bars = [{"time": "2026-11-27", "open": 100, "high": 110,
             "low": 90, "close": 105, "volume": 1000}]
    monkeypatch.setattr(reports.ssi, "prices", lambda ticker, days: {
        "bars": bars, "source": "SSI", "basis": "unverified", "stale": True,
    })
    # Empty in-memory DB: no stored bars, so the endpoint falls back to SSI.
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)

    def session():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_session] = session
    try:
        result = TestClient(app).get("/api/v1/stocks/VCB/technical")
    finally:
        app.dependency_overrides.pop(get_session, None)
    assert result.status_code == 200
    data = result.json()
    assert data["bars"] == bars
    assert data["count"] == 1
    assert data["source"] == "SSI"
    assert data["stale"] is True


def test_wilder_rsi_boundaries_and_warmup():
    assert rsi(list(range(1, 30))) == 100
    assert rsi(list(range(30, 1, -1))) == 0
    assert rsi([100] * 30) == 50
    assert rsi([100] * 14) is None
    # Wilder's original worked example: 14 initial changes then one update.
    prices = [
        44.34,
        44.09,
        44.15,
        43.61,
        44.33,
        44.83,
        45.10,
        45.42,
        45.84,
        46.08,
        45.89,
        46.03,
        45.61,
        46.28,
        46.28,
        46.00,
    ]
    assert rsi(prices) == pytest.approx(66.2496, abs=0.001)


def test_daily_indicators_flat_and_missing_ohlc():
    rows = [
        {"time": str(i).zfill(3), "close": 100, "high": 101, "low": 99, "volume": 10}
        for i in range(220)
    ]
    m = analyze_bars(rows)["metrics"]
    assert m["sma200"] == m["bb_lower"] == m["bb_upper"] == 100
    assert m["macd_histogram"] == 0
    assert m["atr14"] == 2
    assert m["volume_ratio"] == 1
    assert ema([1, 2, 3, 4], 3) == [None, None, 2, 3]
    assert analyze_bars([{"time": "1", "close": 100}])["metrics"]["atr14"] is None
    with pytest.raises(ValueError):
        analyze_bars(rows + [rows[-1]])


def test_normalized_prices_use_common_start_date():
    a = [
        {"time": "1", "close": 10},
        {"time": "2", "close": 20},
        {"time": "3", "close": 30},
    ]
    b = [{"time": "2", "close": 200}, {"time": "3", "close": 180}]
    assert normalize_comparison(a, b) == [
        {"time": "2", "stock": 100, "benchmark": 100},
        {"time": "3", "stock": 150, "benchmark": 90},
    ]


def test_scenarios_validate_and_preserve_user_assumptions():
    for options in [{"pe_base": 10}, {"pb_bear": 3, "pb_base": 2, "pb_bull": 4}]:
        with pytest.raises(ValidationError):
            ReportOptions(**options)
    options = ReportOptions(
        pe_bear=8, pe_base=10, pe_bull=12, pb_bear=1, pb_base=2, pb_bull=3
    )
    v = valuation_scenarios(1000, 8000, 10000, options)
    assert v["targets"] == {"bear": 8000, "base": 13000, "bull": 18000}
    assert v["upside"] == pytest.approx(0.3)
    assert len(valuation_scenarios(-1, 8000, 10000, options)["methods"]) == 1
    assert cagr(-1, 10, 5) is None


def test_report_api_preserves_zeros_and_reports_unavailable_sources(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(snapshot, "REPORT_DIR", tmp_path)
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        ds = Dataset(
            id="test",
            active=True,
            manifest={"notes": []},
            created_at="2026-01-01T00:00:00+00:00",
        )
        db.add(ds)
        db.commit()
        db.add_all(
            [
                Symbol(
                    dataset_id="test",
                    ticker="FPT",
                    name="FPT",
                    exchange="HOSE",
                    sector="Tech",
                    industry="Tech",
                    icb4="Tech",
                    website="",
                ),
                Catalog(
                    dataset_id="test",
                    data={
                        "items": {
                            "is_doanh_so_thuan": {
                                "name": "Revenue",
                                "statement": "income_statement",
                            },
                            "bs_tong_tai_san": {
                                "name": "Assets",
                                "statement": "balance_sheet",
                            },
                            "bs_tong_no_phai_tra": {
                                "name": "Debt",
                                "statement": "balance_sheet",
                            },
                            "bs_von_chu_so_huu": {
                                "name": "Equity",
                                "statement": "balance_sheet",
                            },
                        },
                        "ratios": {},
                    },
                ),
                Annual(
                    dataset_id="test",
                    ticker="FPT",
                    year=2025,
                    values={
                        "is_doanh_so_thuan": 0,
                        "bs_tong_tai_san": 100,
                        "bs_tong_no_phai_tra": 80,
                        "bs_von_chu_so_huu": 50,
                    },
                    ratios={},
                ),
            ]
        )
        db.commit()

    def unavailable(*args, **kwargs):
        raise SSIError("Source unavailable")

    monkeypatch.setattr(builder.ssi, "prices", unavailable)
    monkeypatch.setattr(builder.ssi, "security", unavailable)

    def session():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_session] = session
    try:
        client = TestClient(app)
        response = client.post("/api/v1/stocks/FPT/report", json={})
        assert response.status_code == 200
        data = response.json()
        assert data["summary"][0]["revenue"] == 0
        assert data["quote"]["price"] is None
        assert data["technical"]["count"] == 0
        assert data["valuation"]["targets"]["base"] is None
        assert any(
            c["status"] == "WARN" and "2025" in c["name"] for c in data["checks"]
        )
        assert any(c["status"] == "SKIP" for c in data["checks"])
        assert client.get("/api/v1/reports/" + data["id"]).json() == data
        assert client.post("/api/v1/stocks/NONE/report", json={}).status_code == 404
        assert (
            client.post("/api/v1/stocks/FPT/report", json={"pb_base": 2}).status_code
            == 422
        )
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_snapshots_expire_and_reject_path_traversal(tmp_path, monkeypatch):
    monkeypatch.setattr(snapshot, "REPORT_DIR", tmp_path)
    result = snapshot.save_report({"value": 0})
    assert snapshot.read_report(result["id"])["value"] == 0
    result["expires_at"] = (
        datetime.now(timezone.utc) - timedelta(seconds=1)
    ).isoformat()
    snapshot.report_path(result["id"]).write_text(json.dumps(result), encoding="utf8")
    with pytest.raises(TimeoutError):
        snapshot.read_report(result["id"])
    with pytest.raises(ValueError):
        snapshot.report_path("../.env")


def test_default_multiples_come_from_saved_fundamental_valuation():
    from stock_platform.modules.reports.builder import (
        apply_default_multiples,
        default_multiples,
    )

    rec = {
        "valuation": {
            "methods": [
                {
                    "key": "pe_relative",
                    "values": {"bear": 8000, "base": 12000, "bull": 16000},
                    "inputs": {"EPS dự phóng": 1000, "Nguồn bội số": "trung vị nhóm cùng ngành"},
                },
                {
                    "key": "pb_relative",
                    "values": {"bear": 9000, "base": 15000, "bull": 18000},
                    "inputs": {"BVPS": 10000},
                },
                {"key": "dcf", "values": {"base": 1}, "inputs": {}},
            ]
        }
    }
    d = default_multiples(rec)
    assert d["pe"] == {"bear": 8.0, "base": 12.0, "bull": 16.0, "source": "trung vị nhóm cùng ngành"}
    assert (d["pb"]["bear"], d["pb"]["bull"]) == (0.9, 1.8)
    assert default_multiples({}) == {} and default_multiples({"valuation": {}}) == {}

    # Empty inputs are filled; the user's own snapshot options are not rewritten.
    options = ReportOptions()
    effective, filled, warnings = apply_default_multiples(options, d)
    assert effective.pe_base == 12.0 and effective.pb_bull == 1.8
    assert options.pe_base is None and filled == sorted(
        f"{k}_{s}" for k in ("pe", "pb") for s in ("bear", "base", "bull")
    )
    assert warnings == []

    # A bank-style P/E of 1–3× is kept (user choice) but flagged as implausible.
    manual = ReportOptions(pe_bear=1, pe_base=2, pe_bull=3)
    effective, filled, warnings = apply_default_multiples(manual, d)
    assert effective.pe_base == 2 and "pe_base" not in filled
    assert len(warnings) == 1 and "ngoài khoảng hợp lý" in warnings[0]


def test_low_confidence_or_history_defaults_are_flagged():
    from stock_platform.modules.reports.builder import default_warnings

    history = {"pe": {"bear": 16, "base": 18, "bull": 19, "source": "lịch sử 5 năm của chính doanh nghiệp"}}
    sector = {"pe": {"bear": 8, "base": 10, "bull": 12, "source": "trung vị nhóm cùng ngành"}}
    low = {"confidence": "THẤP", "confidence_reason": "upside ngoài dải"}
    warnings = default_warnings(["pe_base"], history, low)
    assert len(warnings) == 2 and "THẤP" in warnings[0] and "upside ngoài dải" in warnings[0]
    # SSI history is adjusted, so the caveat must not claim share-count inflation.
    assert "lịch sử 5 năm" in warnings[1] and "phóng đại" not in warnings[1]
    assert default_warnings(["pe_base"], sector, {"confidence": "CAO"}) == []
    # User-entered multiples are not attributed to the saved valuation.
    assert default_warnings([], history, low) == []
    # Large upside driven by the ROE-based justified P/B gets a sensitivity note.
    bank = {
        "confidence": "CAO",
        "upside": 0.74,
        "methods": [{"inputs": {"P/B hợp lý": 2.63, "ROE bq 3 năm": 0.2177}}],
    }
    note = default_warnings(["pb_base"], sector, bank)
    assert len(note) == 1 and "ROE bình quân 21,8%" in note[0]
    assert default_warnings(["pb_base"], sector, {**bank, "upside": 0.2}) == []
    # Any other gap of 50% or more, either direction, gets a general caveat.
    plain = {"confidence": "CAO", "upside": 0.571, "methods": [{"inputs": {"P/E mục tiêu": 20}}]}
    general = default_warnings(["pe_base"], sector, plain)
    assert len(general) == 1 and general[0].startswith("Chênh lệch +57% ")
    assert default_warnings(["pe_base"], sector, {**plain, "upside": -0.69})[0].startswith("Chênh lệch -69%")
    # Low confidence already carries its own warning.
    assert len(default_warnings(["pe_base"], sector, {**plain, "confidence": "THẤP"})) == 1
