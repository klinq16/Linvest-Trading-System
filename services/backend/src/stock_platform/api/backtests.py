"""Read-only market/sector backtests; no collectors, simulator or model calls."""

import hashlib
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from stock_platform.modules.recommendations.market_data import DISCLAIMER
from stock_platform.modules.recommendations.reads import (
    published_report,
    published_stock,
)
from stock_platform.persistence.database import get_session
from stock_platform.persistence.models import MarketSnapshot, Symbol

router = APIRouter(prefix="/api/v1/backtests/rules", tags=["Rule backtests"])
Db = Annotated[Session, Depends(get_session)]
Run = Annotated[str | None, Query(pattern=r"^[a-f0-9]{16}$")]


def required_report(db, run_id=None):
    report = published_report(db, run_id)
    if report is None:
        raise HTTPException(
            404, "Chưa có lượt backtest được công bố cho bộ dữ liệu này."
        )
    return report


@router.get("")
def overview(db: Db, run_id: Run = None):
    report = published_report(db, run_id)
    return report or {
        "status": "pending",
        "message": "Chưa có backtest toàn ngành đã hoàn tất. Chờ tác vụ tính toán và công bố kết quả.",
        "sectors": [],
        "requested": 0,
        "eligible": 0,
        "excluded": 0,
        "disclaimer": DISCLAIMER,
    }


@router.get("/sector")
def sector(
    db: Db,
    name: Annotated[str, Query(min_length=1, max_length=200)],
    run_id: Run = None,
):
    report = required_report(db, run_id)
    digest = hashlib.sha256(name.encode()).hexdigest()[:8]
    key = f"bt-sec:{report['run_id']}:{digest}"
    payload = db.scalar(select(MarketSnapshot.payload).where(MarketSnapshot.key == key))
    if (
        not payload
        or payload.get("dataset_id") != report["dataset_id"]
        or payload.get("sector") != name
    ):
        raise HTTPException(404, "Không có ngành này trong lượt backtest.")
    return {k: v for k, v in payload.items() if k != "stocks"}


@router.get("/stocks")
def stocks(
    db: Db,
    run_id: Run = None,
    sector: Annotated[str | None, Query(max_length=200)] = None,
    q: Annotated[str, Query(max_length=20)] = "",
    scope: Literal["all", "eligible", "excluded"] = "all",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    report = required_report(db, run_id)
    summary = MarketSnapshot.payload["summary"]
    statement = (
        select(summary.label("summary"))
        .select_from(Symbol)
        .join(
            MarketSnapshot,
            MarketSnapshot.key == f"bt:{report['run_id']}:" + Symbol.ticker,
        )
        .where(Symbol.dataset_id == report["dataset_id"])
    )
    if sector:
        statement = statement.where(summary["sector"].as_string() == sector)
    if q:
        statement = statement.where(Symbol.ticker.contains(q.upper(), autoescape=True))
    if scope != "all":
        statement = statement.where(
            summary["eligible"].as_boolean() == (scope == "eligible")
        )
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    items = list(
        db.scalars(statement.order_by(Symbol.ticker).offset(offset).limit(limit))
    )
    return {
        "run_id": report["run_id"],
        "items": items,
        "total": total,
        "offset": offset,
        "limit": limit,
        "has_more": offset + len(items) < total,
    }


@router.get("/stocks/{ticker}")
def stock(ticker: str, db: Db, run_id: Run = None):
    required_report(db, run_id)
    payload = published_stock(db, ticker, run_id)
    if payload is None:
        raise HTTPException(404, "Không có mã này trong lượt backtest.")
    return {k: v for k, v in payload.items() if k != "position_inputs"}
