"""Operator-only collectors and batch processing. Never called by a GET route."""

import io
import json
from datetime import datetime, timedelta
from pathlib import Path

import httpx
import pandas as pd
from sqlalchemy import insert, select, update

from stock_platform.core.settings import PROJECT_ROOT, settings
from stock_platform.integrations.ssi import ssi
from stock_platform.modules.financials.service import active_dataset, company_type
from stock_platform.modules.ml.features import valid_bar
from stock_platform.modules.ml.store import VN, clean, lock, now
from stock_platform.persistence.database import Session
from stock_platform.persistence.models import (
    DailyPrice,
    FinancialQuarter,
    MarketSnapshot,
    PriceRevision,
    ResearchAnalysis,
    Symbol,
)

from .data.fred import SERIES
from .data.macro import INDICATORS
from .data.vci_quarterly import (
    validate,
)
from .narrative import configured, narrate
from .service import KINDS, formula_version, load_context, persist

ROOT = PROJECT_ROOT / "data" / "recommendations"


def snapshot(db, key, payload):
    row = db.get(MarketSnapshot, key)
    if row is None:
        db.add(MarketSnapshot(key=key, payload=clean(payload), fetched_at=now()))
    else:
        row.payload, row.fetched_at = clean(payload), now()


def collect_macro(db):
    old = db.get(MarketSnapshot, "research:macro")
    if (
        old
        and (datetime.now(VN) - datetime.fromisoformat(old.fetched_at)).total_seconds()
        < 86400
    ):
        return old.payload
    payload = {
        "latest": {},
        "history": {},
        "fred": {},
        "notes": [],
        "generated_at": now(),
    }
    with httpx.Client(timeout=20, follow_redirects=True) as client:
        for key, (_, _, code) in INDICATORS.items():
            if not code:
                continue
            try:
                response = client.get(
                    f"https://api.worldbank.org/v2/country/VNM/indicator/{code}",
                    params={"format": "json", "per_page": 20},
                )
                response.raise_for_status()
                rows = response.json()[1] or []
                values = {
                    str(r["date"]): float(r["value"])
                    for r in rows
                    if r.get("value") is not None
                }
                if values:
                    year = max(values)
                    payload["history"][key] = values
                    payload["latest"][key] = {
                        "value": values[year],
                        "period": year,
                        "source": "World Bank " + code,
                        "as_of": year,
                    }
            except Exception as exc:  # noqa: BLE001 - isolate provider/batch failures; retain only exception type
                payload["notes"].append(
                    f"{key}: {type(exc).__name__}; thiếu nguồn mới."
                )
        for key, spec in SERIES.items():
            try:
                if settings.fred_api_key.get_secret_value():
                    response = client.get(
                        "https://api.stlouisfed.org/fred/series/observations",
                        params={
                            "series_id": spec.series_id,
                            "api_key": settings.fred_api_key.get_secret_value(),
                            "file_type": "json",
                            "observation_start": (
                                datetime.now(VN) - timedelta(days=800)
                            )
                            .date()
                            .isoformat(),
                        },
                    )
                    response.raise_for_status()
                    frame = pd.DataFrame(response.json()["observations"])[
                        ["date", "value"]
                    ]
                else:
                    response = client.get(
                        "https://fred.stlouisfed.org/graph/fredgraph.csv",
                        params={
                            "id": spec.series_id,
                            "cosd": (datetime.now(VN) - timedelta(days=800))
                            .date()
                            .isoformat(),
                        },
                    )
                    response.raise_for_status()
                    frame = pd.read_csv(io.StringIO(response.text))
                    frame.columns = ["date", "value"]
                frame["value"] = pd.to_numeric(frame.value, errors="coerce")
                payload["fred"][key] = dict(
                    zip(
                        frame.dropna().date.astype(str),
                        frame.dropna().value,
                        strict=True,
                    )
                )
                payload.setdefault("fred_sources", {})[key] = (
                    "FRED API"
                    if settings.fred_api_key.get_secret_value()
                    else "FRED CSV"
                )
            except Exception as exc:  # noqa: BLE001 - isolate provider/batch failures; retain only exception type
                payload["notes"].append(
                    f"FRED {spec.series_id}: {type(exc).__name__}; không tham gia điểm."
                )
    # Operator supplied official figures; no fabricated or silently copied demo CSV.
    manual = ROOT / "macro_vn.csv"
    if manual.exists():
        for row in pd.read_csv(manual).sort_values("as_of").to_dict("records"):
            if (
                row["key"] in INDICATORS
                and row.get("source")
                and pd.notna(row["value"])
                and str(row["as_of"])[:10] <= datetime.now(VN).date().isoformat()
            ):
                payload["latest"][row["key"]] = {
                    k: row[k] for k in ("value", "period", "source", "as_of")
                }
    snapshot(db, "research:macro", payload)
    db.commit()
    return payload


