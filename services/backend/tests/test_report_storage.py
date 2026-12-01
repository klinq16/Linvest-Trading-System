"""Report downloads survive separate requests without a writable filesystem."""

import io
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from stock_platform.api import reports
from stock_platform.api.main import app
from stock_platform.modules.reports import snapshot
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import ReportSnapshot


@pytest.fixture
def storage(tmp_path, monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    monkeypatch.setattr(snapshot, "REPORT_DIR", tmp_path / "must-not-be-created")

    def session():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_session] = session
    try:
        yield engine
    finally:
        app.dependency_overrides.pop(get_session, None)
        engine.dispose()


def test_snapshots_and_pdf_cache_persist_between_sessions(storage, monkeypatch):
    with Session(storage) as db:
        saved = snapshot.save_report({"profile": {"ticker": "VCB"}, "zero": 0}, db)
    with Session(storage) as db:
        assert snapshot.read_report(saved["id"], db) == saved
    renderer = MagicMock(side_effect=lambda *a, **k: io.BytesIO(b"%PDF-1.7 test"))
    monkeypatch.setattr(reports, "urlopen", renderer)
    url = f"/api/v1/reports/{saved['id']}"
    with TestClient(app) as client:
        assert client.get(url).json() == saved
        first = client.get(url + "/pdf")
    with TestClient(app) as client:
        second = client.get(url + "/pdf")
    assert first.status_code == second.status_code == 200
    assert first.content == second.content == b"%PDF-1.7 test"
    assert first.headers["content-type"] == "application/pdf"
    assert "VCB_research.pdf" in first.headers["content-disposition"]
    assert renderer.call_count == 1
    assert not snapshot.REPORT_DIR.exists()


def test_expired_or_invalid_reports_never_render(storage, monkeypatch):
    with Session(storage) as db:
        saved = snapshot.save_report({"profile": {"ticker": "VCB"}}, db)
        db.get(ReportSnapshot, saved["id"]).expires_at = (
            datetime.now(UTC) - timedelta(seconds=1)
        ).isoformat()
        db.commit()
    renderer = MagicMock()
    monkeypatch.setattr(reports, "urlopen", renderer)
    with TestClient(app) as client:
        assert client.get(f"/api/v1/reports/{saved['id']}").status_code == 410
        assert client.get(f"/api/v1/reports/{saved['id']}/pdf").status_code == 410
        assert client.get("/api/v1/reports/not-an-id/pdf").status_code == 404
    renderer.assert_not_called()


def test_invalid_renderer_output_is_not_cached(storage, monkeypatch):
    with Session(storage) as db:
        saved = snapshot.save_report({"profile": {"ticker": "VCB"}}, db)
    monkeypatch.setattr(
        reports, "urlopen", lambda *a, **k: io.BytesIO(b"<html>failure</html>")
    )
    with TestClient(app) as client:
        assert client.get(f"/api/v1/reports/{saved['id']}/pdf").status_code == 503
    with Session(storage) as db:
        assert snapshot.read_pdf(saved["id"], db) is None
