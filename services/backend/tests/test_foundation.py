import gzip
import hashlib
import json
from datetime import datetime, timedelta, timezone
from io import BytesIO

import pytest
from defusedxml import ElementTree
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from stock_platform.api.main import app
from stock_platform.modules.news.ingest import parse_article
from stock_platform.persistence.database import Base, get_session
from stock_platform.persistence.models import Annual, Dataset
from stock_platform.runtime import import_data


@pytest.fixture
def store(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(import_data, "Session", factory)

    def session():
        with factory() as db:
            yield db

    app.dependency_overrides[get_session] = session
    yield factory
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def bundle(tmp_path):
    symbols = [
        {
            "ticker": "FPT",
            "name": "Công ty FPT",
            "exchange": "HOSE",
            "sector": "Công nghệ",
            "industry": "Phần mềm",
            "icb4": "Phần mềm",
            "website": "",
        }
    ]
    catalog = {
        "items": {
            "is_doanh_so_thuan": {"name": "Doanh thu", "statement": "income_statement"}
        },
        "ratios": {
            "roe": {
                "name": "ROE",
                "group": "Sinh lời",
                "formula": "LNST / VCSH",
                "fmt": "0.00%",
            }
        },
    }
    (tmp_path / "symbols.json").write_text(json.dumps(symbols), encoding="utf-8")
    (tmp_path / "catalog.json").write_text(json.dumps(catalog), encoding="utf-8")
    with gzip.open(tmp_path / "annuals.jsonl.gz", "wt", encoding="utf-8") as f:
        f.write(
            json.dumps(
                {
                    "ticker": "FPT",
                    "year": 2025,
                    "values": {"is_doanh_so_thuan": 0},
                    "ratios": {"roe": 0.2},
                }
            )
            + "\n"
        )
    manifest = {
        "rows": 1,
        "notes": [],
        "sha256": {
            name: hashlib.sha256((tmp_path / name).read_bytes()).hexdigest()
            for name in ["symbols.json", "catalog.json", "annuals.jsonl.gz"]
        },
    }
    (tmp_path / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    return tmp_path


def test_import_idempotency_and_zero(store, bundle):
    first = import_data.import_bundle(bundle)
    assert not first["reused"]
    assert import_data.import_bundle(bundle)["reused"]
    with store() as db:
        assert db.scalar(select(func.count()).select_from(Annual)) == 1
        assert db.scalar(select(Annual)).values["is_doanh_so_thuan"] == 0
        assert db.scalar(select(Dataset)).active


def test_tampered_bundle_rejected_before_writing(store, bundle):
    (bundle / "symbols.json").write_text("[]", encoding="utf-8")
    with pytest.raises(ValueError, match="checksum"):
        import_data.import_bundle(bundle)
    with store() as db:
        assert db.scalar(select(func.count()).select_from(Dataset)) == 0


def test_wrong_row_count_rolls_back(store, bundle):
    m = json.loads((bundle / "manifest.json").read_text())
    m["rows"] = 2
    (bundle / "manifest.json").write_text(json.dumps(m))
    with pytest.raises(ValueError, match="row count"):
        import_data.import_bundle(bundle)
    with store() as db:
        assert db.scalar(select(func.count()).select_from(Dataset)) == 0


def test_end_to_end_read_and_excel_without_llm(store, bundle):
    import_data.import_bundle(bundle)
    with TestClient(app) as client:
        assert client.get("/ready").status_code == 200
        assert client.get("/api/v1/symbols?q=cong ty").json()["total"] == 1
        overview = client.get("/api/v1/stocks/fpt/overview").json()
        assert overview["series"][0]["revenue"] == 0
        assert overview["series"][0]["profit"] is None
        assert client.get("/api/v1/stocks/INVALID/overview").status_code == 404
        assert client.get("/api/v1/stocks/FPT/news").json()["coverage"] == "pending"
        response = client.get("/api/v1/stocks/FPT/export.xlsx")
        assert response.status_code == 200
        wb = load_workbook(BytesIO(response.content))
        assert "Tỷ số" in wb.sheetnames
        assert wb["Kết quả kinh doanh"]["C2"].value == 0


def test_no_dataset_reports_unready(store):
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/ready").status_code == 503
        assert client.get("/api/v1/data/status").json()["ready"] is False


def test_news_window_missing_date_and_ticker_boundary():
    now = datetime(2026, 11, 29, tzinfo=timezone.utc)

    def article(title, days):
        d = (now - timedelta(days=days)).strftime("%a, %d %b %Y %H:%M:%S +0000")
        return ElementTree.fromstring(
            f"<item><title>{title}</title><link>https://example.com/a</link><pubDate>{d}</pubDate></item>"
        )

    assert parse_article(article("FPT kết quả kinh doanh", 29), "FPT", now)
    assert parse_article(article("FPT kết quả kinh doanh", 30), "FPT", now) is None
    assert parse_article(article("FPT kết quả", 31), "FPT", now) is None
    assert parse_article(article("FPT kết quả", -1), "FPT", now) is None
    assert parse_article(article("AFPTX kết quả", 1), "FPT", now) is None
    assert (
        parse_article(
            ElementTree.fromstring("<item><title>FPT</title></item>"), "FPT", now
        )
        is None
    )


def test_ambiguous_cross_exchange_annuals_are_not_published(tmp_path):
    import importlib.util
    from pathlib import Path

    path = Path(__file__).resolve().parents[3] / "tools/arminer-export/export_bundle.py"
    spec = importlib.util.spec_from_file_location("arminer_bridge", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    bundle = tmp_path / "annuals.jsonl.gz"
    records = [
        {"ticker": "AAA", "year": 2025, "values": {"revenue": 10}},
        {"ticker": "AAA", "year": 2025, "values": {"revenue": 20}},
        {"ticker": "FPT", "year": 2025, "values": {"revenue": 0}},
        {"ticker": "FPT", "year": 2025, "values": {"revenue": 0}},
    ]
    with gzip.open(bundle, "wt", encoding="utf-8") as f:
        f.writelines(json.dumps(r) + "\n" for r in records)
    count, ambiguous = module.deduplicate_annuals(bundle)
    assert count == 1 and ambiguous == [("AAA", 2025)]
    with gzip.open(bundle, "rt", encoding="utf-8") as f:
        assert json.loads(f.readline())["values"]["revenue"] == 0


def test_duplicate_bundle_rejected_in_dry_run(store, bundle):
    with gzip.open(bundle / "annuals.jsonl.gz", "rt", encoding="utf-8") as f:
        line = f.read()
    with gzip.open(bundle / "annuals.jsonl.gz", "wt", encoding="utf-8") as f:
        f.write(line + line)
    manifest = json.loads((bundle / "manifest.json").read_text())
    manifest["sha256"]["annuals.jsonl.gz"] = hashlib.sha256(
        (bundle / "annuals.jsonl.gz").read_bytes()
    ).hexdigest()
    manifest["rows"] = 2
    (bundle / "manifest.json").write_text(json.dumps(manifest))
    with pytest.raises(ValueError, match="Duplicate"):
        import_data.import_bundle(bundle, dry_run=True)
