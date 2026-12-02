"""Reproducible, offline market/sector rule backtests with atomic publication."""

import gzip
import hashlib
import json
from collections import Counter
from pathlib import Path

import pandas as pd
from sqlalchemy import insert, select

from stock_platform.modules.ml.backtest import performance
from stock_platform.modules.ml.features import DEFAULT_COSTS
from stock_platform.modules.ml.store import clean, now, progress
from stock_platform.persistence.database import Session
from stock_platform.persistence.models import MarketSnapshot

from . import market_data, service
from .logic import VERSION

CAPITAL = 1e8
PUBLIC_KEY = "rules:market"


def stock_key(run_id, ticker):
    return f"bt:{run_id}:{ticker}"


def sector_key(run_id, sector):
    return f"bt-sec:{run_id}:{hashlib.sha256(sector.encode()).hexdigest()[:8]}"


def aggregate(items, calendar):
    """Sum independent fixed-capital accounts; never average return percentages."""
    if not items:
        return {"status": "insufficient_data", "count": 0, "results": {}, "equity": []}
    results, curves = {}, {}
    for mode in ("rule_v1", "hold"):
        nav = pd.Series(0.0, index=calendar)
        trades, wins, open_positions = 0, 0.0, 0
        for item in items:
            result = item["backtest"]["results"][mode]
            curve = pd.Series(
                {pd.Timestamp(p["time"]): p["value"] for p in result["equity"]},
                dtype=float,
            )
            # Fill account NAV, never OHLC/signals. Before inception the allocation is cash.
            nav += curve.reindex(calendar).ffill().fillna(CAPITAL)
            count = result.get("trades", 0)
            trades += count
            wins += (result.get("win_rate") or 0) * count
            open_positions += result.get("open_positions", 0)
        capital = CAPITAL * len(items)
        results[mode] = {
            **performance([capital, *nav]),
            "trades": trades,
            "win_rate": wins / trades if trades else None,
            "open_positions": open_positions,
        }
        curves[mode] = nav / capital * 100
    equity = [
        {
            "time": str(day.date()),
            **{mode: float(curve.loc[day]) for mode, curve in curves.items()},
        }
        for day in calendar
    ]
    return clean(
        {
            "status": "ready",
            "count": len(items),
            "capital": CAPITAL * len(items),
            "results": results,
            "equity": equity,
        }
    )


def compact_equity(results, step=5):
    """Per-stock NAV for the web: every ``step``-th session plus the last, base 100."""
    curves = {}
    for mode, result in results.items():
        points = [
            p for p in result.get("equity") or [] if p.get("value") and p["value"] > 0
        ]
        if points:
            first = points[0]["value"]
            curves[mode] = {p["time"]: p["value"] / first * 100 for p in points}
    times = sorted(set().union(*curves.values())) if curves else []
    keep = [t for i, t in enumerate(times) if i % step == 0 or i == len(times) - 1]
    return [
        {"time": t, **{mode: round(c[t], 3) for mode, c in curves.items() if t in c}}
        for t in keep
    ]


def chart_bars(prices, rows, ticker, start):
    """Daily OHLC with EMA29/EMA50 over the backtest window, for the trade chart:
    [time, open, high, low, close, ema29, ema50], prices rounded to the dong."""
    own = rows[(rows.ticker == ticker) & (rows.time >= pd.Timestamp(start))]
    ratios = own.set_index(own.time.dt.strftime("%Y-%m-%d"))[["price_ema29", "price_ema50"]]
    out = []
    for bar in prices[prices.time >= start].itertuples():
        day = str(bar.time)[:10]
        if day not in ratios.index:
            continue
        e29, e50 = ratios.loc[day]
        out.append(
            [
                day,
                *(round(float(v)) for v in (bar.open, bar.high, bar.low, bar.close)),
                round(bar.close / (1 + e29)) if pd.notna(e29) else None,
                round(bar.close / (1 + e50)) if pd.notna(e50) else None,
            ]
        )
    return out


