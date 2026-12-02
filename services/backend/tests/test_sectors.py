from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from stock_platform.modules import sectors
from stock_platform.persistence.database import Base
from stock_platform.persistence.models import (
    Annual,
    DailyPrice,
    Dataset,
    MarketSnapshot,
    Symbol,
)


def build(db):
    db.add(Dataset(id="d", active=True, created_at="t", manifest={}))
    firms = {  # ticker: (sector, cap, profit 2024, profit 2025, return 1m)
        "AAA": ("Ngân hàng", 400.0, 30.0, 40.0, 10.0),
        "BBB": ("Ngân hàng", 200.0, 10.0, 20.0, -5.0),
        "CCC": ("Ngân hàng", 100.0, 5.0, 10.0, 0.0),
        "DDD": ("Ngân hàng", 100.0, 0.0, 0.0, 20.0),  # income statement missing
        "XYZ": ("Công nghiệp", 300.0, 10.0, 15.0, 2.0),
    }
    rows = []
    for t, (sector, cap, p24, p25, r1m) in firms.items():
        db.add(Symbol(dataset_id="d", ticker=t, name=t, exchange="HOSE", sector=sector,
                      industry=sector, icb4=sector, website=""))
        for year, profit in ((2024, p24), (2025, p25)):
            db.add(Annual(dataset_id="d", ticker=t, year=year,
                          values={"is_loi_nhuan_sau_thue": profit, "bs_von_chu_so_huu": 100.0},
                          ratios={"roe": profit / 100, "roa": profit / 1000}))
        rows.append({"ticker": t, "market_cap": cap, "as_of": "2026-12-01",
                     "returns": {"1d": 0.0, "1m": r1m, "3m": None}})
    db.add(MarketSnapshot(key="heatmap", fetched_at="f1", payload={
        "dataset_id": "d", "as_of": "2026-12-01", "rows": rows, "errors": [], "total": 5}))
    dates = [f"2026-11-{d:02d}" for d in range(1, 26)]
    for i, d in enumerate(dates):
        db.add(DailyPrice(ticker="VNINDEX", time=d, open=1, high=1, low=1, close=1000 + i,
                          volume=1, source="t", fetched_at="t"))
        for t, base in (("AAA", 10.0), ("BBB", 20.0)):
            db.add(DailyPrice(ticker=t, time=d, open=1, high=1, low=1, close=base * (1 + i / 100),
                              volume=1, source="t", fetched_at="t"))
    db.commit()


def test_sector_overview_and_detail():
    sectors._cache.clear()
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        build(db)
        ds = db.get(Dataset, "d")
        o = sectors.overview(db, ds)
        d = sectors.detail(db, ds, "ngan-hang")
        missing = sectors.detail(db, ds, "khong-co")
    assert sectors.slugify("Công nghệ Thông tin") == "cong-nghe-thong-tin"
    bank = next(s for s in o["sectors"] if s["slug"] == "ngan-hang")
    assert o["sectors"][0]["name"] == "Ngân hàng"  # largest by market cap first
    assert bank["count"] == 4 and bank["reported"] == 3
    # P/E 10, 10, 10 (DDD has no profit); ROE ignores DDD's stored zero.
    assert bank["medians"]["pe"] == 10
    assert bank["medians"]["roe"] == 0.2
    assert "history" not in bank and "companies" not in o
    perf = bank["performance"]["1m"]
    assert perf["median"] == 5.0 and perf["comparable"] == 4
    assert round(bank["cap_share"], 3) == round(800 / 1100, 3)
    # Same-sample profit: DDD has no profit in any year, so it is left out.
    hist = d["sector"]["history"]
    assert [h["profit"] for h in hist] == [45.0, 70.0] and hist[0]["profit_sample"] == 3
    assert [m["ticker"] for m in d["members"]][:2] == ["AAA", "BBB"]
    pts = d["index"]["points"]
    assert pts[0]["sector"] == 100 and round(pts[-1]["sector"], 6) == 124.0
    assert d["index"]["members"] == ["AAA", "BBB"]
    assert round(d["index"]["cap_share"], 3) == 0.75
    assert missing is None
