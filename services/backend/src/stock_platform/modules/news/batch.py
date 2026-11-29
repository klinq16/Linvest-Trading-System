"""Bounded batch collection and a process-wide database/local lock."""

import json
from collections import defaultdict
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from random import Random
from statistics import median
from time import perf_counter

from sqlalchemy import select, text, update
from stock_platform.core.settings import PROJECT_ROOT, settings
from stock_platform.modules.financials.service import company_type
from stock_platform.persistence.database import Session, make_engine
from stock_platform.persistence.models import Dataset, NewsSyncRun, Symbol

from .ingest import fetch_rss, sync_news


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


def select_tickers(
    symbols, ticker=None, all_banks=False, all_stocks=False, limit=None, tickers=None
):
    if tickers is not None:
        selected = list(dict.fromkeys(t.strip().upper() for t in tickers if t.strip()))
        return selected[:limit] if limit else selected
    if all_stocks and limit:
        # Reproducible, sector-diverse sample rather than the first 100 alphabetical tickers.
        groups = defaultdict(list)
        for symbol in symbols:
            groups[symbol.sector or "Unclassified"].append(symbol.ticker)
        random = Random(20261129)
        for group in groups.values():
            random.shuffle(group)
        selected = []
        while groups and len(selected) < limit:
            for sector in sorted(groups):
                selected.append(groups[sector].pop())
                if not groups[sector]:
                    del groups[sector]
                if len(selected) == limit:
                    break
        return selected
    selected = (
        [s.ticker for s in symbols if not all_banks or company_type(s) == "bank"]
        if all_stocks or all_banks
        else [ticker.upper()]
    )
    return selected[:limit] if limit else selected


def run_batch(
    ticker=None,
    all_banks=False,
    days=30,
    dry_run=False,
    *,
    all_stocks=False,
    tickers=None,
    limit=None,
    workers=4,
    benchmark_file=None,
):
    started_at = datetime.now(UTC).isoformat()
    batch_started = perf_counter()
    if not 1 <= workers <= 8 or (limit is not None and limit < 1):
        raise ValueError("workers must be 1..8 and limit must be positive")
    with Session() as db:
        dataset = db.scalar(select(Dataset).where(Dataset.active.is_(True)))
        if not dataset:
            raise ValueError("No active dataset")
        dataset_id = dataset.id
        symbols = list(
            db.scalars(
                select(Symbol)
                .where(Symbol.dataset_id == dataset.id)
                .order_by(Symbol.ticker)
            )
        )
        tickers = select_tickers(symbols, ticker, all_banks, all_stocks, limit, tickers)
        if not tickers or any(t not in {s.ticker for s in symbols} for t in tickers):
            raise ValueError("No supported tickers selected")

    def collect_all():
        rss_started = perf_counter()
        rss = fetch_rss()
        rss_seconds = perf_counter() - rss_started
        print(
            json.dumps(
                {
                    "event": "batch_started",
                    "total": len(tickers),
                    "workers": workers,
                    "rss_seconds": round(rss_seconds, 3),
                }
            ),
            flush=True,
        )
        results = []

        def collect_one(target):
            started = perf_counter()
            try:
                result = sync_news(target, days, dry_run, rss_snapshot=rss)
            except Exception as exc:  # noqa: BLE001 -- keep ticker failures isolated
                result = {
                    "ticker": target,
                    "coverage": "failed",
                    "errors": [type(exc).__name__],
                    "matched": 0,
                    "added": 0,
                    "updated": 0,
                }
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
            return {**result, "elapsed_seconds": round(perf_counter() - started, 3)}

        with ThreadPoolExecutor(
            max_workers=workers, thread_name_prefix="news"
        ) as executor:
            pending = {executor.submit(collect_one, target) for target in tickers}
            while pending:
                done, pending = wait(pending, timeout=30, return_when=FIRST_COMPLETED)
                if not done:
                    print(
                        json.dumps(
                            {
                                "event": "progress",
                                "completed": len(results),
                                "total": len(tickers),
                                "elapsed_seconds": round(
                                    perf_counter() - batch_started, 3
                                ),
                            }
                        ),
                        flush=True,
                    )
                for future in done:
                    result = future.result()
                    results.append(result)
                    print(
                        json.dumps(
                            dict(
                                event="ticker_completed",
                                completed=len(results),
                                total=len(tickers),
                                **result,
                            ),
                            ensure_ascii=True,
                        ),
                        flush=True,
                    )
        elapsed = perf_counter() - batch_started
        durations = sorted(r["elapsed_seconds"] for r in results)
        summary = {
            "event": "batch_finished",
            "started_at": started_at,
            "finished_at": datetime.now(UTC).isoformat(),
            "dataset_id": dataset_id,
            "days": days,
            "workers": workers,
            "total": len(tickers),
            "dry_run": dry_run,
            "selection": "sector-diverse-seed-20261129"
            if all_stocks and limit
            else "alphabetical",
            "elapsed_seconds": round(elapsed, 3),
            "rss_seconds": round(rss_seconds, 3),
            "tickers_per_minute": round(60 * len(results) / elapsed, 3),
            "all_sources_ok": sum(
                r["coverage"] != "failed" and not r["errors"] for r in results
            ),
            "partial_sources": sum(
                r["coverage"] != "failed" and bool(r["errors"]) for r in results
            ),
            "failed": sum(r["coverage"] == "failed" for r in results),
            "no_articles": sum(r["matched"] == 0 for r in results),
            "matched": sum(r["matched"] for r in results),
            "added": sum(r.get("added", 0) for r in results),
            "updated": sum(r.get("updated", 0) for r in results),
            "median_ticker_seconds": round(median(durations), 3),
            "p95_ticker_seconds": durations[
                max(0, (95 * len(durations) + 99) // 100 - 1)
            ],
            "sum_ticker_seconds": round(sum(durations), 3),
        }
        if benchmark_file:
            destination = Path(benchmark_file)
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(
                json.dumps(
                    {
                        "summary": summary,
                        "results": [
                            {k: v for k, v in r.items() if k != "articles"}
                            for r in results
                        ],
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
                encoding="utf8",
            )
        print(json.dumps(summary, ensure_ascii=True), flush=True)
        return not summary["failed"]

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
