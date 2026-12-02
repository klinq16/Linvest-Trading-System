"""Offline rule snapshots/backtests and read-only position-specific analysis."""

import hashlib
import json
from datetime import datetime
from pathlib import Path

import pandas as pd
from sqlalchemy import select
from stock_platform.modules.ml.backtest import performance, simulate
from stock_platform.modules.ml.features import DEFAULT_COSTS, dataset
from stock_platform.modules.ml.store import (
    ROOT,
    VN,
    clean,
    now,
    progress,
)
from stock_platform.persistence.database import Session
from stock_platform.persistence.models import DailyPrice, MarketSnapshot

from .logic import VERSION, entry_checks, exits, qualified
from .market_data import DISCLAIMER, load_stored_prices as load_prices


def rule_rows(prices):
    rows = dataset(prices).sort_values(["ticker", "time"]).copy()
    if rows.empty:
        return rows
    rows["macd_gap"] = rows.macd_pct - rows.macd_signal_pct
    rows["rule_qualified"] = [qualified(r) for r in rows.to_dict("records")]
    previous = rows.groupby("ticker").rule_qualified.shift(1).eq(True)
    # First warm row alone is not evidence of a transition from false to true.
    has_previous = rows.groupby("ticker").cumcount() > 0
    rows["rule_entry"] = rows.rule_qualified & ~previous & has_previous
    rows["probability"] = 0.0  # Generic engine's model-only field is unused here.
    return rows


def make_snapshot(prices, rows, ticker, snapshot_hash, backtest_start=None, source="SSI FastConnect · nến ngày đã lưu"):
    stock = rows[rows.ticker == ticker].copy()
    if stock.empty:
        return {
            "status": "insufficient_data",
            "version": VERSION,
            "ticker": ticker,
            "message": "Cần ít nhất 200 phiên và dữ liệu VN-Index cùng kỳ.",
            "checks": [],
            "disclaimer": DISCLAIMER,
        }
    last = stock.iloc[-1]
    raw = prices[prices.ticker == ticker].copy()
    raw["time"] = pd.to_datetime(raw.time)
    bar = raw[raw.time == last.time].iloc[-1]
    checks = entry_checks(last.to_dict())
    ready = all(c["passed"] is not None for c in checks) and pd.notna(last.atr_pct)
    # Preserve prior ATR for an actual entry at the open of this session.
    stock["atr"] = (
        stock.atr_pct * raw.set_index("time").close.reindex(stock.time).to_numpy()
    )
    calendar = pd.DatetimeIndex(
        pd.to_datetime(prices[prices.ticker == "VNINDEX"].time).sort_values()
    )
    prior_atr = stock.set_index("time").atr.reindex(calendar).shift(1)
    points = [
        {"session": str(r.time.date()), "atr_prior": prior_atr.get(r.time)}
        for r in stock.itertuples()
    ]
    history = []
    evaluation = stock if backtest_start is None else stock[stock.time >= pd.Timestamp(backtest_start)]
    if evaluation.empty:
        return {"status":"insufficient_data", "version":VERSION, "ticker":ticker,
                "message":"Không đủ lịch sử hợp lệ trong kỳ backtest đã chọn.", "checks":[], "disclaimer":DISCLAIMER}
    for mode in ("rule_v1", "hold"):
        result = simulate(prices, evaluation, mode=mode, capital=1e8)
        kept = {k: v for k, v in result.items() if k not in ("orders", "positions")}
        position = (result.get("positions") or {}).get(ticker)
        if position and position.get("holding"):
            kept["open_position"] = position
        history.append((mode, kept))
    benchmark = prices[prices.ticker == "VNINDEX"].copy()
    benchmark["time"] = pd.to_datetime(benchmark.time)
    benchmark = benchmark[
        (benchmark.time >= evaluation.time.min()) & (benchmark.time <= evaluation.time.max())
    ]
    return clean(
        {
            "ticker": ticker,
            "version": VERSION,
            "status": "ready" if ready else "insufficient_data",
            "session": str(last.time.date()),
            "created_at": now(),
            "source": source,
            "signal": "buy"
            if ready and bool(last.rule_entry) and bar.volume > 0
            else "wait",
            "qualified": bool(last.rule_qualified),
            "checks": checks,
            "passed": sum(c["passed"] is True for c in checks),
            "total": len(checks),
            "close": bar.close,
            "ema29": bar.close / (1 + last.price_ema29),
            "ema50": bar.close / (1 + last.price_ema50),
            "atr14": last.atr_pct * bar.close,
            "snapshot_hash": snapshot_hash,
            "costs": DEFAULT_COSTS,
            "disclaimer": DISCLAIMER,
            "position_inputs": points,
            "backtest": {
                "version": VERSION,
                "start": str(evaluation.time.min().date()),
                "end": str(evaluation.time.max().date()),
                "capital": 1e8,
                "costs": DEFAULT_COSTS,
                "snapshot_hash": snapshot_hash,
                "results": dict(history),
                "vnindex": performance(benchmark.close),
                "note": "Mô phỏng lịch sử với quy tắc cố định, chưa phải kiểm chứng ngoài mẫu độc lập. Tín hiệu cuối phiên, khớp mở cửa phiên sau. Thoát khi close ≤ EMA50, close ≤ mức dừng ban đầu 2 ATR14, hoặc đủ 20 phiên; chờ thanh toán T+2. Không giả định khớp dừng lỗ trong phiên. Có phí, thuế, trượt giá, lô 100 và giới hạn thanh khoản. Vị thế chưa bán cuối kỳ định giá bằng close, chưa trừ chi phí thoát.",
            },
        }
    )