def collect_prices(db, ticker, full=False):
    last = db.scalar(
        select(DailyPrice.time)
        .where(DailyPrice.ticker == ticker)
        .order_by(DailyPrice.time.desc())
    )
    days = (
        2192
        if full or not last
        else max(
            30, (datetime.now(VN).date() - datetime.fromisoformat(last).date()).days + 7
        )
    )
    data = ssi.prices(ticker, days)
    if data.get("stale"):
        raise ValueError("Stale SSI prices")
    cutoff = datetime.now(VN)
    date = cutoff.date() if cutoff.hour >= 16 else cutoff.date() - timedelta(days=1)
    # Keyed by session so a repeated bar cannot break the batched insert.
    bars = list(
        {
            bar["time"]: bar
            for bar in data["bars"]
            if valid_bar(bar) and datetime.fromisoformat(bar["time"]).date() <= date
        }.values()
    )
    if not bars:
        raise ValueError("No valid closed sessions")
    # Only load stored rows inside the fetched window: a daily run touches ~30
    # sessions, not the whole history, which matters on a remote database.
    first = min(bar["time"] for bar in bars)
    existing = {
        r.time: r
        for r in db.scalars(
            select(DailyPrice).where(
                DailyPrice.ticker == ticker, DailyPrice.time >= first
            )
        )
    }
    fresh = []
    stamp = now()
    for bar in bars:
        values = {k: float(bar[k]) for k in ("open", "high", "low", "close", "volume")}
        old = existing.get(bar["time"])
        if old is None:
            fresh.append(
                {
                    "ticker": ticker,
                    "time": bar["time"],
                    **values,
                    "source": data.get("source", "SSI"),
                    "basis": data.get("basis", "unverified")[:30],
                    "fetched_at": stamp,
                }
            )
        else:
            previous = {k: getattr(old, k) for k in values}
            if previous != values:
                db.add(
                    PriceRevision(
                        ticker=ticker,
                        time=bar["time"],
                        previous=previous,
                        changed_at=now(),
                    )
                )
                for key, value in values.items():
                    setattr(old, key, value)
                old.fetched_at = stamp
    if fresh:
        # One batched INSERT (executemany) instead of one ORM object per session.
        db.execute(insert(DailyPrice), fresh)
    return len(bars)


def collect_quarters(db, ds, symbol):
    import_dir = (
        Path(settings.quarterly_import_dir)
        if settings.quarterly_import_dir
        else ROOT / "quarters-import"
    )
    imported = import_dir / (symbol.ticker + ".parquet")
    if imported.exists():
        rows = pd.read_parquet(imported)
        needed = {"year", "quarter", "published_at", "basis", "consolidated", "source"}
        if not needed.issubset(rows.columns) or not rows.consolidated.eq(True).all():
            raise ValueError(
                "Quarterly import must declare consolidated scope, publication and flow basis"
            )
        if (
            not rows.source.eq("VCI raw").all()
            or not rows.basis.isin(["standalone-quarter", "cashflow-ytd"]).all()
        ):
            raise ValueError("Unknown quarterly source or flow basis")
        if rows.duplicated(["year", "quarter"]).any():
            raise ValueError("Ambiguous imported quarter revisions")
        if (
            rows.empty
            or not rows.quarter.between(1, 4).all()
            or not rows.year.between(2000, datetime.now(VN).year).all()
        ):
            raise ValueError("Invalid year or quarter")
        if pd.to_datetime(rows.published_at, errors="coerce", utc=True).isna().any():
            raise ValueError("Missing quarterly publication dates")
        from .analysis.ttm import deaccumulate_ytd

        if rows.basis.nunique() != 1:
            raise ValueError("Mixed quarterly flow bases")
        if rows.basis.iloc[0] == "cashflow-ytd":
            rows = deaccumulate_ytd(rows)
            rows["basis"] = "standalone-quarter"
        from .data.vci_quarterly import QuarterlyResult

        result = validate(
            QuarterlyResult(symbol.ticker, rows), KINDS[company_type(symbol)]
        )
        if result.errors:
            raise ValueError("Invalid imported quarterly balance or units")
        rows = result.frame
        mapping = {}
        raw_hash = __import__("hashlib").sha256(imported.read_bytes()).hexdigest()
    else:
        return 0  # Optional source not configured; annual FY analysis remains usable.
    return store_quarters(db, ds, symbol, rows, mapping, raw_hash)


