"""Research lifecycle, formula goldens, provenance and AI isolation."""

import copy
import gzip
import hashlib
import json
import sys
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from stock_platform.api.main import app
from stock_platform.core.settings import settings
from stock_platform.modules.fundamental import annual_cache, jobs, narrative, service
from stock_platform.modules.fundamental.analysis.composite import base_rating, combine
from stock_platform.modules.fundamental.analysis.ratios import compute_ratios
from stock_platform.modules.fundamental.analysis.ttm import (
    compute_ttm,
    deaccumulate_ytd,
)
from stock_platform.modules.fundamental.analysis.valuation import value_company
from stock_platform.modules.fundamental.data.fundamentals import StandardFinancials
from stock_platform.modules.ml.store import VN, now
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import (
    Annual,
    Catalog,
    DailyPrice,
    Dataset,
    MarketSnapshot,
    ResearchAnalysis,
    Symbol,
)


@pytest.fixture
def store(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(jobs, "Session", factory)
    monkeypatch.setattr(settings, "llm_enabled", False)

    def sessions():
        with factory() as db:
            yield db

    app.dependency_overrides[get_session] = sessions
    yield factory
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def panel(store):
    catalog = {
        "assets": ("Tổng tài sản", "balance_sheet"),
        "liabilities": ("Tổng nợ phải trả", "balance_sheet"),
        "equity": ("Vốn chủ sở hữu", "balance_sheet"),
        "minority": ("Lợi ích cổ đông không kiểm soát", "balance_sheet"),
        "ni": ("Lợi nhuận của Cổ đông của Công ty mẹ", "income_statement"),
        "totalni": ("Lợi nhuận sau thuế thu nhập doanh nghiệp", "income_statement"),
        "rev": ("Doanh thu thuần", "income_statement"),
        "pbt": ("Lợi nhuận trước thuế", "income_statement"),
        "cfo": ("Lưu chuyển tiền thuần từ hoạt động kinh doanh", "cash_flow"),
        "capex": ("Tiền chi mua sắm, xây dựng tài sản cố định", "cash_flow"),
        "depreciation": ("Khấu hao TSCĐ", "cash_flow"),
        "interest": ("Chi phí lãi vay", "income_statement"),
    }
    end = pd.Timestamp.now(tz=VN).tz_localize(None).normalize()
    dates = pd.bdate_range(end=end, periods=380)
    with store() as db:
        db.add(Dataset(id="test", created_at=now(), active=True, manifest={}))
        db.flush()
        db.add(
            Catalog(
                dataset_id="test",
                data={
                    "items": {
                        k: {"name": n, "statement": s} for k, (n, s) in catalog.items()
                    }
                },
            )
        )
        tickers = ["FPT", "VCB", "VIC", *["P" + str(i) for i in range(8)]]
        for i, ticker in enumerate(tickers):
            sector = "Ngân hàng" if ticker == "VCB" else "Công nghệ"
            db.add(
                Symbol(
                    dataset_id="test",
                    ticker=ticker,
                    name=ticker,
                    exchange="HOSE",
                    sector=sector,
                    industry=sector,
                    icb4=sector,
                    website="",
                )
            )
            for year in range(2021, 2026):
                db.add(
                    Annual(
                        dataset_id="test",
                        ticker=ticker,
                        year=year,
                        values={
                            "assets": 150e9,
                            "liabilities": 50e9,
                            "equity": 100e9,
                            "minority": 0,
                            "ni": (10 + i + year - 2021) * 1e9,
                            "totalni": (10 + i + year - 2021) * 1e9,
                            "rev": 100e9,
                            "pbt": 18e9,
                            "cfo": 18e9,
                            "capex": -4e9,
                            "depreciation": 3e9,
                            "interest": 1e9,
                        },
                        ratios={"roe": 0.15},
                    )
                )
            for j, day in enumerate(dates):
                close = 20000 + i * 1000 + j * 10 + np.sin(j / 8) * 300
                db.add(
                    DailyPrice(
                        ticker=ticker,
                        time=str(day.date()),
                        open=close,
                        high=close + 300,
                        low=close - 300,
                        close=close,
                        volume=1e6,
                        source="fixture",
                        basis="unverified",
                        fetched_at=now(),
                    )
                )
        for j, day in enumerate(dates):
            db.add(
                DailyPrice(
                    ticker="VNINDEX",
                    time=str(day.date()),
                    open=1000 + j,
                    high=1001 + j,
                    low=999 + j,
                    close=1000 + j,
                    volume=1e8,
                    source="fixture",
                    basis="unverified",
                    fetched_at=now(),
                )
            )
        db.add(
            MarketSnapshot(
                key="heatmap",
                fetched_at=now(),
                payload={
                    "dataset_id": "test",
                    "rows": [
                        {"ticker": t, "listed_shares": 1e7, "as_of": str(end.date())}
                        for t in tickers
                    ],
                },
            )
        )
        db.commit()
    return store


@pytest.mark.parametrize(
    "upside,rating",
    [
        (0.2, "MUA"),
        (0.19999, "KHẢ QUAN"),
        (0.1, "KHẢ QUAN"),
        (0.09999, "NẮM GIỮ"),
        (-0.05, "NẮM GIỮ"),
        (-0.05001, "KÉM KHẢ QUAN"),
        (-0.15, "KÉM KHẢ QUAN"),
        (-0.15001, "BÁN"),
    ],
)
def test_rating_boundaries(upside, rating):
    assert base_rating(upside) == rating


def test_upgrade_downgrade_and_watch_precedence():
    assert (
        combine({"quality": 70, "growth": 70, "sector": 70}, 0.15, "CAO").rating
        == "MUA"
    )
    assert (
        combine({"quality": 39, "growth": 39, "sector": 39}, 0.15, "CAO").rating
        == "NẮM GIỮ"
    )
    assert (
        combine({"quality": 99, "growth": 99, "sector": 99}, 0.5, "THẤP").rating
        == "THEO DÕI"
    )


def test_collect_prices_batches_new_rows_and_records_revisions(store, monkeypatch):
    from stock_platform.persistence.models import PriceRevision

    def bar(day, close):
        return {"time": day, "open": close, "high": close, "low": close, "close": close, "volume": 100}

    feed = {"bars": [bar("2026-11-02", 10), bar("2026-11-03", 11), bar("2026-11-03", 11)]}
    monkeypatch.setattr(jobs.ssi, "prices", lambda ticker, days: feed)
    with store() as db:
        db.add(DailyPrice(ticker="AAA", time="2020-01-02", open=5, high=5, low=5,
                          close=5, volume=1, source="SSI", basis="x", fetched_at="t"))
        db.commit()
        assert jobs.collect_prices(db, "AAA") == 2  # repeated bar counted once
        db.commit()
        feed["bars"] = [bar("2026-11-03", 12), bar("2026-11-04", 13)]
        assert jobs.collect_prices(db, "AAA") == 2
        db.commit()
        rows = {r.time: r.close for r in db.scalars(select(DailyPrice).where(DailyPrice.ticker == "AAA"))}
        assert rows == {"2020-01-02": 5, "2026-11-02": 10, "2026-11-03": 12, "2026-11-04": 13}
        revisions = list(db.scalars(select(PriceRevision)))
        assert [(r.time, r.previous["close"]) for r in revisions] == [("2026-11-03", 11.0)]
        feed["bars"] = [{"time": "2026-11-05", "open": 0, "high": 0, "low": 0, "close": 0, "volume": 0}]
        with pytest.raises(ValueError):
            jobs.collect_prices(db, "AAA")


def test_missing_news_score_explains_neutral_headlines():
    from stock_platform.modules.fundamental.analysis.sentiment import analyze_news

    news = [
        {"title": "MWG: CBTT giao dịch với người có liên quan", "published_at": "2026-11-20"},
        {"title": "MWG: Nghị quyết HĐQT", "published_at": "2026-11-21"},
    ]
    text = service.missing_reason("sentiment", news, analyze_news(news), None)
    assert "Có 2 tin" in text and "không tiêu đề nào" in text and "trung tính" in text
    assert service.missing_reason("sentiment", [], analyze_news([]), None).startswith("Không có tin")
    low = SimpleNamespace(confidence="THẤP")
    assert "Độ tin cậy định giá thấp" in service.missing_reason("valuation", [], None, low)


def test_large_gap_caps_confidence_at_medium():
    from stock_platform.modules.fundamental.analysis.valuation import confidence_level

    assert confidence_level(3, 1.4, 0.30) == ("CAO", False)
    assert confidence_level(3, 1.4, 0.44) == ("TRUNG BÌNH", True)   # MBB-like
    assert confidence_level(3, 1.4, -0.47) == ("TRUNG BÌNH", True)  # STB-like
    assert confidence_level(2, 1.4, 0.44) == ("TRUNG BÌNH", False)
    assert confidence_level(3, 1.4, -0.6) == ("THẤP", False)
    assert confidence_level(1, None, 0.1) == ("THẤP", False)


def test_rating_reason_uses_plain_wording():
    reasons = [
        combine({"quality": 70, "growth": 70, "sector": 70}, 0.15, "CAO").rating_reason,
        combine({"quality": 50, "growth": 50, "sector": 50}, 0.15, "CAO").rating_reason,
        combine({"quality": 99, "growth": 99, "sector": 99}, 0.5, "THẤP").rating_reason,
        combine({"quality": 80, "growth": 80, "sector": 80}, -0.4, "CAO").rating_reason,
    ]
    for text in reasons:
        assert text
        assert "upside" not in text.lower()
        assert "khuyến nghị" not in text.lower()


def test_cost_of_equity_floor_is_recorded():
    from stock_platform.modules.fundamental.analysis.valuation import cost_of_equity

    ke, beta = cost_of_equity(0.6, 0.03, 0.08)  # CAPM 7,8% < sàn 12%
    assert ke == pytest.approx(0.12) and beta == 0.6
    empty = SimpleNamespace(empty=True)

    def run(b):
        return value_company(empty, "NON_FINANCIAL", 0, 0, pd.DataFrame(), {}, b, 0.03)

    res = run(0.6)
    assert res.assumptions["ke_floor"] == pytest.approx(0.12)
    assert res.assumptions["ke_capm"] == pytest.approx(0.078)
    high = run(1.8)
    assert "ke_floor" not in high.assumptions  # CAPM 17,4% > sàn


def test_upstream_gordon_golden_and_method_exclusion():
    frame = pd.DataFrame(
        {
            "net_income_parent": [20e9] * 5,
            "equity": [100e9] * 5,
            "total_assets": [1000e9] * 5,
            "net_interest_income": [30e9] * 5,
        },
        index=range(2021, 2026),
    )
    fin = StandardFinancials("TST", frame, "fixture")
    val = value_company(
        fin, "BANK", 10000, 1e7, compute_ratios(fin, "BANK"), {}, beta=1, rf=0.03
    )
    assert {m.key for m in val.methods} == {"justified_pb"}
    # Ke floor 12% + 2% bank premium = 14%; g capped at 6%: (20% − 6%) / (14% − 6%).
    assert val.assumptions["bank_ke"] == pytest.approx(0.14)
    assert val.methods[0].inputs["Ke"] == pytest.approx(0.14)
    assert val.methods[0].inputs["P/B hợp lý"] == pytest.approx(0.14 / 0.08)
    for kind in ("SECURITIES", "INSURANCE", "REAL_ESTATE"):
        result = value_company(
            fin,
            kind,
            10000,
            1e7,
            compute_ratios(fin, kind),
            {"pe": (8, 10, 12), "pb": (1, 1.5, 2)},
            beta=1,
        )
        assert not {"justified_pb", "dcf_fcff", "ev_ebitda"} & {
            m.key for m in result.methods
        }


def test_unmapped_balance_sheet_skips_ev_methods():
    base = {
        "net_income_parent": [50e9] * 5,
        "equity": [400e9] * 5,
        "pbt": [60e9] * 5,
        "depreciation": [20e9] * 5,
        "cfo": [70e9] * 5,
        "capex": [-20e9] * 5,
    }
    quantiles = {"pe": (8, 10, 12), "pb": (1, 1.5, 2), "ev_ebitda": (6, 8, 10)}

    def keys(extra):
        frame = pd.DataFrame({**base, **extra}, index=range(2021, 2026))
        fin = StandardFinancials("TST", frame, "fixture")
        val = value_company(
            fin, "NON_FINANCIAL", 10000, 1e8, compute_ratios(fin, "NON_FINANCIAL"),
            quantiles, beta=1, rf=0.03,
        )
        return {m.key for m in val.methods}, val.skipped

    # VPL-like: every net-debt line is zero, so EV methods must not assume zero debt.
    zero = {f: [0.0] * 5 for f in ("cash", "short_investments", "short_debt", "long_debt")}
    methods, skipped = keys(zero)
    assert not {"ev_ebitda", "dcf_fcff"} & methods
    assert any("thiếu dữ liệu" in s for s in skipped)
    # A real balance sheet (some cash, no borrowings) keeps both.
    methods, _ = keys({**zero, "cash": [30e9] * 5})
    assert {"ev_ebitda", "dcf_fcff"} <= methods


def test_mapping_never_uses_balance_parent_equity_as_income():
    rows = [
        SimpleNamespace(year=2025, values={"bs_parent": 100, "ni": 20, "conflict": 30})
    ]
    catalog = {
        "bs_parent": {"name": "Vốn công ty mẹ", "statement": "balance_sheet"},
        "ni": {"name": "Lợi nhuận công ty mẹ", "statement": "income_statement"},
        "conflict": {"name": "Lợi nhuận công ty mẹ", "statement": "income_statement"},
    }
    fin = service.standardize("TST", rows, catalog)
    assert fin.get("net_income_parent") is None
    assert any("xung đột" in n for n in fin.notes)


def test_latest_year_missing_does_not_use_older_values():
    fin = StandardFinancials(
        "TST", pd.DataFrame({"equity": [100, np.nan]}, index=[2024, 2025]), "fixture"
    )
    assert fin.get("equity") is None


def test_ttm_rejects_gaps_conflicts_and_ytd_is_not_summed():
    q = pd.DataFrame(
        {
            "year": [2025] * 4,
            "quarter": [1, 2, 3, 4],
            "net_income_parent": [1, 2, 3, 4],
            "cfo": [10, 30, 60, 100],
        }
    )
    assert compute_ttm(q).get("net_income_parent") == 10
    assert not compute_ttm(q.iloc[[0, 2, 3]]).ok
    assert not compute_ttm(pd.concat([q, q.iloc[[0]].assign(net_income_parent=99)])).ok
    assert compute_ttm(deaccumulate_ytd(q)).get("cfo") == 100


def test_pipeline_is_idempotent_history_is_immutable_and_peers_exclude_self(
    panel, monkeypatch
):
    calls = []
    monkeypatch.setattr(
        jobs,
        "narrate",
        lambda p: calls.append(p["ticker"]) or narrative.fallback(p, "disabled"),
    )
    first = jobs.build("FPT")
    assert first["status"] == "ok", first
    assert calls == ["FPT"]
    assert jobs.build("FPT")["results"][0]["created"] is False
    assert calls == ["FPT"]
    with panel() as db:
        row = db.scalar(select(ResearchAnalysis))
        original = copy.deepcopy(row.payload)
        assert "FPT" not in row.payload["peer_comparison"]["peer_symbols"]
        bar = db.scalar(
            select(DailyPrice)
            .where(DailyPrice.ticker == "FPT")
            .order_by(DailyPrice.time.desc())
        )
        bar.close += 100
        bar.high += 100
        db.commit()
    assert jobs.build("FPT")["results"][0]["created"]
    with panel() as db:
        assert db.scalar(select(func.count()).select_from(ResearchAnalysis)) == 2
        assert db.get(ResearchAnalysis, first["results"][0]["id"]).payload == original


def test_api_read_only_history_scoped_and_stale(panel, monkeypatch):
    built = jobs.build("FPT")
    identifier = built["results"][0]["id"]
    monkeypatch.setattr(
        narrative, "generate", lambda *a: pytest.fail("GET must not call AI")
    )
    monkeypatch.setattr(
        jobs, "collect_prices", lambda *a: pytest.fail("GET must not collect")
    )
    client = TestClient(app)
    latest = client.get("/api/v1/stocks/FPT/fundamental-recommendation").json()
    assert latest["id"] == identifier and "inputs" not in latest
    assert (
        client.get("/api/v1/stocks/FPT/fundamental-recommendation/history").json()[
            "items"
        ][0]["id"]
        == identifier
    )
    assert (
        client.get(
            f"/api/v1/stocks/VCB/fundamental-recommendation/history/{identifier}"
        ).status_code
        == 404
    )
    assert (
        client.get("/api/v1/stocks/UNKNOWN/fundamental-recommendation").status_code
        == 404
    )
    assert (
        client.get("/api/v1/stocks/VCB/fundamental-recommendation").json()["status"]
        == "pending"
    )
    with panel() as db:
        db.add(
            MarketSnapshot(
                key="research-sync:FPT", fetched_at=now(), payload={"status": "failed"}
            )
        )
        db.commit()
    assert (
        client.get("/api/v1/stocks/FPT/fundamental-recommendation").json()["status"]
        == "stale"
    )
    assert jobs.build("FPT")["errors"][0]["error_type"] == "sync_failed"


def test_ai_changes_only_narrative_and_rejects_invented_data(panel, monkeypatch):
    built = jobs.build("FPT")
    with panel() as db:
        payload = db.get(ResearchAnalysis, built["results"][0]["id"]).payload
    original = copy.deepcopy(payload)
    monkeypatch.setattr(settings, "llm_enabled", True)
    monkeypatch.setattr(settings, "openai_model", "configured-model")
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test-secret"))
    monkeypatch.setattr(narrative, "generate", lambda *a: a[-1])
    assert narrative.narrate(payload)["source"] == "ai"
    assert payload == original
    monkeypatch.setattr(
        narrative, "generate", lambda *a: a[-1] + " Giá mục tiêu 999999 VND."
    )
    assert narrative.narrate(payload)["status"] == "invalid_output"

    def fail(*args):
        raise TimeoutError("test-secret must never be logged")

    monkeypatch.setattr(narrative, "generate", fail)
    assert narrative.narrate(payload)["status"] == "provider_error"
    assert payload == original


@pytest.mark.parametrize(
    "source,output",
    [
        ("Giảm −5%.", "Giảm 5%."),
        ("Xếp hạng MUA.", "Xếp hạng BÁN."),
        ("Giá 10 VND.", "Giá 10 USD."),
        ("ROE 20%.", "ROE 20%. EPS 100."),
    ],
)
def test_narrative_rejects_changed_numbers_units_ratings(source, output):
    assert not narrative.valid_output(output, source)


@pytest.mark.parametrize(
    "provider,module_name,effort",
    [
        ("openai", "openai", "none"),
        ("openai", "openai", ""),
        ("gemini", "google.genai", "none"),
    ],
)
def test_provider_adapters_no_real_api_calls(
    provider, module_name, effort, monkeypatch
):
    monkeypatch.setattr(settings, "openai_reasoning_effort", effort)
    captured = {}

    class Client:
        def __init__(self, **kwargs):
            captured["init"] = kwargs
            self.responses = self
            self.models = self

        def __enter__(self):
            return self

        def __exit__(self, *a):
            pass

        def create(self, **kwargs):
            captured["call"] = kwargs
            return SimpleNamespace(output_text="Nhận định.", status="completed")

        def generate_content(self, **kwargs):
            captured["call"] = kwargs
            return SimpleNamespace(
                text="Nhận định.", candidates=[SimpleNamespace(finish_reason="STOP")]
            )

    if provider == "openai":
        monkeypatch.setitem(sys.modules, module_name, SimpleNamespace(OpenAI=Client))
    else:
        genai = pytest.importorskip("google.genai")
        monkeypatch.setattr(genai, "Client", Client)
    assert (
        narrative.generate(provider, "configured-model", "secret", "Nhận định.")
        == "Nhận định."
    )
    assert captured["call"]["model"] == "configured-model"
    if provider == "openai":
        assert captured["init"]["max_retries"] == 0
        assert captured["call"]["max_output_tokens"] == settings.llm_max_output_tokens
        assert captured["call"]["store"] is False
        if effort:
            assert captured["call"]["reasoning"] == {"effort": effort}
        else:
            assert "reasoning" not in captured["call"]


def test_new_migration_roundtrip(tmp_path, monkeypatch):
    from pathlib import Path

    from alembic import command
    from alembic.config import Config

    monkeypatch.setattr(settings, "direct_database_url", SecretStr(""))
    monkeypatch.setattr(
        settings,
        "database_url",
        SecretStr("sqlite:///" + (tmp_path / "migration.sqlite").as_posix()),
    )
    config = Config(str(Path(__file__).parents[1] / "alembic.ini"))
    command.upgrade(config, "head")
    command.downgrade(config, "0004")
    command.upgrade(config, "head")


def test_quarterly_import_scope_ytd_and_publication(panel, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "quarterly_import_dir", str(tmp_path))
    frame = pd.DataFrame(
        {
            "year": [2025] * 4,
            "quarter": [1, 2, 3, 4],
            "published_at": ["2026-01-30"] * 4,
            "basis": ["cashflow-ytd"] * 4,
            "consolidated": [True] * 4,
            "source": ["VCI raw"] * 4,
            "total_assets": [150e9] * 4,
            "total_liabilities": [50e9] * 4,
            "equity": [100e9] * 4,
            "net_income_parent": [1e9, 2e9, 3e9, 4e9],
            "revenue": [10e9] * 4,
            "cfo": [10e9, 30e9, 60e9, 100e9],
        }
    )
    frame.to_parquet(tmp_path / "FPT.parquet")
    with panel() as db:
        symbol = db.scalar(select(Symbol).where(Symbol.ticker == "FPT"))
        ds = db.get(Dataset, "test")
        assert jobs.collect_quarters(db, ds, symbol) == 4
        db.commit()
        context = service.load_context(db)
        own = context["universe"].loc[context["universe"].symbol == "FPT"].iloc[0]
        assert own.ni_ttm == 10e9 and own.ni_period == "TTM Q4/2025"
    frame["consolidated"] = False
    frame.to_parquet(tmp_path / "FPT.parquet")
    with panel() as db, pytest.raises(ValueError, match="consolidated"):
        jobs.collect_quarters(
            db,
            db.get(Dataset, "test"),
            db.scalar(select(Symbol).where(Symbol.ticker == "FPT")),
        )


def test_mapping_can_follow_indicator_rename_without_using_older_year():
    rows = [
        SimpleNamespace(year=2024, values={"old": 100}),
        SimpleNamespace(year=2025, values={"new": 120}),
    ]
    catalog = {
        "old": {"name": "Doanh số thuần", "statement": "income_statement"},
        "new": {"name": "Doanh thu thuần", "statement": "income_statement"},
    }
    fin = service.standardize("TST", rows, catalog)
    assert fin.get("revenue", 2024) == 100
    assert fin.get("revenue", 2025) == 120


def test_macro_retains_fred_source_and_observation_date():
    result = service.macro_for(
        {
            "fred": {"ust_10y": {"2026-01-01": 4.0, "2026-10-01": 4.2}},
            "fred_sources": {"ust_10y": "FRED API"},
        },
        "BANK",
        "Ngân hàng",
    )
    assert result.international_rows[0]["source"] == "FRED API"
    assert result.international_rows[0]["date"] == "2026-10-01"


def test_unapplied_research_schema_returns_readable_error_with_cors(panel):
    with panel() as db:
        ResearchAnalysis.__table__.drop(db.get_bind())
    client = TestClient(app)
    origin = settings.allowed_origins.split(",")[0].strip()
    for suffix in ("", "/history", "/history/missing"):
        response = client.get(
            "/api/v1/stocks/FPT/fundamental-recommendation" + suffix,
            headers={"Origin": origin},
        )
        assert response.status_code == 503
        assert "migration" in response.json()["detail"]
        assert response.headers.get("access-control-allow-origin") == origin


def test_local_annual_cache_requires_exact_dataset_and_file_hash(tmp_path, monkeypatch):
    monkeypatch.setattr(annual_cache, "BUNDLE_ROOT", tmp_path)
    path = tmp_path / "annuals.jsonl.gz"
    with gzip.open(path, "wt", encoding="utf-8") as f:
        f.write(
            json.dumps(
                {
                    "ticker": "FPT",
                    "year": 2025,
                    "values": {"profit": 100},
                    "ratios": {"roe": 0.2},
                }
            )
            + "\n"
        )
    hashes = {"annuals.jsonl.gz": hashlib.sha256(path.read_bytes()).hexdigest()}
    dataset = SimpleNamespace(
        id=hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest(),
        manifest={"sha256": hashes},
    )
    rows = list(annual_cache.imported_annuals(dataset))
    assert rows[0].ticker == "FPT" and rows[0].values["profit"] == 100
    assert (
        annual_cache.imported_annuals(
            SimpleNamespace(id="different", manifest=dataset.manifest)
        )
        is None
    )
    path.write_bytes(b"changed")
    assert annual_cache.imported_annuals(dataset) is None


def test_ai_disabled_or_unconfigured_never_calls_provider(panel, monkeypatch):
    row = jobs.build("FPT")["results"][0]
    with panel() as db:
        payload = db.get(ResearchAnalysis, row["id"]).payload
    monkeypatch.setattr(narrative, "generate", lambda *a: pytest.fail("must not call"))
    assert narrative.narrate(payload)["status"] == "disabled"
    monkeypatch.setattr(settings, "llm_enabled", True)
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_model", "")
    assert narrative.narrate(payload)["status"] == "unconfigured"


@pytest.mark.parametrize("initial", ["disabled", "unconfigured"])
def test_complete_skipped_narrative_once_preserves_analysis(
    panel, monkeypatch, initial
):
    row_id = jobs.build("FPT")["results"][0]["id"]
    with panel() as db:
        row = db.get(ResearchAnalysis, row_id)
        row.narrative = {**row.narrative, "status": initial}
        original = copy.deepcopy(
            (row.payload, row.inputs, row.input_hash, row.created_at)
        )
        db.commit()
    monkeypatch.setattr(settings, "llm_enabled", True)
    monkeypatch.setattr(jobs, "configured", lambda: ("openai", "model", "fake"))
    calls = []

    def generate(payload):
        with panel() as db:
            assert db.get(ResearchAnalysis, row_id).narrative["status"] == "attempted"
        calls.append(payload)
        return {"source": "ai", "status": "ready", "text": "Nhận định đã diễn giải."}

    monkeypatch.setattr(jobs, "narrate", generate)
    assert jobs.narrate_existing("FPT")["status"] == "ready"
    assert jobs.narrate_existing("FPT")["reason"] == "already_attempted"
    assert len(calls) == 1
    with panel() as db:
        row = db.get(ResearchAnalysis, row_id)
        assert (row.payload, row.inputs, row.input_hash, row.created_at) == original
        assert db.scalar(select(func.count()).select_from(ResearchAnalysis)) == 1


@pytest.mark.parametrize(
    "initial", ["attempted", "provider_error", "invalid_output", "ready"]
)
def test_complete_narrative_does_not_retry_paid_attempt(panel, monkeypatch, initial):
    row_id = jobs.build("FPT")["results"][0]["id"]
    with panel() as db:
        row = db.get(ResearchAnalysis, row_id)
        row.narrative = {**row.narrative, "status": initial}
        db.commit()
    monkeypatch.setattr(settings, "llm_enabled", True)
    monkeypatch.setattr(jobs, "configured", lambda: ("openai", "model", "fake"))
    monkeypatch.setattr(jobs, "narrate", lambda *args: pytest.fail("must not call"))
    assert jobs.narrate_existing("FPT")["reason"] == "already_attempted"


def test_peer_group_prefers_narrow_level_with_three_peers():
    from types import SimpleNamespace

    from stock_platform.modules.fundamental.service import peer_group

    rows = [("DGW", "Bán lẻ CD", "Bán lẻ"), ("FRT", "Bán lẻ CD", "Bán lẻ"),
            ("PET", "Bán lẻ CD", "Bán lẻ"), ("VJC", "Hàng không", "Du lịch"),
            ("HVN", "Hàng không", "Du lịch"), ("VPL", "Giải trí", "Du lịch")]
    candidates = pd.DataFrame(
        [{"symbol": s, "icb4": i4, "industry": ind, "sector": "Dịch vụ Tiêu dùng",
          "liquidity_flag": True} for s, i4, ind in rows]
    )
    mwg = SimpleNamespace(icb4="Bán lẻ CD", industry="Bán lẻ", sector="Dịch vụ Tiêu dùng")
    peers, level, _ = peer_group(candidates, mwg, 3)
    assert level == "icb4" and set(peers.symbol) == {"DGW", "FRT", "PET"}
    # Too few at every narrow level: widen to the sector.
    vjc = SimpleNamespace(icb4="Hàng không", industry="Du lịch", sector="Dịch vụ Tiêu dùng")
    peers, level, _ = peer_group(candidates, vjc, 4)
    assert level == "sector" and len(peers) == 6