def refresh(ticker=None):
    with Session() as db:
        prices = load_prices(db)
    if prices.empty or "VNINDEX" not in prices.ticker.values:
        return {"status": "insufficient_data", "writes": 0}
    canonical = prices.sort_values(["ticker", "time"]).to_json(
        orient="records", date_format="iso", double_precision=12
    )
    paths = [
        Path(__file__),
        Path(__file__).with_name("logic.py"),
        Path(dataset.__code__.co_filename),
        Path(simulate.__code__.co_filename),
    ]
    sources = {path.name: path.read_bytes() for path in paths}
    definition_hash = hashlib.sha256(
        b"".join(sources[name] for name in sorted(sources))
    ).hexdigest()
    snapshot_hash = hashlib.sha256(
        (VERSION + definition_hash + str(DEFAULT_COSTS) + canonical).encode()
    ).hexdigest()
    names = [ticker] if ticker else sorted(set(prices.ticker) - {"VNINDEX"})
    with Session() as db:
        pending = []
        for name in names:
            old = db.get(MarketSnapshot, "rules:" + name)
            if not old or old.payload.get("snapshot_hash") != snapshot_hash:
                pending.append(name)
    if not pending:
        return {"status": "unchanged", "writes": 0}
    folder = ROOT / "rules" / snapshot_hash
    folder.mkdir(parents=True, exist_ok=True)
    if not (folder / "prices.parquet").exists():
        prices.to_parquet(folder / "prices.parquet", index=False)
    for name, content in sources.items():
        (folder / name).write_bytes(content)
    (folder / "manifest.json").write_text(
        json.dumps(
            {
                "version": VERSION,
                "definition_hash": definition_hash,
                "snapshot_hash": snapshot_hash,
                "costs": DEFAULT_COSTS,
            },
            indent=2,
        ),
        encoding="utf8",
    )
    rows = rule_rows(prices)
    for name in pending:
        payload = make_snapshot(prices, rows, name, snapshot_hash)
        payload["snapshot_hash"] = snapshot_hash
        payload["definition_hash"] = definition_hash
        with Session() as db:
            db.merge(
                MarketSnapshot(key="rules:" + name, payload=payload, fetched_at=now())
            )
            db.commit()
        progress(
            "rules_refreshed",
            ticker=name,
            session=payload.get("session"),
            signal=payload.get("signal"),
        )
    return {"status": "ok", "writes": len(pending), "version": VERSION}


def holding_analysis(db, ticker, payload, entry_day, entry_price):
    point = next(
        (
            p
            for p in payload.get("position_inputs", [])
            if p["session"] == str(entry_day)
        ),
        None,
    )
    if point is None or point["atr_prior"] is None:
        raise ValueError(
            "Ngày mua phải là phiên có dữ liệu và có ATR14 của phiên trước."
        )
    stop = entry_price - 2 * point["atr_prior"]
    if stop <= 0:
        raise ValueError(
            "Giá mua quá thấp so với ATR tại thời điểm mua; kiểm tra lại giá và đơn vị VND."
        )
    sessions = list(
        db.scalars(
            select(DailyPrice.time)
            .where(
                DailyPrice.ticker == "VNINDEX",
                DailyPrice.time >= str(entry_day),
                DailyPrice.time <= payload["session"],
            )
            .order_by(DailyPrice.time)
        )
    )
    reasons = exits(payload["close"], payload["ema50"], stop, len(sessions))
    return {
        "signal": "sell" if reasons else "hold",
        "entry_session": str(entry_day),
        "entry_price": entry_price,
        "stop": stop,
        "holding_sessions": len(sessions),
        "settled": len(sessions) >= 3,
        "reasons": reasons
        or [
            "Chưa có điều kiện thoát theo EMA50, dừng lỗ 2 ATR hoặc thời gian nắm giữ."
        ],
        "note": "Đánh giá theo giá đóng cửa hiện tại, không kiểm tra mức dừng đã bị chạm trong các phiên trước. Nếu chưa đủ T+2, tín hiệu bán chưa có nghĩa có thể khớp ngay.",
    }


def is_stale(session, latest):
    return (
        session != latest
        or (datetime.now(VN).date() - datetime.fromisoformat(session).date()).days > 4
    )