def store_quarters(db, ds, symbol, rows, mapping, raw_hash):
    rows = rows[pd.to_datetime(rows.published_at).dt.date <= datetime.now(VN).date()]
    for record in rows.to_dict("records"):
        key = (ds.id, symbol.ticker, int(record["year"]), int(record["quarter"]))
        current = db.get(FinancialQuarter, key)
        record.update(raw_hash=raw_hash, mapping=mapping)
        payload = clean(record)
        if current is None:
            db.add(
                FinancialQuarter(
                    dataset_id=key[0],
                    ticker=key[1],
                    year=key[2],
                    quarter=key[3],
                    payload=payload,
                    fetched_at=now(),
                )
            )
        else:
            current.payload, current.fetched_at = payload, now()
    return len(rows)


def sync(ticker=None, full=False, limit=None, tickers=None):
    errors, results = [], []
    with Session() as db:
        ds = active_dataset(db)
        if ds is None:
            raise ValueError("No active dataset")
        query = select(Symbol).where(Symbol.dataset_id == ds.id).order_by(Symbol.ticker)
        if ticker:
            query = query.where(Symbol.ticker == ticker.upper())
        if tickers:
            query = query.where(Symbol.ticker.in_([t.upper() for t in tickers]))
        symbols = list(db.scalars(query.limit(limit) if limit else query))
        if (ticker or tickers) and not symbols:
            raise ValueError("Unknown ticker")
        collect_macro(db)
        # Share counts are fetched once per board, not once for every security.
        shares = {}
        for board in ("HOSE", "HNX", "UPCOM"):
            try:
                for row in ssi.request("data/securitiesByBoard", {"board": board}):
                    shares[row["symbol"]] = row.get("listedShare")
            except Exception as exc:  # noqa: BLE001 - isolate provider/batch failures; retain only exception type
                errors.append({"source": board, "error_type": type(exc).__name__})
        market = db.get(MarketSnapshot, "heatmap")
        existing = (
            market.payload
            if market and market.payload.get("dataset_id") == ds.id
            else {"dataset_id": ds.id, "rows": []}
        )
        market_rows = {r["ticker"]: r for r in existing.get("rows", [])}
        for symbol in symbols:
            if symbol.ticker in shares:
                from stock_platform.integrations.ssi import numeric

                market_rows[symbol.ticker] = {
                    **market_rows.get(symbol.ticker, {}),
                    "ticker": symbol.ticker,
                    "listed_shares": numeric(shares[symbol.ticker]),
                }
        # Preserve dates and previously collected symbols during a targeted sync.
        previous_shares = db.get(MarketSnapshot, "research:shares")
        share_rows = (
            {r["ticker"]: r for r in previous_shares.payload.get("rows", [])}
            if previous_shares and previous_shares.payload.get("dataset_id") == ds.id
            else {}
        )
        for s in symbols:
            if s.ticker in shares:
                share_rows[s.ticker] = {
                    "ticker": s.ticker,
                    "listed_shares": market_rows[s.ticker].get("listed_shares"),
                    "as_of": datetime.now(VN).date().isoformat(),
                }
        snapshot(
            db,
            "research:shares",
            {"dataset_id": ds.id, "rows": list(share_rows.values()), "errors": errors},
        )
        db.commit()
        try:
            collect_prices(db, "VNINDEX", full)
            snapshot(db, "research-sync:VNINDEX", {"status": "ok"})
            db.commit()
        except Exception as exc:  # noqa: BLE001 - isolate provider/batch failures; retain only exception type
            db.rollback()
            snapshot(
                db,
                "research-sync:VNINDEX",
                {"status": "failed", "error_type": type(exc).__name__},
            )
            db.commit()
            errors.append(
                {
                    "ticker": "VNINDEX",
                    "source": "prices",
                    "error_type": type(exc).__name__,
                }
            )
        for symbol in symbols:
            state = {"ticker": symbol.ticker, "status": "ok"}
            for source, collect in (
                (
                    "prices",
                    lambda symbol=symbol: collect_prices(db, symbol.ticker, full),
                ),
                (
                    "quarters",
                    lambda symbol=symbol: collect_quarters(db, ds, symbol),
                ),
            ):
                try:
                    state[source] = collect()
                    if source == "quarters":
                        state["quarters_status"] = (
                            "available" if state[source] else "unavailable_using_fy"
                        )
                    db.commit()
                except Exception as exc:  # noqa: BLE001 - isolate provider/batch failures; retain only exception type
                    db.rollback()
                    state[source + "_error"] = type(exc).__name__
                    if source == "prices":
                        state["status"] = "failed"
                    errors.append(
                        {
                            "ticker": symbol.ticker,
                            "source": source,
                            "error_type": type(exc).__name__,
                        }
                    )
            snapshot(db, "research-sync:" + symbol.ticker, state)
            db.commit()
            results.append(state)
            print(json.dumps(state), flush=True)
    return {
        "status": "partial" if errors else "ok",
        "tickers": len(results),
        "errors": errors,
    }


