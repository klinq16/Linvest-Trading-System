"""Persistence helpers shared with the API; no scikit-learn/CatBoost imports."""

import json
import os
from contextlib import contextmanager
from datetime import datetime
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import select, text
from stock_platform.core.settings import PROJECT_ROOT, settings
from stock_platform.modules.financials.service import active_dataset, company_type
from stock_platform.persistence.database import Session, make_engine
from stock_platform.persistence.models import DailyPrice, MLModel, MLRun, Symbol

ROOT = PROJECT_ROOT / "data" / "ml"
VN = ZoneInfo("Asia/Ho_Chi_Minh")
DISCLAIMER = "Kết quả thử nghiệm học thuật, không phải cam kết lợi nhuận. Cơ sở điều chỉnh cổ tức/chia tách SSI chưa xác minh; phạm vi chỉ gồm ngân hàng hiện có trong dataset, có thiên lệch sống sót."


def now():
    return datetime.now(VN).isoformat()


def bank_tickers(db):
    ds = active_dataset(db)
    if not ds:
        return []
    return sorted(
        s.ticker
        for s in db.scalars(select(Symbol).where(Symbol.dataset_id == ds.id))
        if company_type(s) == "bank"
    )


def active_model(db):
    return db.scalar(select(MLModel).where(MLModel.active.is_(True)))


def activation_issues(payload):
    if payload.get("status") != "evaluated":
        return ["Chưa đủ dữ liệu và cửa sổ kiểm định để đánh giá model."]
    issues = []
    metrics = payload.get("validation", {}).get(payload.get("family"), {})
    if payload.get("threshold") is None:
        issues.append("Chưa có ngưỡng đạt tối thiểu 30 lượt thoát trong kiểm định.")
    if metrics.get("brier", 1) >= metrics.get("baseline_brier", 0):
        issues.append("Brier kiểm định chưa tốt hơn mức đoán cơ sở.")
    if metrics.get("calibration_error", 1) > 0.10:
        issues.append("Sai lệch hiệu chỉnh xác suất còn lớn hơn 10 điểm phần trăm.")
    return issues


def load_prices(db):
    import pandas as pd

    names = bank_tickers(db) + ["VNINDEX"]
    rows = db.scalars(
        select(DailyPrice).where(DailyPrice.ticker.in_(names)).order_by(DailyPrice.time)
    )
    return pd.DataFrame(
        [
            {
                k: getattr(b, k)
                for k in (
                    "ticker",
                    "time",
                    "open",
                    "high",
                    "low",
                    "close",
                    "volume",
                    "basis",
                )
            }
            for b in rows
        ]
    )


def clean(value):
    """JSON-safe numpy scalars, NaN and timestamps; reject secret-bearing objects."""
    import math

    if isinstance(value, dict):
        return {str(k): clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if hasattr(value, "item"):
        return clean(value.item())
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def progress(event, **kwargs):
    print(
        json.dumps({"time": now(), "event": event, **clean(kwargs)}, ensure_ascii=True),
        flush=True,
    )


@contextmanager
def lock():
    # Local file lock for Windows scheduler; advisory lock for multiple collectors.
    ROOT.mkdir(parents=True, exist_ok=True)
    engine = make_engine(
        settings.direct_database_url.get_secret_value()
        or settings.database_url.get_secret_value()
    )
    try:
        if engine.dialect.name == "postgresql":
            with engine.connect().execution_options(
                isolation_level="AUTOCOMMIT"
            ) as conn:
                if not conn.scalar(text("SELECT pg_try_advisory_lock(704032)")):
                    raise RuntimeError("ml_job_already_running")
                try:
                    yield
                finally:
                    conn.execute(text("SELECT pg_advisory_unlock(704032)"))
        else:
            with (ROOT / "job.lock").open("a+b") as handle:
                handle.write(b"0")
                handle.flush()
                handle.seek(0)
                if os.name == "nt":
                    import msvcrt

                    msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl

                    fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                try:
                    yield
                finally:
                    handle.seek(0)
                    if os.name == "nt":
                        msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
                    else:
                        fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
    finally:
        engine.dispose()


@contextmanager
def recorded(command):
    started = now()
    run_id = uuid4().hex
    with Session() as db:
        db.add(
            MLRun(
                id=run_id,
                command=command,
                started_at=started,
                status="running",
                payload={},
            )
        )
        db.commit()
    payload = {}
    try:
        yield payload
    except Exception as exc:
        # Only exception class names. No credential-bearing exception messages.
        with Session() as db:
            run = db.get(MLRun, run_id)
            run.status, run.finished_at, run.payload = (
                "failed",
                now(),
                {"error_type": type(exc).__name__},
            )
            db.commit()
        raise
    else:
        with Session() as db:
            run = db.get(MLRun, run_id)
            run.status, run.finished_at, run.payload = "ok", now(), clean(payload)
            db.commit()
