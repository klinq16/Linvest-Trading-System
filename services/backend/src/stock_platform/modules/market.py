"""SSI market snapshot: collection is independent of read-only web requests."""

import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import UTC, datetime, timedelta
from statistics import median

from sqlalchemy import select
from stock_platform.integrations.ssi import SSIClient, SSIError, numeric, ssi
from stock_platform.persistence.database import Session
from stock_platform.persistence.models import Dataset, MarketSnapshot, Symbol


def performance(bars, period):
    if not bars:
        return None
    if period == "1d":
        if len(bars) >= 2:
            return (bars[-1]["close"] / bars[-2]["close"] - 1) * 100
        return bars[-1].get("change_percent")
    target = datetime.fromisoformat(bars[-1]["time"]).date() - timedelta(
        days={"1m": 30, "3m": 90}[period]
    )
    earlier = [b for b in bars if datetime.fromisoformat(b["time"]).date() <= target]
    return (bars[-1]["close"] / earlier[-1]["close"] - 1) * 100 if earlier else None


def sync_market(workers=4):
    with Session() as db:
        ds = db.scalar(select(Dataset).where(Dataset.active.is_(True)))
        if not ds:
            raise ValueError("No active dataset")
        symbols = [
            {
                "ticker": s.ticker,
                "name": s.name,
                "sector": s.sector or "Chưa phân loại",
                "exchange": s.exchange,
            }
            for s in db.scalars(
                select(Symbol).where(Symbol.dataset_id == ds.id).order_by(Symbol.ticker)
            )
        ]
        dataset_id = ds.id
    shares = {}
    for board in ["HOSE", "HNX", "UPCOM"]:
        rows = ssi.request("data/securitiesByBoard", {"board": board})
        if not isinstance(rows, list):
            raise SSIError("SSI security list format changed")
        shares.update(
            {
                r["symbol"]: numeric(r.get("listedShare"))
                for r in rows
                if r.get("symbol")
            }
        )
    local = threading.local()

    def collect(s):
        if not hasattr(local, "client"):
            # Each worker owns its client/cache; reuse authenticated credentials server-side.
            local.client = SSIClient(*ssi.credentials())
            local.client.token, local.client.expires = ssi.token, ssi.expires
        history = local.client.prices(s["ticker"], 100)
        bars = history["bars"]
        if not bars:
            return {**s, "as_of": None, "market_cap": None, "returns": {}}
        count = shares.get(s["ticker"])
        # Average traded value of the last 20 sessions (close × matched volume),
        # used for the "most liquid" list; None when SSI has no volume.
        traded = [
            b["close"] * b["volume"]
            for b in bars[-20:]
            if b.get("volume") and b.get("close")
        ]
        return {
            **s,
            "as_of": bars[-1]["time"],
            "price": bars[-1]["close"],
            "value_20d": sum(traded) / len(traded) if traded else None,
            "listed_shares": count,
            "market_cap": bars[-1]["close"] * count if count and count > 0 else None,
            "returns": {p: performance(bars, p) for p in ["1d", "1m", "3m"]},
        }

    records = []
    errors = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        pending = {pool.submit(collect, s): s["ticker"] for s in symbols}
        for future in as_completed(pending):
            try:
                records.append(future.result())
            except (SSIError, ValueError, KeyError, TypeError) as exc:
                errors.append({"ticker": pending[future], "error": type(exc).__name__})
            if (len(records) + len(errors)) % 50 == 0:
                print(
                    f"market snapshot: {len(records) + len(errors)}/{len(symbols)} errors={len(errors)}",
                    flush=True,
                )
    dated = [r["as_of"] for r in records if r["as_of"]]
    if not dated:
        raise SSIError("No market prices collected; previous snapshot preserved")
    payload = {
        "rows": records,
        "errors": errors,
        "total": len(symbols),
        "dataset_id": dataset_id,
        "as_of": max(dated),
        "source": "SSI FastConnect v3 REST",
        "basis": "Giá SSI đã điều chỉnh quyền (đối chiếu mẫu VN30); vốn hóa niêm yết ước tính = giá đóng cửa × listedShare hiện tại.",
    }
    with Session.begin() as db:
        row = db.get(MarketSnapshot, "heatmap")
        if not row:
            row = MarketSnapshot(
                key="heatmap", payload=payload, fetched_at=datetime.now(UTC).isoformat()
            )
            db.add(row)
        else:
            row.payload, row.fetched_at = payload, datetime.now(UTC).isoformat()
    return {
        "total": len(symbols),
        "priced": len(dated),
        "errors": len(errors),
        "as_of": max(dated),
    }


def heatmap(db, dataset_id, period="1m"):
    snap = db.get(MarketSnapshot, "heatmap")
    if not snap or snap.payload.get("dataset_id") != dataset_id:
        return {
            "state": "pending",
            "sectors": [],
            "total": 0,
            "represented": 0,
            "period": period,
            "note": "Chưa có bản dữ liệu thị trường. Chạy sync-market để cập nhật.",
        }
    data = snap.payload
    groups = {}
    represented = 0
    stale_count = 0
    for row in data["rows"]:
        if not row.get("market_cap") or row["market_cap"] <= 0:
            continue
        # Stocks whose last trade is older than the common session stay on the
        # map (size from their last close) but without a comparable return.
        stale = row.get("as_of") != data["as_of"]
        stale_count += stale
        item = {
            **row,
            "value": row["market_cap"],
            "stale_price": stale,
            "performance": None if stale else row.get("returns", {}).get(period),
        }
        groups.setdefault(row["sector"], []).append(item)
        represented += 1
    def start_cap(r):
        # Cap at the start of the period with current shares: cap / (1 + return).
        return r["value"] / (1 + r["performance"] / 100)

    comparable = [
        r for items in groups.values() for r in items
        if r["performance"] is not None and r["performance"] > -100
    ]
    market_start = sum(start_cap(r) for r in comparable)
    sectors = []
    for name, items in groups.items():
        values = [r["performance"] for r in items if r["performance"] is not None]
        same = [r for r in items if r["performance"] is not None and r["performance"] > -100]
        start = sum(start_cap(r) for r in same)
        change = sum(r["value"] for r in same) - start
        sectors.append(
            {
                "name": name,
                "value": sum(r["value"] for r in items),
                "count": len(items),
                "performance": median(values) if values else None,
                "weighted_performance": change / start * 100 if start else None,
                "contribution": change / market_start * 100 if market_start else None,
                "comparable": len(values),
                "children": sorted(items, key=lambda r: r["value"], reverse=True),
            }
        )
    return {
        "state": "ready",
        "sectors": sorted(sectors, key=lambda r: r["value"], reverse=True),
        "period": period,
        "total": data["total"],
        "represented": represented,
        "as_of": data["as_of"],
        "fetched_at": snap.fetched_at,
        "source": data["source"],
        "basis": data["basis"],
        "error_count": len(data["errors"]),
        "stale_count": stale_count,
        "note": "Gồm mã có giá và số cổ phiếu niêm yết; mã có phiên cuối cũ hơn phiên chung vẫn hiện (ô xám, không tính hiệu suất). Màu ngành là trung vị hiệu suất giá các mã cùng phiên.",
    }