def build(ticker=None, limit=None, tickers=None):
    results, errors = [], []
    with Session() as db:
        ctx = load_context(db)
        version = formula_version()
        wanted = {t.upper() for t in tickers} if tickers else None
        symbols = [
            s
            for s in ctx["symbols"]
            if (not ticker or s.ticker == ticker.upper())
            and (wanted is None or s.ticker in wanted)
        ]
        if (ticker or tickers) and not symbols:
            raise ValueError("Unknown ticker")
        for symbol in symbols[:limit] if limit else symbols:
            try:
                sync_state = db.get(MarketSnapshot, "research-sync:" + symbol.ticker)
                index_state = db.get(MarketSnapshot, "research-sync:VNINDEX")
                if any(
                    s and s.payload.get("status") == "failed"
                    for s in (sync_state, index_state)
                ):
                    errors.append(
                        {"ticker": symbol.ticker, "error_type": "sync_failed"}
                    )
                    continue
                row, created = persist(db, ctx, symbol, version)
                if created:
                    # Mark attempted before the paid call: interrupted runs never re-bill.
                    row.narrative = {**row.narrative, "status": "attempted"}
                    db.commit()
                    row.narrative = (
                        narrate(row.payload)
                        if row.payload["status"] == "ready"
                        else {**row.narrative, "status": "stale"}
                    )
                    db.commit()
                results.append(
                    {
                        "ticker": symbol.ticker,
                        "id": row.id,
                        "created": created,
                        "rating": row.payload["rating"],
                        "narrative": row.narrative["status"],
                    }
                )
                print(json.dumps(results[-1], ensure_ascii=True), flush=True)
            except Exception as exc:  # noqa: BLE001 - isolate provider/batch failures; retain only exception type
                db.rollback()
                errors.append(
                    {"ticker": symbol.ticker, "error_type": type(exc).__name__}
                )
    return {
        "status": "partial" if errors else "ok",
        "results": results,
        "errors": errors,
    }


