"""One row per basket member from stored results only (no SSI calls, no recompute)."""

from sqlalchemy import select

from stock_platform.core.universe import universe
from stock_platform.modules.financials.service import active_dataset
from stock_platform.modules.fundamental.results import latest_statement, present_analysis
from stock_platform.modules.technicals.risk import risk_metrics, stored_bars
from stock_platform.persistence.models import Symbol


def universe_summary(db, name: str) -> dict:
    meta = universe(name)
    dataset = active_dataset(db)
    if dataset is None:
        raise ValueError("No active dataset")
    symbols = {
        s.ticker: s
        for s in db.scalars(
            select(Symbol).where(
                Symbol.dataset_id == dataset.id, Symbol.ticker.in_(meta["tickers"])
            )
        )
    }
    benchmark = stored_bars(db, "VNINDEX") or []
    rows = []
    for ticker in meta["tickers"]:
        symbol = symbols.get(ticker)
        analysis = present_analysis(
            db, db.scalar(latest_statement(dataset.id, ticker)), ticker
        )
        valuation = analysis.get("valuation") or {}
        bars = stored_bars(db, ticker)
        risk = risk_metrics(bars, benchmark) if bars else {"state": "missing"}
        one = (risk.get("windows") or {}).get("1y", {})
        month = (risk.get("returns") or {}).get("1T", {})
        rows.append(
            {
                "ticker": ticker,
                "name": symbol.name if symbol else ticker,
                # Level-2 industry: the level-1 group files real estate under
                # "Tài chính", which confuses readers (Vinhomes is not a bank).
                "sector": (symbol.industry or symbol.sector) if symbol else None,
                "status": analysis.get("status"),
                "rating": analysis.get("rating"),
                "price": analysis.get("price"),
                "session": analysis.get("session"),
                "target_base": (valuation.get("target") or {}).get("base"),
                "target_bear": (valuation.get("target") or {}).get("bear"),
                "target_bull": (valuation.get("target") or {}).get("bull"),
                "upside": valuation.get("upside"),
                "confidence": valuation.get("confidence"),
                "confidence_reason": valuation.get("confidence_reason"),
                "total_score": analysis.get("total_score"),
                "volatility": one.get("volatility"),
                "max_drawdown": (one.get("max_drawdown") or {}).get("value"),
                "return_1m": month.get("stock"),
                "benchmark_1m": month.get("benchmark"),
                "liquidity": (risk.get("liquidity") or {}).get("value"),
                "prices_as_of": risk.get("as_of"),
            }
        )
    return {
        "key": name.upper(),
        "review": meta["review"],
        "effective_from": meta["effective_from"],
        "announced": meta.get("announced"),
        "verified": meta["verified"],
        "source": meta["source"],
        "rows": rows,
        "analysed": sum(r["status"] in ("ready", "stale") for r in rows),
        "note": (
            "Đọc kết quả đánh giá và giá đã lưu, không tính lại khi mở trang. "
            "Rủi ro tính trên 250 phiên gần nhất; hiệu suất 1 tháng = 21 phiên."
        ),
    }
