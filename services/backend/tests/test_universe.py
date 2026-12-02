from types import SimpleNamespace

from stock_platform.core.universe import universe, universe_tickers, with_peers


def sym(ticker, icb4, industry="Ngân hàng", sector="Tài chính"):
    return SimpleNamespace(ticker=ticker, icb4=icb4, industry=industry, sector=sector)


def test_vn30_file_has_30_unique_tickers_and_provenance():
    data = universe("vn30")
    tickers = universe_tickers("VN30")
    assert len(tickers) == len(set(tickers)) == 30
    assert {"MCH", "TCX"} <= set(tickers) and not {"TPB", "PLX"} & set(tickers)
    assert data["effective_from"] and data["source"] and data["verified"] is False


def test_with_peers_adds_largest_same_type_peers_only():
    symbols = [
        sym("VCB", "Ngân hàng"),
        sym("AAA", "Ngân hàng"),
        sym("BBB", "Ngân hàng"),
        sym("CCC", "Ngân hàng"),
        sym("XYZ", "Xây dựng", "Xây dựng và Vật liệu", "Công nghiệp"),
    ]
    caps = {"VCB": 500, "AAA": 300, "BBB": 100, "CCC": None, "XYZ": 900}
    out = with_peers(symbols, ["VCB", "MISSING"], caps, per_group=2)
    # Members first; peers ordered by market cap; no cap -> skipped; other type excluded.
    assert out == ["VCB", "AAA"]
    assert with_peers(symbols, ["VCB"], caps, per_group=5) == ["VCB", "AAA", "BBB"]


def test_universe_summary_reads_stored_results_only():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from sqlalchemy.pool import StaticPool

    from stock_platform.modules.universe_summary import universe_summary
    from stock_platform.persistence.database import Base
    from stock_platform.persistence.models import Dataset, Symbol

    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(Dataset(id="d", active=True, created_at="t", manifest={}))
        db.add(Symbol(dataset_id="d", ticker="VCB", name="Vietcombank", exchange="HOSE",
                      sector="Tài chính", industry="Ngân hàng", icb4="Ngân hàng", website=""))
        db.commit()
        d = universe_summary(db, "vn30")
    assert d["key"] == "VN30" and len(d["rows"]) == 30 and d["analysed"] == 0
    vcb = next(r for r in d["rows"] if r["ticker"] == "VCB")
    assert vcb["name"] == "Vietcombank" and vcb["status"] == "pending"
    assert vcb["volatility"] is None  # no stored prices -> no risk numbers invented
    # Level-2 industry is shown, and the scenario range fields exist for the ruler.
    assert vcb["sector"] == "Ngân hàng"
    assert {"target_bear", "target_bull"} <= vcb.keys() and vcb["target_bear"] is None
    # Matrix and confidence popover fields exist even before an analysis.
    assert {"total_score", "confidence_reason"} <= vcb.keys() and vcb["total_score"] is None
    assert d["announced"] == "2026-07-15"


def test_read_endpoints_allow_short_edge_cache():
    from fastapi.testclient import TestClient

    from stock_platform.api.main import app

    client = TestClient(app)
    response = client.get("/api/v1/universes")
    assert response.status_code == 200
    assert "s-maxage=300" in response.headers["cache-control"]
    # Configuration and status routes never get the shared cache policy.
    status = client.get("/api/v1/integrations/ssi/status")
    assert "s-maxage" not in status.headers.get("cache-control", "")
    assert "s-maxage" not in client.get("/health").headers.get("cache-control", "")