def public_trades(result):
    """Closed round trips of one stock for the web log, newest first."""
    keys = ("entry_time", "entry_price", "time", "exit_price", "return", "sessions", "reason", "shares")
    return [
        {k: t.get(k) for k in keys}
        for t in reversed(result.get("trade_log") or [])
    ]


def summary_for(symbol, payload, eligible, reason):
    backtest = payload.get("backtest", {})
    return clean(
        {
            **symbol,
            "status": payload.get("status", "insufficient_data"),
            "eligible": eligible,
            "reason": reason,
            "start": backtest.get("start"),
            "end": backtest.get("end"),
            "session": payload.get("session"),
            "signal": payload.get("signal", "wait"),
            "results": {
                key: {
                    k: v for k, v in value.items() if k not in ("equity", "trade_log")
                }
                for key, value in backtest.get("results", {}).items()
            },
        }
    )


def prepare(symbol, metadata, benchmark, start, end, run_id):
    ticker = symbol["ticker"]
    if metadata.get("status") != "ok":
        status = metadata.get("status", "no_data")
        return (
            {
                "ticker": ticker,
                "status": status,
                "checks": [],
                "signal": "wait",
                "message": "Nguồn giá chưa có dữ liệu hợp lệ cho mã này.",
            },
            False,
            status,
        )
    prices = market_data.read_prices(ticker, metadata)
    prices = prices[prices.time <= end].copy()
    combined = pd.concat([benchmark, prices], ignore_index=True)
    rows = service.rule_rows(combined)
    if rows.empty or rows.time.max() < pd.Timestamp(start):
        return (
            {
                "ticker": ticker,
                "status": "insufficient_data",
                "checks": [],
                "signal": "wait",
                "message": "Thiếu 200 phiên làm nóng chỉ báo và lịch sử trong kỳ backtest.",
            },
            False,
            "insufficient_history",
        )
    payload = service.make_snapshot(
        combined, rows, ticker, run_id, backtest_start=start, source=market_data.SOURCE
    )
    if payload.get("backtest"):
        payload["chart"] = chart_bars(prices, rows, ticker, start)
    eligible, reason = True, "ready"
    if prices.time.max() != end:
        eligible, reason = False, "stale_price"
        payload.update(
            status="stale",
            signal="wait",
            message="Lịch sử giá kết thúc trước phiên chung; loại khỏi tổng hợp ngành.",
        )
    elif rows.time.min() > pd.Timestamp(start):
        eligible, reason = False, "insufficient_history"
    elif payload.get("status") != "ready":
        eligible, reason = False, "insufficient_indicators"
    if eligible:
        jumps = market_data.suspected_adjustments(
            prices, symbol.get("exchange"), pd.to_datetime(benchmark.time), start
        )
        if jumps:
            eligible, reason = False, "suspected_unadjusted_price"
            payload["price_adjustment_flags"] = [
                {"session": d, "move": m} for d, m in jumps[:10]
            ]
            payload["message"] = (
                "Có phiên biến động vượt biên độ sàn, nghi giá chưa điều chỉnh "
                "chia tách/cổ phiếu thưởng; loại khỏi tổng hợp để không làm sai lợi suất và sụt giảm."
            )
    if not eligible and reason == "insufficient_history":
        payload["message"] = (
            "Backtest riêng dùng lịch sử ngắn hơn kỳ chung; loại khỏi tổng hợp ngành để tránh so sánh khác kỳ."
        )
    return payload, eligible, reason


def _write_batch(records):
    if not records:
        return
    with Session() as db:
        existing = set(
            db.scalars(
                select(MarketSnapshot.key).where(
                    MarketSnapshot.key.in_([r["key"] for r in records])
                )
            )
        )
        pending = [r for r in records if r["key"] not in existing]
        if pending:
            db.execute(insert(MarketSnapshot), pending)
            db.commit()