def narrate_existing(ticker):
    """Complete a skipped AI step once, without changing analytical history."""
    _, model, key = configured()
    if not settings.llm_enabled or not model or not key:
        raise ValueError(
            "AI must be enabled and configured before generating a narrative"
        )
    with Session() as db:
        ds = active_dataset(db)
        if not ds:
            raise ValueError("No active dataset")
        row = db.scalar(
            select(ResearchAnalysis)
            .where(
                ResearchAnalysis.dataset_id == ds.id,
                ResearchAnalysis.ticker == ticker.upper(),
            )
            .order_by(ResearchAnalysis.created_at.desc(), ResearchAnalysis.id.desc())
            .limit(1)
        )
        if row is None:
            raise ValueError("No existing analysis for ticker")
        result = {"ticker": row.ticker, "id": row.id}
        if row.payload.get("status") != "ready":
            return {**result, "status": "skipped", "reason": "analysis_not_ready"}
        claimed = db.execute(
            update(ResearchAnalysis)
            .where(
                ResearchAnalysis.id == row.id,
                ResearchAnalysis.narrative["status"]
                .as_string()
                .in_(("disabled", "unconfigured")),
            )
            .values(narrative={**row.narrative, "status": "attempted"})
            .execution_options(synchronize_session=False)
        ).rowcount
        payload = row.payload
        db.commit()  # Release the connection and claim before any paid request.
        if not claimed:
            return {**result, "status": "skipped", "reason": "already_attempted"}
        completed = narrate(payload)
        db.execute(
            update(ResearchAnalysis)
            .where(ResearchAnalysis.id == result["id"])
            .values(narrative=completed)
            .execution_options(synchronize_session=False)
        )
        db.commit()
        return {**result, "status": completed["status"], "source": completed["source"]}


def universe_targets(args):
    """(members to analyse, tickers to collect) for --universe; (None, None) otherwise.

    Collection adds the largest same-industry peers so the valuation can use
    sector multiples instead of falling back to the company's own history.
    """
    name = getattr(args, "universe", None)
    if not name:
        return None, None
    from stock_platform.core.universe import universe_tickers, with_peers

    members = universe_tickers(name)
    if not getattr(args, "with_peers", False):
        return members, members
    with Session() as db:
        ds = active_dataset(db)
        if ds is None:
            raise ValueError("No active dataset")
        symbols = list(db.scalars(select(Symbol).where(Symbol.dataset_id == ds.id)))
        snap = db.get(MarketSnapshot, "heatmap")
        caps = {
            r["ticker"]: r["market_cap"]
            for r in (snap.payload.get("rows", []) if snap else [])
            if r.get("market_cap")
        }
    if not caps:
        raise ValueError("Run sync-market first: peers are chosen by market cap")
    return members, with_peers(symbols, members, caps)


def execute(args):
    # Detailed commentary uses its own atomic database claim, never SSI/ML collectors.
    if (
        args.recommendations_command == "narrate"
        and getattr(args, "format", "short") == "detailed"
    ):
        from .commentary import generate, revalidate_failed
        from .results import latest_statement, present_analysis

        with Session() as db:
            ds = active_dataset(db)
            if ds is None:
                raise ValueError("No active dataset")
            row = db.scalar(latest_statement(ds.id, args.ticker))
            if (
                row is None
                or present_analysis(db, row, args.ticker)["status"] != "ready"
            ):
                raise ValueError("No current ready analysis")
            identifier = row.id
        report = (
            revalidate_failed(identifier)
            if getattr(args, "revalidate_failed", False)
            else generate(identifier, retry_failed=getattr(args, "retry_failed", False))
        )
        return {
            "status": "ok" if report["status"] == "ready" else "partial",
            "id": report["id"],
            "ticker": report["ticker"],
            "source": report["source"],
            "generation_status": report["status"],
            "word_count": report["word_count"],
        }
    # Shared collection lock coordinates SSI access with the existing ML task.
    with lock():
        if args.recommendations_command == "narrate":
            result = narrate_existing(args.ticker)
            return {
                "status": "ok"
                if result["status"] in ("ready", "skipped")
                else "partial",
                "result": result,
            }
        members, collect = universe_targets(args)
        if args.recommendations_command == "sync":
            return sync(args.ticker, args.full, args.limit, collect)
        if args.recommendations_command == "build":
            return build(args.ticker, args.limit, members)
        collected = sync(args.ticker, args.full, args.limit, collect)
        built = build(args.ticker, args.limit, members)
        return {
            "sync": collected,
            "build": built,
            "status": "ok"
            if collected["status"] == built["status"] == "ok"
            else "partial",
        }
