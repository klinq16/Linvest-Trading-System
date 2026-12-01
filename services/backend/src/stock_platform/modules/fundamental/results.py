"""Read an existing analysis consistently for web pages and report snapshots."""

from copy import deepcopy
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import defer

from stock_platform.modules.ml.store import VN
from stock_platform.persistence.models import (
    DailyPrice,
    MarketSnapshot,
    ResearchAnalysis,
)


def latest_statement(dataset_id, ticker):
    return (
        select(ResearchAnalysis)
        .options(defer(ResearchAnalysis.inputs))
        .where(
            ResearchAnalysis.dataset_id == dataset_id,
            ResearchAnalysis.ticker == ticker.upper(),
        )
        .order_by(ResearchAnalysis.created_at.desc(), ResearchAnalysis.id.desc())
        .limit(1)
    )


def present_analysis(db, row, ticker):
    if row is None:
        return {
            "ticker": ticker.upper(),
            "status": "pending",
            "rating": "THEO DÕI",
            "message": "Chưa có bản phân tích cơ bản. Chờ tác vụ cập nhật hoàn tất.",
        }
    result = deepcopy(
        {
            **row.payload,
            "id": row.id,
            "created_at": row.created_at,
            "version": row.version,
            "narrative": row.narrative,
        }
    )
    session = result.get("session")
    last = db.scalar(
        select(DailyPrice.time)
        .where(DailyPrice.ticker == "VNINDEX")
        .order_by(DailyPrice.time.desc())
        .limit(1)
    )
    stale = (
        not session
        or session != last
        or (datetime.now(VN).date() - datetime.fromisoformat(session).date()).days > 4
    )
    for key in (ticker.upper(), "VNINDEX"):
        state = db.get(MarketSnapshot, "research-sync:" + key)
        stale |= bool(state and state.payload.get("status") == "failed")
    if stale:
        result["status"] = "stale"
        result["message"] = (
            "Kết quả tại phiên đã ghi; dữ liệu cũ hoặc đồng bộ giá chưa thành công. Không phải khuyến nghị mới."
        )
    return result


def latest_analysis(db, dataset_id, ticker):
    return present_analysis(db, db.scalar(latest_statement(dataset_id, ticker)), ticker)
