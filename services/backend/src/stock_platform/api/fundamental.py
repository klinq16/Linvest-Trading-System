"""Read-only persisted research: never calls providers, collectors or scoring."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session, defer

from stock_platform.modules.financials.service import active_dataset, get_symbol
from stock_platform.modules.fundamental.results import (
    latest_statement,
    present_analysis,
)
from stock_platform.persistence.database import get_session
from stock_platform.persistence.models import (
    ResearchAnalysis,
)

router = APIRouter(prefix="/api/v1/stocks/{ticker}/fundamental-recommendation")
Db = Annotated[Session, Depends(get_session)]


def research_read(db, statement):
    """Report an unapplied schema as service setup, not a network/CORS failure."""
    try:
        return db.execute(statement)
    except (OperationalError, ProgrammingError) as exc:
        missing_table = (
            getattr(exc.orig, "sqlstate", None) == "42P01"
            or str(exc.orig) == "no such table: research_analyses"
        )
        if not missing_table:
            raise
        db.rollback()
        raise HTTPException(
            503,
            "Kho khuyến nghị chưa được khởi tạo. Cần áp dụng migration database trước khi cập nhật khuyến nghị.",
        ) from None


def dataset(db, ticker):
    ds = active_dataset(db)
    if ds is None:
        raise HTTPException(503, "Chưa nhập dataset.")
    if get_symbol(db, ticker.upper(), ds) is None:
        raise HTTPException(404, "Không tìm thấy mã cổ phiếu.")
    return ds


def public(row):
    return {
        **row.payload,
        "id": row.id,
        "created_at": row.created_at,
        "version": row.version,
        "narrative": row.narrative,
    }


@router.get("")
def latest(ticker: str, db: Db):
    ds = dataset(db, ticker)
    row = (
        research_read(
            db,
            latest_statement(ds.id, ticker),
        )
        .scalars()
        .first()
    )
    return present_analysis(db, row, ticker)


@router.get("/history")
def history(
    ticker: str,
    db: Db,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    ds = dataset(db, ticker)
    rows = research_read(
        db,
        select(ResearchAnalysis)
        .options(defer(ResearchAnalysis.inputs), defer(ResearchAnalysis.narrative))
        .where(
            ResearchAnalysis.dataset_id == ds.id,
            ResearchAnalysis.ticker == ticker.upper(),
        )
        .order_by(ResearchAnalysis.created_at.desc(), ResearchAnalysis.id.desc())
        .offset(offset)
        .limit(limit + 1),
    ).scalars()
    records = list(rows)
    return {
        "items": [
            {
                "id": r.id,
                "created_at": r.created_at,
                "session": r.payload.get("session"),
                "rating": r.payload["rating"],
                "total_score": r.payload.get("total_score"),
                "target_price": r.payload["valuation"]["target"].get("base"),
                "price": r.payload.get("price"),
                "reason": r.payload["reason"],
                "version": r.version,
            }
            for r in records[:limit]
        ],
        "has_more": len(records) > limit,
        "offset": offset,
    }


@router.get("/history/{analysis_id}")
def historical(ticker: str, analysis_id: str, db: Db):
    ds = dataset(db, ticker)
    row = (
        research_read(
            db,
            select(ResearchAnalysis)
            .options(defer(ResearchAnalysis.inputs))
            .where(ResearchAnalysis.id == analysis_id),
        )
        .scalars()
        .first()
    )
    if row is None or row.dataset_id != ds.id or row.ticker != ticker.upper():
        raise HTTPException(404, "Không tìm thấy bản phân tích của mã này.")
    return public(row)
