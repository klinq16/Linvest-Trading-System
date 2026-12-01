import math

from sqlalchemy import select
from sqlalchemy.orm import Session

from stock_platform.persistence.models import Annual, Dataset, Symbol


def active_dataset(db: Session) -> Dataset | None:
    return db.scalar(select(Dataset).where(Dataset.active.is_(True)))


def get_symbol(db: Session, ticker: str, dataset: Dataset) -> Symbol | None:
    return db.scalar(
        select(Symbol).where(
            Symbol.dataset_id == dataset.id, Symbol.ticker == ticker.upper()
        )
    )


def annuals(db: Session, ticker: str, dataset: Dataset) -> list[Annual]:
    return list(
        db.scalars(
            select(Annual)
            .where(Annual.dataset_id == dataset.id, Annual.ticker == ticker.upper())
            .order_by(Annual.year)
        )
    )


def first(values: dict, candidates: list[str]) -> float | None:
    for key in candidates:
        v = values.get(key)
        if isinstance(v, (float, int)) and math.isfinite(v):
            return float(v)
    return None


REVENUE = ["is_doanh_so_thuan", "is_tong_thu_nhap_hoat_dong", "is_doanh_thu_hoat_dong"]
PROFIT = [
    "is_loi_nhuan_cua_co_dong_cua_cong_ty_me",
    "is_co_dong_cua_cong_ty_me",
    "is_lai_lo_thuan_sau_thue",
    "is_loi_nhuan_sau_thue",
]
ASSETS = ["bs_tong_tai_san", "bs_tong_cong_tai_san"]


def company_type(symbol: Symbol) -> str:
    """Single classifier shared by ratios, peers and valuation.

    Order: curated ticker lists, then ICB keywords from sector_map.json, so the
    financial-statement layer and the fundamental layer never disagree.
    """
    import unicodedata

    from stock_platform.modules.fundamental.data.company import sector_config

    config = sector_config()
    kinds = {
        "BANK": "bank",
        "SECURITIES": "securities",
        "INSURANCE": "insurance",
        "REAL_ESTATE": "real_estate",
    }
    ticker = (symbol.ticker or "").upper()
    for key, kind in kinds.items():
        if ticker in config.get("static_types", {}).get(key, []):
            return kind

    def fold(value: str) -> str:
        value = (value or "").lower().replace("đ", "d")
        return "".join(
            c for c in unicodedata.normalize("NFD", value) if unicodedata.category(c) != "Mn"
        )

    text = fold(" ".join([symbol.sector, symbol.industry, symbol.icb4]))
    for key, kind in kinds.items():
        words = config["company_types"].get(key, {}).get("icb_keywords", [])
        if any(fold(word) in text for word in words):
            return kind
    return "non_financial"


def applicable_ratio(info: dict, symbol: Symbol) -> bool:
    group = info.get("group", "")
    target = {"6.": "bank", "7.": "securities", "8.": "real_estate"}
    for prefix, kind in target.items():
        if group.startswith(prefix):
            return company_type(symbol) == kind
    return True


def financial_summary(rows: list[Annual]) -> list[dict]:
    return [
        {
            "year": r.year,
            "revenue": first(r.values, REVENUE),
            "profit": first(r.values, PROFIT),
            "assets": first(r.values, ASSETS),
            "roe": r.ratios.get("roe"),
            "roa": r.ratios.get("roa"),
        }
        for r in rows
    ]


def peer_stats(db: Session, symbol: Symbol, dataset: Dataset, year: int) -> dict:
    import numpy as np

    level, peers = "icb4", []
    for attr in ("icb4", "industry", "sector"):
        value = getattr(symbol, attr)
        if not value or value == "Chưa phân loại":
            continue
        peers = list(
            db.execute(
                select(Annual, Symbol)
                .join(
                    Symbol,
                    (Annual.ticker == Symbol.ticker)
                    & (Annual.dataset_id == Symbol.dataset_id),
                )
                .where(
                    Annual.dataset_id == dataset.id,
                    Annual.year == year,
                    Symbol.ticker != symbol.ticker,
                    getattr(Symbol, attr) == value,
                )
            )
        )
        peers = [(a, p) for a, p in peers if company_type(p) == company_type(symbol)]
        level = attr
        if len(peers) >= 5:
            break
    own = db.scalar(
        select(Annual).where(
            Annual.dataset_id == dataset.id,
            Annual.ticker == symbol.ticker,
            Annual.year == year,
        )
    )
    metrics = []
    keys = (
        ["roa", "roe"]
        if company_type(symbol) in ("bank", "securities", "insurance")
        else ["roa", "roe", "net_margin", "debt_to_assets", "current_ratio"]
    )
    for key in keys:
        # Sector-specific banking/securities metrics aren't compared with non-financial ratios.
        vals = [
            a.ratios[key]
            for a, _ in peers
            if isinstance(a.ratios.get(key), (float, int))
            and math.isfinite(a.ratios[key])
        ]
        own_value = own.ratios.get(key) if own else None
        metrics.append(
            {
                "key": key,
                "own": own_value,
                "count": len(vals),
                "mean": float(np.mean(vals)) if len(vals) >= 5 else None,
                "median": float(np.median(vals)) if len(vals) >= 5 else None,
            }
        )
    return {
        "year": year,
        "level": level,
        "name": getattr(symbol, level),
        "count": len(peers),
        "metrics": metrics,
        "note": "Loại mã đang xem; thống kê chỉ hiện khi có ít nhất 5 giá trị cùng kỳ. Công thức theo arminer.",
    }


