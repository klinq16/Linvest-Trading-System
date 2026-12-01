"""New reports freeze an existing recommendation and original market bars."""

from datetime import datetime
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from stock_platform.api.main import app
from stock_platform.modules.fundamental import narrative
from stock_platform.modules.ml.store import VN
from stock_platform.modules.reports import builder
from stock_platform.modules.reports.builder import ReportOptions
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import (
    Catalog,
    DailyPrice,
    Dataset,
    ResearchAnalysis,
    Symbol,
)


@pytest.fixture
def reports(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    today = datetime.now(VN).date().isoformat()
    bars = [
        {"time": today, "open": 100, "high": 112, "low": 95, "close": 110, "volume": 0}
    ]
    with Session(engine) as db:
        db.add_all(
            [
                Dataset(id="demo", active=True, manifest={}, created_at=today),
                Dataset(id="other", active=False, manifest={}, created_at=today),
            ]
        )
        db.flush()
        db.add(
            Symbol(
                dataset_id="demo",
                ticker="VCB",
                name="VCB",
                exchange="HOSE",
                sector="Bank",
                industry="Bank",
                icb4="Bank",
                website="",
            )
        )
        db.add(Catalog(dataset_id="demo", data={"items": {}, "ratios": {}}))
        db.add(
            DailyPrice(
                ticker="VNINDEX",
                time=today,
                open=100,
                high=112,
                low=95,
                close=110,
                volume=0,
                source="SSI",
                basis="unverified",
                fetched_at=today,
            )
        )
        db.commit()
    monkeypatch.setattr(
        builder.ssi,
        "prices",
        lambda *a: {
            "bars": bars,
            "source": "SSI",
            "basis": "unverified",
            "as_of": today,
            "fetched_at": today,
            "stale": False,
        },
    )
    monkeypatch.setattr(
        builder.ssi,
        "security",
        lambda *a: {"shares": 1000, "source": "SSI", "fetched_at": today},
    )
    generation = MagicMock(side_effect=AssertionError("Reports must not generate AI"))
    monkeypatch.setattr(narrative, "generate", generation)

    def session():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_session] = session
    try:
        yield engine, today, bars, generation
    finally:
        app.dependency_overrides.pop(get_session, None)
        engine.dispose()


def saved_analysis(dataset, identifier, today, rating="NẮM GIỮ"):
    return ResearchAnalysis(
        id=identifier,
        dataset_id=dataset,
        ticker="VCB",
        created_at=today,
        version="fundamental-v1",
        input_hash=identifier,
        inputs={},
        payload={
            "ticker": "VCB",
            "status": "ready",
            "session": today,
            "financial_period": "FY2025",
            "rating": rating,
            "price": 110,
            "total_score": 61,
            "valuation": {
                "target": {"bear": 90, "base": 105, "bull": 130},
                "upside": 105 / 110 - 1,
            },
        },
        narrative={
            "source": "rules",
            "status": "disabled",
            "text": "Stored Vietnamese assessment",
        },
    )


def test_report_and_web_use_same_analysis_and_snapshot_is_immutable(reports):
    engine, today, bars, generation = reports
    with Session(engine) as db:
        db.add(saved_analysis("demo", "a" * 32, today))
        db.add(saved_analysis("other", "z" * 32, today, "MUA"))
        db.commit()
    with TestClient(app) as client:
        live = client.get("/api/v1/stocks/VCB/fundamental-recommendation").json()
        result = client.post("/api/v1/stocks/VCB/report", json={"chart_days": 30})
        assert result.status_code == 200
        data = result.json()
        assert data["version"] == 3
        assert data["research_commentary"]["analysis_id"] == live["id"]
        assert data["research_commentary"]["source"] == "rules"
        assert data["recommendation"] == live
        assert data["recommendation"]["rating"] == "NẮM GIỮ"
        assert data["recommendation"]["total_score"] == 61
        assert data["price_history"]["bars"] == bars
        assert data["options"]["chart_days"] == 30
        with Session(engine) as db:
            row = db.get(ResearchAnalysis, "a" * 32)
            row.payload = {**row.payload, "rating": "BÁN", "total_score": 10}
            db.commit()
        assert client.get("/api/v1/reports/" + data["id"]).json() == data
    generation.assert_not_called()


def test_pending_and_stale_analysis_keep_explicit_status(reports):
    engine, _today, _, generation = reports
    with TestClient(app) as client:
        data = client.post("/api/v1/stocks/VCB/report", json={}).json()
        assert data["recommendation"]["status"] == "pending"
        assert data["recommendation"]["rating"] == "THEO DÕI"
        assert "valuation" not in data["recommendation"]
        with Session(engine) as db:
            db.add(saved_analysis("demo", "b" * 32, "2020-01-01"))
            db.commit()
        data = client.post("/api/v1/stocks/VCB/report", json={}).json()
        assert data["recommendation"]["status"] == "stale"
        assert data["recommendation"]["rating"] == "NẮM GIỮ"
        assert data["recommendation"]["price"] == 110
        assert data["recommendation"]["valuation"]["target"]["base"] == 105
        assert data["recommendation"]["message"]
    generation.assert_not_called()


def test_chart_range_is_a_validated_snapshot_option():
    assert ReportOptions().chart_days == 90
    for days in [0, 30, 90, 180, 365]:
        assert ReportOptions(chart_days=days).chart_days == days
    with pytest.raises(ValidationError):
        ReportOptions(chart_days=45)
