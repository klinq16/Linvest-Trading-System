"""Read immutable, published backtests without invoking any batch computation."""

import re

from sqlalchemy import select

from stock_platform.modules.financials.service import active_dataset
from stock_platform.persistence.models import MarketSnapshot


def published_report(db, run_id=None):
    dataset = active_dataset(db)
    if dataset is None:
        return None
    if run_id is not None and not re.fullmatch(r"[a-f0-9]{16}", run_id):
        return None
    key = f"bt-run:{run_id}" if run_id else "rules:market"
    payload = db.scalar(select(MarketSnapshot.payload).where(MarketSnapshot.key == key))
    if not payload or payload.get("dataset_id") != dataset.id:
        return None
    return payload


def published_stock(db, ticker, run_id=None):
    report = published_report(db, run_id)
    if report is None:
        return None
    key = f"bt:{report['run_id']}:{ticker.upper()}"
    payload = db.scalar(select(MarketSnapshot.payload).where(MarketSnapshot.key == key))
    if not payload or payload.get("dataset_id") != report["dataset_id"]:
        return None
    return payload
