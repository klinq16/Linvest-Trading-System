from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from stock_platform.modules.financials.service import peer_table
from stock_platform.persistence.database import Base
from stock_platform.persistence.models import Annual, Dataset, Symbol


def test_peer_table_multiples_medians_and_ordering():
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(Dataset(id="d", active=True, created_at="t", manifest={}))
        banks = {"VCB": 400, "AAA": 300, "BBB": 200, "CCC": 100}
        for t in [*banks, "XYZ"]:
            db.add(Symbol(dataset_id="d", ticker=t, name=t, exchange="HOSE",
                          sector="Tài chính" if t != "XYZ" else "Công nghiệp",
                          industry="Ngân hàng" if t != "XYZ" else "Xây dựng",
                          icb4="Ngân hàng" if t != "XYZ" else "Xây dựng", website=""))
            db.add(Annual(dataset_id="d", ticker=t, year=2025,
                          values={"is_loi_nhuan_sau_thue": 20.0, "bs_von_chu_so_huu": 100.0},
                          ratios={"roe": 0.2, "roa": 0.02}))
        db.commit()
        caps = [{"ticker": t, "market_cap": v, "as_of": "2026-12-01"} for t, v in banks.items()]
        caps.append({"ticker": "XYZ", "market_cap": 9999, "as_of": "2026-12-01"})
        own = db.query(Symbol).filter_by(ticker="VCB").one()
        d = peer_table(db, own, db.get(Dataset, "d"), caps)
    assert [r["ticker"] for r in d["rows"]] == ["VCB", "AAA", "BBB", "CCC"]  # own first, other type excluded
    assert d["rows"][0]["pe"] == 20 and d["rows"][0]["pb"] == 4
    assert d["medians"]["pe"] == 10  # AAA 15, BBB 10, CCC 5; own excluded
