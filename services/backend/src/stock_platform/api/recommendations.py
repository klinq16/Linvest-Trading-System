"""Read-only rule/model results; no fitting, artifact loading or SSI requests."""

from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from stock_platform.modules.financials.service import (
    active_dataset,
    annuals,
    company_type,
    financial_summary,
    get_symbol,
    peer_stats,
)
from stock_platform.modules.ml.store import (
    DISCLAIMER,
    VN,
    activation_issues,
    active_model,
)
from stock_platform.persistence.database import get_session
from stock_platform.persistence.models import (
    DailyPrice,
    MarketSnapshot,
    MLModel,
    MLPrediction,
    MLRun,
)

router = APIRouter(prefix="/api/v1")


@router.get("/stocks/{ticker}/rules")
def rule_recommendation(
    ticker: str,
    db: Annotated[Session, Depends(get_session)],
    entry_date: date | None = None,
    entry_price: Annotated[float | None, Query(gt=0, le=100000000)] = None,
):
    from stock_platform.modules.recommendations.logic import VERSION
    from stock_platform.modules.recommendations.market_data import DISCLAIMER as RULE_DISCLAIMER
    from stock_platform.modules.recommendations.reads import published_stock
    from stock_platform.modules.recommendations.service import (
        holding_analysis,
        is_stale,
    )

    ds = active_dataset(db)
    if ds is None:
        raise HTTPException(503, "Chưa nhập dataset.")
    symbol = get_symbol(db, ticker.upper(), ds)
    if symbol is None:
        raise HTTPException(404, "Không tìm thấy mã cổ phiếu.")
    base = {
        "ticker": symbol.ticker,
        "version": VERSION,
        "status": "insufficient_data",
        "signal": "wait",
        "checks": [],
        "disclaimer": RULE_DISCLAIMER,
        "session": None,
    }
    if (entry_date is None) != (entry_price is None):
        raise HTTPException(400, "Nhập đủ ngày mua và giá mua để đánh giá vị thế.")
    snapshot = db.get(MarketSnapshot, "rules:" + symbol.ticker)
    published = published_stock(db,symbol.ticker)
    if published is None and snapshot is None:
        return {
            **base,
            "message": "Chưa có dữ liệu quy tắc. Chạy tác vụ cập nhật sau phiên.",
        }
    payload = published if published is not None else snapshot.payload
    result = {k: v for k, v in payload.items() if k != "position_inputs"}
    latest = db.scalar(
        select(func.max(DailyPrice.time)).where(DailyPrice.ticker == "VNINDEX")
    )
    stale = bool(payload.get("session") and is_stale(payload["session"], latest))
    sync = db.scalar(
        select(MLRun)
        .where(MLRun.command.in_(["sync", "daily"]))
        .order_by(MLRun.started_at.desc())
    )
    if not payload.get('run_id') and sync and (
        sync.status == "failed"
        or sync.payload.get("failed")
        or sync.payload.get("status") == "partial_sync"
    ):
        stale = True
    if stale:
        result.update(
            status="stale",
            signal="wait",
            message="Dữ liệu cũ hoặc đồng bộ chưa hoàn tất; tạm dừng tín hiệu.",
        )
    result["stale"] = stale
    if entry_date is not None and payload.get("status") == "ready":
        if str(entry_date) > payload["session"]:
            raise HTTPException(400, "Ngày mua không được sau phiên dữ liệu gần nhất.")
        try:
            result["holding"] = holding_analysis(
                db, symbol.ticker, payload, entry_date, entry_price
            )
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from None
        if stale:
            result["holding"]["signal"] = "insufficient_data"
    reports = financial_summary(annuals(db, symbol.ticker, ds))
    if reports:
        last = reports[-1]
        result["financials"] = {
            "latest": last,
            "peers": peer_stats(db, symbol, ds, last["year"]),
            "note": "BCTC năm dùng làm bối cảnh, không tham gia tín hiệu/backtest kỹ thuật vì chưa có lịch sử ngày công bố và đính chính đủ chuẩn.",
        }
    return result