EQUITY = [
    "bs_von_chu_so_huu_6cda78ae",
    "bs_von_chu_so_huu_4d280b22",
    "bs_von_chu_so_huu",
]


def peer_table(db: Session, symbol: Symbol, dataset: Dataset, market_rows, limit=12) -> dict:
    """Same-type, same-ICB peers with valuation multiples, largest first.

    Market cap comes from the market snapshot (SSI close × current listed
    shares); profit and equity from each company's FY ``year`` statements, so
    P/E and P/B mix a recent price with annual figures, as stated in ``note``.
    """
    own_rows = annuals(db, symbol.ticker, dataset)
    if not own_rows:
        return {"year": None, "rows": [], "note": "Mã này chưa có BCTC."}
    year = own_rows[-1].year
    caps = {r["ticker"]: r for r in market_rows if r.get("market_cap")}
    kind = company_type(symbol)
    level, members = "icb4", []
    for attr in ("icb4", "industry", "sector"):
        value = getattr(symbol, attr)
        if not value or value == "Chưa phân loại":
            continue
        members = [
            s
            for s in db.scalars(
                select(Symbol).where(
                    Symbol.dataset_id == dataset.id, getattr(Symbol, attr) == value
                )
            )
            if company_type(s) == kind
        ]
        level = attr
        if sum(1 for s in members if s.ticker in caps) >= 6:
            break
    members.sort(key=lambda s: (s.ticker != symbol.ticker, -(caps.get(s.ticker, {}).get("market_cap") or 0)))
    chosen = [s for s in members if s.ticker == symbol.ticker or s.ticker in caps][: limit + 1]
    statements = {
        a.ticker: a
        for a in db.scalars(
            select(Annual).where(
                Annual.dataset_id == dataset.id,
                Annual.year == year,
                Annual.ticker.in_([s.ticker for s in chosen]),
            )
        )
    }
    rows = []
    for s in chosen:
        a = statements.get(s.ticker)
        snap = caps.get(s.ticker, {})
        cap = snap.get("market_cap")
        profit = first(a.values, PROFIT) if a else None
        equity = first(a.values, EQUITY) if a else None
        rows.append(
            {
                "ticker": s.ticker,
                "name": s.name,
                "own": s.ticker == symbol.ticker,
                "market_cap": cap,
                "price_as_of": snap.get("as_of"),
                "pe": cap / profit if cap and profit and profit > 0 else None,
                "pb": cap / equity if cap and equity and equity > 0 else None,
                "roe": a.ratios.get("roe") if a else None,
                "roa": a.ratios.get("roa") if a else None,
            }
        )

    def median(key):
        values = sorted(r[key] for r in rows if not r["own"] and isinstance(r[key], (int, float)))
        if len(values) < 3:
            return None
        mid = len(values) // 2
        return values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2

    return {
        "year": year,
        "level": level,
        "name": getattr(symbol, level),
        "rows": rows,
        "medians": {k: median(k) for k in ("pe", "pb", "roe", "roa")},
        "note": (
            f"Nhóm cùng loại doanh nghiệp theo {level.upper()}, xếp theo vốn hóa. "
            f"P/E, P/B = vốn hóa (giá SSI × số CP niêm yết hiện tại) / LNST, vốn chủ sở hữu FY{year}; "
            "giá và BCTC khác thời điểm. Trung vị cần ít nhất 3 doanh nghiệp, không gồm mã đang xem."
        ),
    }
