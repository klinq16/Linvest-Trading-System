"""Offline market-wide OHLCV collection. Web requests never call this module."""

import hashlib
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta

import httpx
import pandas as pd
from sqlalchemy import select

from stock_platform.core.settings import PROJECT_ROOT
from stock_platform.modules.financials.service import active_dataset
from stock_platform.modules.ml.features import valid_bar
from stock_platform.modules.ml.store import VN, now, progress
from stock_platform.persistence.database import Session
from stock_platform.persistence.models import DailyPrice, Symbol

ROOT = PROJECT_ROOT / "data" / "backtests"
PRICE_DIR = ROOT / "prices"
SOURCE = "Vietcap public gap-chart · OHLCV ngày"
BASIS = (
    "Giá VND/cổ phiếu, khối lượng cổ phiếu; chưa xác minh điều chỉnh cổ tức/chia tách."
)
DISCLAIMER = "Mô phỏng quy tắc kỹ thuật cố định, không phải cam kết lợi nhuận hoặc backtest bộ khuyến nghị cơ bản. Danh sách mã/ngành hiện tại có thiên lệch sống sót; lịch sử điều chỉnh giá và khớp lệnh thực tế chưa được xác minh."
_threads = threading.local()
# Daily price bands. A move beyond the band between two adjacent sessions cannot be
# a normal trade; it is an ex-rights/split day left unadjusted by the price source.
PRICE_LIMITS = {"HOSE": 0.07, "HSX": 0.07, "HNX": 0.10, "UPCOM": 0.15}
LIMIT_TOLERANCE = 0.01  # tick-size rounding at low prices


def write_json(path, value):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
    for attempt in range(10):
        try:
            temporary.replace(path)
            return
        except PermissionError:
            if attempt == 9:
                raise
            time.sleep(0.05 * (attempt + 1))


def universe(db):
    ds = active_dataset(db)
    if ds is None:
        raise ValueError("missing_dataset")
    symbols = db.scalars(
        select(Symbol).where(Symbol.dataset_id == ds.id).order_by(Symbol.ticker)
    )
    return ds.id, [
        {
            "ticker": s.ticker,
            "name": s.name,
            "sector": s.sector or "Chưa phân loại",
            "industry": s.industry or "Chưa phân loại",
            "exchange": s.exchange,
        }
        for s in symbols
    ]


def load_stored_prices(db):
    _, symbols = universe(db)
    names = [s["ticker"] for s in symbols] + ["VNINDEX"]
    columns = ["ticker", "time", "open", "high", "low", "close", "volume", "basis"]
    rows = db.execute(
        select(*(getattr(DailyPrice, k) for k in columns))
        .where(DailyPrice.ticker.in_(names))
        .order_by(DailyPrice.time)
    )
    return pd.DataFrame(rows, columns=columns)


def closed_cutoff():
    current = datetime.now(VN)
    return current.date() if current.hour >= 16 else current.date() - timedelta(days=1)


def parse_bars(raw, ticker, cutoff):
    items = raw if isinstance(raw, list) else raw.get("data", [])
    if not items:
        return [], 0
    item = items[0]
    if item.get("symbol") != ticker:
        raise ValueError("symbol_mismatch")
    keys = {"open": "o", "high": "h", "low": "l", "close": "c", "volume": "v"}
    count = len(item.get("t", []))
    if any(len(item.get(k, [])) != count for k in keys.values()):
        raise ValueError("ohlcv_array_length_mismatch")
    bars, rejected = {}, 0
    for i, timestamp in enumerate(item.get("t", [])):
        try:
            day = datetime.fromtimestamp(int(timestamp), VN).date()
            bar = {
                "time": str(day),
                **{name: float(item[key][i]) for name, key in keys.items()},
            }
            if day > cutoff or not valid_bar(bar):
                rejected += 1
                continue
        except (TypeError, ValueError, OverflowError):
            rejected += 1
            continue
        if str(day) in bars and bars[str(day)] != bar:
            raise ValueError("conflicting_duplicate_session")
        bars[str(day)] = bar
    return [bars[day] for day in sorted(bars)], rejected


