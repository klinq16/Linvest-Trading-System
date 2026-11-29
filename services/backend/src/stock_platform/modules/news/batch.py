"""Bounded batch collection and a process-wide database/local lock."""

import json
from contextlib import contextmanager
from datetime import UTC, datetime

from sqlalchemy import select, text, update
from stock_platform.core.settings import PROJECT_ROOT, settings
from stock_platform.modules.financials.service import company_type
from stock_platform.persistence.database import Session, make_engine
from stock_platform.persistence.models import Dataset, NewsSyncRun, Symbol

from .common import VN
from .ingest import sync_news


@contextmanager
def collection_lock():
    engine = make_engine(
        settings.direct_database_url.get_secret_value()
        or settings.database_url.get_secret_value()
    )
    if engine.dialect.name == "postgresql":
        try:
            with engine.connect() as conn:
                if not conn.scalar(text("SELECT pg_try_advisory_lock(704031)")):
                    raise RuntimeError("News collection already running")
                try:
                    yield
                finally:
                    conn.execute(text("SELECT pg_advisory_unlock(704031)"))
        finally:
            engine.dispose()
    else:
        engine.dispose()
        path = PROJECT_ROOT / "data" / "news.lock"
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a+b") as handle:
            handle.write(b"0")
            handle.flush()
            handle.seek(0)
            import os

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


def run_batch(ticker=None, all_banks=False, days=30, dry_run=False):
    with Session() as db:
        dataset = db.scalar(select(Dataset).where(Dataset.active.is_(True)))
        if not dataset:
            raise ValueError("No active dataset")
        symbols = list(
            db.scalars(
                select(Symbol)
                .where(Symbol.dataset_id == dataset.id)
                .order_by(Symbol.ticker)
            )
        )
        tickers = (
            [s.ticker for s in symbols if company_type(s) == "bank"]
            if all_banks
            else [ticker.upper()]
        )
        if not tickers or any(t not in {s.ticker for s in symbols} for t in tickers):
            raise ValueError("No supported tickers selected")

    def collect_all():
        ok = True
        for target in tickers:
            try:
                result = sync_news(target, days, dry_run)
                print(json.dumps(result, ensure_ascii=True), flush=True)
                ok = ok and result["coverage"] != "failed"
            except Exception as exc:  # noqa: BLE001 -- isolate each ticker; log only class
                # Only the exception class is safe for logs.
                print(
                    f"{datetime.now(VN):%H:%M:%S} {target}: error={type(exc).__name__}",
                    flush=True,
                )
                if not dry_run:
                    with Session.begin() as db:
                        db.execute(
                            update(NewsSyncRun)
                            .where(
                                NewsSyncRun.ticker == target,
                                NewsSyncRun.status == "running",
                            )
                            .values(
                                status="error",
                                finished_at=datetime.now(UTC).isoformat(),
                                error_type=type(exc).__name__,
                            )
                        )
                ok = False
        return ok

    if dry_run:
        return collect_all()
    with collection_lock():
        with Session.begin() as db:
            db.execute(
                update(NewsSyncRun)
                .where(NewsSyncRun.status == "running")
                .values(
                    status="error",
                    finished_at=datetime.now(UTC).isoformat(),
                    error_type="Interrupted",
                )
            )
        return collect_all()