@router.get("/stocks/{ticker}/recommendation")
def recommendation(ticker: str, db: Annotated[Session, Depends(get_session)]):
    ds = active_dataset(db)
    if ds is None:
        raise HTTPException(503, "Chưa nhập dataset.")
    symbol = get_symbol(db, ticker.upper(), ds)
    if symbol is None:
        raise HTTPException(404, "Không tìm thấy mã cổ phiếu.")
    base = {
        "ticker": symbol.ticker,
        "research_only": True,
        "disclaimer": DISCLAIMER,
        "horizon": 20,
        "status": "insufficient_data",
        "signal": "wait",
        "probability": None,
        "score": None,
        "version": None,
        "session": None,
        "stale": False,
        "factors": [],
    }
    if company_type(symbol) != "bank":
        return {
            **base,
            "status": "unsupported",
            "message": "Bản thử nghiệm hiện chỉ áp dụng cho ngân hàng.",
        }
    latest_candidate = db.scalar(select(MLModel).order_by(MLModel.created_at.desc()))
    model = active_model(db)
    if model is None:
        return {
            **base,
            "status": "no_active_model",
            "message": "Chưa có model đủ điều kiện được kích hoạt.",
            "candidate": {
                "version": latest_candidate.version,
                "status": latest_candidate.payload.get("status"),
                "coverage": latest_candidate.payload.get("coverage"),
                "blocking_reasons": activation_issues(latest_candidate.payload),
                "evaluation_available": bool(
                    latest_candidate.payload.get("evaluation")
                ),
            }
            if latest_candidate
            else None,
        }
    prediction = db.scalar(
        select(MLPrediction)
        .where(
            MLPrediction.ticker == symbol.ticker, MLPrediction.version == model.version
        )
        .order_by(MLPrediction.session.desc())
    )
    base["version"] = model.version
    if prediction is None:
        return {**base, "message": "Mã chưa có dự đoán cho phiên bản model này."}
    benchmark = db.scalar(
        select(func.max(DailyPrice.time)).where(DailyPrice.ticker == "VNINDEX")
    )
    sync = db.scalar(
        select(MLRun)
        .where(MLRun.command.in_(["sync", "daily"]))
        .order_by(MLRun.started_at.desc())
    )
    age = (
        datetime.now(VN).date() - datetime.fromisoformat(prediction.session).date()
    ).days
    stale = (
        prediction.session != benchmark
        or age > 4
        or bool(
            sync
            and (
                sync.status == "failed"
                or sync.payload.get("failed")
                or sync.payload.get("status") == "partial_sync"
            )
        )
    )
    return {
        **base,
        **prediction.payload,
        "version": model.version,
        "session": prediction.session,
        "created_at": prediction.created_at,
        "status": "stale" if stale else "ready",
        "stale": stale,
        "signal": "wait" if stale else prediction.payload["signal"],
        "evaluation_available": True,
        "message": "Dữ liệu cũ hoặc lượt đồng bộ chưa hoàn tất; tạm dừng tín hiệu mới."
        if stale
        else "",
    }


@router.get("/models/{version}/evaluation")
def evaluation(version: str, db: Annotated[Session, Depends(get_session)]):
    model = db.get(MLModel, version)
    if model is None:
        raise HTTPException(404, "Không tìm thấy phiên bản model.")
    # Whitelist public metadata. Never expose local paths or load pickle from requests.
    keys = (
        "status",
        "family",
        "coverage",
        "threshold",
        "horizon",
        "costs",
        "serving_ready",
        "probability_visible",
        "evaluation",
        "validation",
        "folds",
        "threshold_trials",
        "backtests",
        "test_start",
        "test_end",
        "disclaimer",
        "seed",
        "versions",
        "snapshot_hash",
    )
    payload = {k: model.payload[k] for k in keys if k in model.payload}
    if "backtests" in payload:
        payload["backtests"] = {
            name: {
                k: v
                for k, v in result.items()
                if k not in ("trade_log", "orders", "positions")
            }
            for name, result in payload["backtests"].items()
        }
    return {
        "version": version,
        "active": model.active,
        "blocking_reasons": activation_issues(model.payload),
        "created_at": model.created_at,
        **payload,
    }