def build(years=3, end=None, publish=True):
    """``end`` pins the last session (to reproduce an earlier run); with
    ``publish=False`` every record is written but the public pointer is not moved."""
    manifest_path = market_data.ROOT / "sync-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not manifest.get("finished_at"):
        raise ValueError("price_sync_not_finished")
    with Session() as db:
        dataset_id, symbols = market_data.universe(db)
    if dataset_id != manifest["dataset_id"]:
        raise ValueError("dataset_changed_since_sync")
    if {s["ticker"] for s in symbols} != {s["ticker"] for s in manifest["symbols"]}:
        raise ValueError("full_universe_sync_required")
    benchmark_meta = manifest["results"].get("VNINDEX", {})
    benchmark = market_data.read_prices("VNINDEX", benchmark_meta)
    if end is not None:
        benchmark = benchmark[benchmark.time.astype(str) <= end]
    end = str(benchmark.time.max())
    requested_start = pd.Timestamp(end) - pd.DateOffset(years=years)
    calendar = pd.DatetimeIndex(pd.to_datetime(benchmark.time))
    calendar = calendar[calendar >= requested_start]
    if len(calendar) < 2:
        raise ValueError("insufficient_benchmark")
    start = str(calendar[0].date())
    definition = {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest()
        for p in [
            Path(__file__),
            Path(service.__file__),
            Path(service.rule_rows.__code__.co_filename),
            Path(service.dataset.__code__.co_filename),
            Path(service.simulate.__code__.co_filename),
            Path(__file__).with_name("logic.py"),
            Path(market_data.__file__),
        ]
    }
    price_fingerprints = {
        ticker: {k: r.get(k) for k in ("status", "file_sha256")}
        for ticker, r in manifest["results"].items()
    }
    fingerprint = json.dumps(
        {
            "dataset_id": dataset_id,
            "symbols": symbols,
            "prices": price_fingerprints,
            "version": VERSION,
            "definition": definition,
            "costs": DEFAULT_COSTS,
            "years": years,
        },
        sort_keys=True,
    )
    run_id = hashlib.sha256(fingerprint.encode()).hexdigest()[:16]
    folder = market_data.ROOT / "runs" / run_id
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "manifest.json").write_text(
        json.dumps(
            {
                "run_id": run_id,
                "inputs": manifest,
                "definition": definition,
                "costs": DEFAULT_COSTS,
                "start": start,
                "end": end,
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    pending, summaries, eligible_items, by_sector = [], [], [], {}
    for i, symbol in enumerate(symbols, 1):
        ticker = symbol["ticker"]
        local = folder / f"{ticker}.json.gz"
        if local.exists():
            with gzip.open(local, "rt", encoding="utf-8") as f:
                saved = json.load(f)
            payload, eligible, reason = (
                saved["payload"],
                saved["eligible"],
                saved["reason"],
            )
        else:
            try:
                payload, eligible, reason = prepare(
                    symbol,
                    manifest["results"].get(ticker, {}),
                    benchmark,
                    start,
                    end,
                    run_id,
                )
            except Exception as exc:  # noqa: BLE001 - isolate a symbol and publish its explicit failure
                payload, eligible, reason = (
                    {
                        "ticker": ticker,
                        "status": "failed",
                        "signal": "wait",
                        "checks": [],
                        "error_type": type(exc).__name__,
                        "message": "Chưa tính được backtest; không sử dụng trong tổng hợp.",
                    },
                    False,
                    "calculation_failed",
                )
            with gzip.open(local, "wt", encoding="utf-8") as f:
                json.dump(
                    clean({"payload": payload, "eligible": eligible, "reason": reason}),
                    f,
                    ensure_ascii=False,
                    allow_nan=False,
                )
        summary = summary_for(symbol, payload, eligible, reason)
        summaries.append(summary)
        if eligible:
            eligible_items.append(payload)
            by_sector.setdefault(symbol["sector"], []).append(payload)
        # Keep reproducible equity/trades locally; the API needs statistics only.
        public = json.loads(json.dumps(clean(payload)))
        if public.get("backtest", {}).get("results"):
            public["backtest"]["equity"] = compact_equity(public["backtest"]["results"], step=2)
            rule = public["backtest"]["results"].get("rule_v1", {})
            public["backtest"]["trades"] = public_trades(rule)
        for result in public.get("backtest", {}).get("results", {}).values():
            result.pop("equity", None)
            result.pop("trade_log", None)
        public.update(
            run_id=run_id,
            dataset_id=dataset_id,
            summary=summary,
            created_at=now(),
            disclaimer=market_data.DISCLAIMER,
            version=VERSION,
            basis=market_data.BASIS,
        )
        pending.append(
            {"key": stock_key(run_id, ticker), "payload": public, "fetched_at": now()}
        )
        if len(pending) >= 25:
            _write_batch(pending)
            pending = []
        progress(
            "market_rule_backtest",
            completed=i,
            total=len(symbols),
            ticker=ticker,
            eligible=eligible,
            reason=reason,
        )
    _write_batch(pending)
    index = benchmark.set_index(pd.to_datetime(benchmark.time)).close.reindex(calendar)
    benchmark_stats = performance([100, *(index / index.iloc[0] * 100)])
    sectors = []
    for sector in sorted({s["sector"] for s in symbols}):
        members = [s for s in summaries if s["sector"] == sector]
        result = aggregate(by_sector.get(sector, []), calendar)
        detail = {
            **result,
            "sector": sector,
            "run_id": run_id,
            "dataset_id": dataset_id,
            "start": start,
            "end": end,
            "requested": len(members),
            "excluded": len(members) - result["count"],
            "exclusions": dict(
                Counter(s["reason"] for s in members if not s["eligible"])
            ),
            "stocks": members,
            "vnindex": benchmark_stats,
        }
        _write_batch(
            [
                {
                    "key": sector_key(run_id, sector),
                    "payload": detail,
                    "fetched_at": now(),
                }
            ]
        )
        sectors.append(
            {k: v for k, v in detail.items() if k not in ("stocks", "equity")}
        )
    overall = aggregate(eligible_items, calendar)
    report = clean(
        {
            "run_id": run_id,
            "dataset_id": dataset_id,
            "version": VERSION,
            "created_at": now(),
            "start": start,
            "end": end,
            "source": market_data.SOURCE,
            "basis": market_data.BASIS,
            "requested": len(symbols),
            "eligible": len(eligible_items),
            "excluded": len(symbols) - len(eligible_items),
            "exclusions": dict(
                Counter(s["reason"] for s in summaries if not s["eligible"])
            ),
            "sectors": sectors,
            "overall": overall,
            "vnindex": benchmark_stats,
            "costs": DEFAULT_COSTS,
            "capital_per_stock": CAPITAL,
            "disclaimer": market_data.DISCLAIMER,
            "methodology": "Tài khoản độc lập 100 triệu đồng/mã, vốn ban đầu bằng nhau, không tái cân bằng. Tổng hợp đường NAV các mã đủ cùng kỳ; không lấy trung bình tỷ lệ thắng hay drawdown. Không tối ưu ngưỡng theo kết quả. VN-Index là chỉ số giá chưa trừ chi phí.",
        }
    )
    (folder / "report.json").write_text(
        json.dumps(report, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )
    _write_batch([{"key": f"bt-run:{run_id}", "payload": report, "fetched_at": now()}])
    # All per-stock and sector records are committed before publishing this pointer.
    if not publish:
        return {"status": "built", "run_id": run_id, "eligible": len(eligible_items),
                "start": start, "end": end, "overall": overall["results"]}
    with Session() as db:
        current, _ = market_data.universe(db)
        if current != dataset_id:
            raise ValueError("dataset_changed_before_publish")
        db.merge(MarketSnapshot(key=PUBLIC_KEY, payload=report, fetched_at=now()))
        db.commit()
    return {
        "status": "ok",
        "run_id": run_id,
        "requested": len(symbols),
        "eligible": len(eligible_items),
        "sectors": len(sectors),
        "start": start,
        "end": end,
    }