def collect_one(ticker, count=1200, force=False):
    PRICE_DIR.mkdir(parents=True, exist_ok=True)
    path = PRICE_DIR / f"{ticker}.parquet"
    meta_path = PRICE_DIR / f"{ticker}.json"
    cutoff = closed_cutoff()
    if not force and path.exists() and meta_path.exists():
        old = json.loads(meta_path.read_text(encoding="utf-8"))
        if (
            old.get("cutoff") == str(cutoff)
            and old.get("requested_bars", 0) >= count
            and old.get("file_sha256") == hashlib.sha256(path.read_bytes()).hexdigest()
        ):
            return {**old, "cached": True}
    client = getattr(_threads, "client", None)
    if client is None:
        client = httpx.Client(
            timeout=20,
            headers={
                "Accept": "application/json, text/plain, */*",
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36",
                "Referer": "https://trading.vietcap.com.vn/",
                "Origin": "https://trading.vietcap.com.vn/",
            },
        )
        _threads.client = client
    try:
        for attempt in range(3):
            try:
                response = client.post(
                    "https://trading.vietcap.com.vn/api/chart/OHLCChart/gap-chart",
                    json={
                        "timeFrame": "ONE_DAY",
                        "symbols": [ticker],
                        "to": int(time.time()),
                        "countBack": count,
                    },
                )
                response.raise_for_status()
                bars, rejected = parse_bars(response.json(), ticker, cutoff)
                break
            except (httpx.TimeoutException, httpx.NetworkError):
                if attempt == 2:
                    raise
                time.sleep(2**attempt)
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code != 429 or attempt == 2:
                    raise
                time.sleep(3 * (attempt + 1))
        if not bars:
            return {
                "ticker": ticker,
                "status": "no_data",
                "cutoff": str(cutoff),
                "bars": 0,
            }
        frame = pd.DataFrame(bars).assign(ticker=ticker, basis=BASIS)
        temporary = path.with_suffix(".tmp")
        frame.to_parquet(temporary, index=False)
        temporary.replace(path)
        metadata = {
            "ticker": ticker,
            "status": "ok",
            "bars": len(frame),
            "first": bars[0]["time"],
            "last": bars[-1]["time"],
            "cutoff": str(cutoff),
            "requested_bars": count,
            "source": SOURCE,
            "basis": BASIS,
            "fetched_at": now(),
            "rejected": rejected,
            "file_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
        write_json(meta_path, metadata)
        return metadata
    except Exception as exc:  # noqa: BLE001 - sanitize provider failures and preserve other symbols
        # A failed refresh never masquerades as fresh cached data.
        return {
            "ticker": ticker,
            "status": "failed",
            "cutoff": str(cutoff),
            "error_type": type(exc).__name__,
        }
    finally:
        time.sleep(0.15)


def sync(workers=4, count=1200, force=False, tickers=None):
    with Session() as db:
        dataset_id, symbols = universe(db)
    if tickers:
        selected = set(tickers)
        symbols = [s for s in symbols if s["ticker"] in selected]
        if selected - {s["ticker"] for s in symbols}:
            raise ValueError("unknown_ticker")
    names = ["VNINDEX", *[s["ticker"] for s in symbols]]
    manifest = {
        "dataset_id": dataset_id,
        "started_at": now(),
        "cutoff": str(closed_cutoff()),
        "requested_bars": count,
        "symbols": symbols,
        "results": {},
    }
    ROOT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        jobs = {
            pool.submit(collect_one, ticker, count, force): ticker for ticker in names
        }
        for i, future in enumerate(as_completed(jobs), 1):
            result = future.result()
            manifest["results"][jobs[future]] = result
            progress("backtest_price_sync", completed=i, total=len(names), **result)
            if i % 25 == 0:
                write_json(ROOT / "sync-manifest.json", manifest)
    manifest["finished_at"] = now()
    write_json(ROOT / "sync-manifest.json", manifest)
    return {
        "status": "ok",
        "requested": len(names),
        "failed": sum(r["status"] == "failed" for r in manifest["results"].values()),
        "no_data": sum(r["status"] == "no_data" for r in manifest["results"].values()),
    }


def read_prices(ticker, metadata):
    path = PRICE_DIR / f"{ticker}.parquet"
    if (
        metadata.get("status") != "ok"
        or not path.exists()
        or metadata.get("file_sha256") != hashlib.sha256(path.read_bytes()).hexdigest()
    ):
        raise ValueError("missing_or_mismatched_price_snapshot")
    return pd.read_parquet(path)


def suspected_adjustments(prices, exchange, calendar, start=None, max_gap=5):
    """Dates whose close-to-close move exceeds the exchange band.

    Only adjacent sessions are compared (at most ``max_gap`` skipped calendar
    sessions); the first session after a longer suspension or listing has wider
    bands and is ignored. Returns ``[(date, move)]`` within ``start`` onward.
    """
    limit = PRICE_LIMITS.get((exchange or "").upper(), 0.15) + LIMIT_TOLERANCE
    rows = prices[["time", "close"]].copy()
    rows["time"] = pd.to_datetime(rows.time)
    rows = rows.sort_values("time").drop_duplicates("time")
    position = pd.Series(range(len(calendar)), index=pd.DatetimeIndex(calendar))
    rows["pos"] = rows.time.map(position)
    rows = rows.dropna(subset=["pos"])
    move = rows.close / rows.close.shift(1) - 1
    adjacent = (rows.pos - rows.pos.shift(1) - 1) <= max_gap
    hits = rows[(move.abs() > limit) & adjacent]
    if start is not None:
        hits = hits[hits.time >= pd.Timestamp(start)]
    return [(str(t.date()), float(m)) for t, m in zip(hits.time, move[hits.index])]
