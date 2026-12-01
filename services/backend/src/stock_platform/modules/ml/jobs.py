"""Offline commands: collection, training, evaluation, promotion and daily scoring."""

import hashlib
import json
from datetime import datetime, timedelta
from pathlib import Path
from time import perf_counter, sleep
from uuid import uuid4

from sqlalchemy import func, select, update
from stock_platform.integrations.ssi import SSIError, ssi
from stock_platform.persistence.database import Session
from stock_platform.persistence.models import (
    DailyPrice,
    MLModel,
    MLPrediction,
    MLRun,
    PriceRevision,
)

from .features import FEATURES, dataset, valid_bar
from .store import (
    ROOT,
    VN,
    active_model,
    bank_tickers,
    clean,
    load_prices,
    lock,
    now,
    progress,
    recorded,
)


def sync(full=False, limit=None):
    with Session() as db:
        names = bank_tickers(db)
    if limit:
        names = names[:limit]
    results = []
    today = datetime.now(VN)
    cutoff = today.date() if today.hour >= 16 else today.date() - timedelta(days=1)
    for ticker in ["VNINDEX"] + names:
        started = perf_counter()
        try:
            with Session() as db:
                last = db.scalar(
                    select(func.max(DailyPrice.time)).where(DailyPrice.ticker == ticker)
                )
            days = (
                2192
                if full or not last
                else max(
                    30, (today.date() - datetime.fromisoformat(last).date()).days + 30
                )
            )
            for attempt in range(3):
                try:
                    payload = ssi.prices(ticker, days)
                    break
                except SSIError:
                    if attempt == 2:
                        raise
                    sleep(2**attempt)
            if payload.get("stale"):
                raise ValueError("stale_source")
            bars, rejected = [], 0
            for b in payload["bars"]:
                try:
                    day = datetime.strptime(b["time"], "%Y-%m-%d").date()
                except (ValueError, KeyError, TypeError):
                    rejected += 1
                    continue
                if day <= cutoff and valid_bar(b):
                    bars.append(b)
                else:
                    rejected += 1
            changed, written = 0, 0
            with Session() as db:
                existing_rows = {
                    b.time: b
                    for b in db.scalars(
                        select(DailyPrice).where(DailyPrice.ticker == ticker)
                    )
                }
                for bar in bars:
                    existing = existing_rows.get(bar["time"])
                    values = {
                        name: float(bar[name])
                        for name in ("open", "high", "low", "close", "volume")
                    }
                    if existing:
                        old = {name: getattr(existing, name) for name in values}
                        if old != values:
                            db.add(
                                PriceRevision(
                                    ticker=ticker,
                                    time=bar["time"],
                                    changed_at=now(),
                                    previous=old,
                                )
                            )
                            changed += 1
                        for k, v in values.items():
                            setattr(existing, k, v)
                        existing.fetched_at = now()
                    else:
                        db.add(
                            DailyPrice(
                                ticker=ticker,
                                time=bar["time"],
                                **values,
                                source=payload["source"],
                                basis="unverified",
                                fetched_at=now(),
                            )
                        )
                    written += 1
                db.commit()
            result = {
                "ticker": ticker,
                "status": "ok",
                "writes": written,
                "revisions": changed,
                "rejected": rejected,
                "first": bars[0]["time"] if bars else None,
                "last": bars[-1]["time"] if bars else None,
            }
        except Exception as exc:  # noqa: BLE001 -- isolate each symbol; log class only
            result = {
                "ticker": ticker,
                "status": "failed",
                "error_type": type(exc).__name__,
            }
        result["seconds"] = round(perf_counter() - started, 2)
        progress("ml_sync_ticker", **result)
        results.append(result)
    return {"results": results, "failed": sum(r["status"] != "ok" for r in results)}


def train():
    from .training import train as fit

    version = "ml-" + datetime.now(VN).strftime("%Y%m%d-%H%M%S") + "-" + uuid4().hex[:6]
    with Session() as db:
        prices = load_prices(db)
    if prices.empty:
        payload = {
            "status": "insufficient_data",
            "serving_ready": False,
            "coverage": {"banks": 0},
        }
    else:
        payload = fit(prices, version)
    with Session() as db:
        db.add(
            MLModel(version=version, created_at=now(), active=False, payload=payload)
        )
        db.commit()
    result = {
        "version": version,
        "status": payload["status"],
        "coverage": payload.get("coverage"),
        "serving_ready": payload["serving_ready"],
    }
    progress("ml_training_finished", **result)
    return result


def artifact_for(model):
    import joblib

    path = Path(model.payload["artifact"]).resolve()
    if not path.is_relative_to((ROOT / "models").resolve()):
        raise ValueError("invalid_artifact_path")
    if hashlib.sha256(path.read_bytes()).hexdigest() != model.payload["artifact_hash"]:
        raise ValueError("artifact_checksum_mismatch")
    return joblib.load(path)  # Only checksummed, locally generated trusted artifacts.


def promote(version):
    with Session() as db:
        model = db.get(MLModel, version)
        if model is None or not model.payload.get("serving_ready"):
            raise ValueError("model_not_eligible_for_promotion")
        artifact_for(model)
        previous = active_model(db)
        previous_version = previous.version if previous else None
        db.execute(update(MLModel).values(active=False))
        db.flush()
        model.active = True
        db.commit()
    return {"active": version, "previous": previous_version, "research_only": True}


def predict():
    import pandas as pd

    from .backtest import simulate
    from .training import predict as probabilities

    with Session() as db:
        model = active_model(db)
        if model is None:
            return {"status": "no_active_model", "writes": 0}
        version = model.version
        artifact = artifact_for(model)
        prices = load_prices(db)
        rows = dataset(prices)
        benchmark_day = max(prices[prices.ticker == "VNINDEX"].time)
        latest = rows[rows.time == benchmark_day].copy()
        # Production scaler/imputer never learns from this inference frame.
        latest = latest[latest[FEATURES].notna().all(axis=1)]
        if latest.empty:
            return {"status": "insufficient_data", "writes": 0}
        values = probabilities(artifact, latest)
        background = artifact["background"]
        inserted = 0
        for i, (_, row) in enumerate(latest.iterrows()):
            probability = float(values[i])
            reasons = []
            sample = row.to_frame().T
            # Perturbation explanation, not a causal claim or full SHAP attribution.
            for feature in FEATURES:
                if background.get(feature) is None:
                    continue
                perturbed = sample.copy()
                perturbed[feature] = background[feature]
                delta = probability - float(probabilities(artifact, perturbed)[0])
                reasons.append(
                    {
                        "feature": feature,
                        "value": float(row[feature]),
                        "influence": delta,
                    }
                )
            reasons = sorted(reasons, key=lambda r: abs(r["influence"]), reverse=True)[
                :5
            ]
            liquid = bool(row.adv20 >= 5e9)
            threshold = model.payload["threshold"]
            payload = clean(
                {
                    "probability": probability
                    if model.payload.get("probability_visible")
                    else None,
                    "score": probability * 100,
                    "threshold": threshold,
                    "liquid": liquid,
                    "signal": "buy"
                    if liquid and threshold is not None and probability >= threshold
                    else "wait",
                    "factors": reasons,
                    "close": float(
                        prices[
                            (prices.ticker == row.ticker)
                            & (prices.time == benchmark_day)
                        ].close.iloc[-1]
                    ),
                }
            )
            key = (row.ticker, str(row.time.date()), model.version)
            old = db.get(MLPrediction, key)
            if old is None:
                db.add(
                    MLPrediction(
                        ticker=key[0],
                        session=key[1],
                        version=key[2],
                        created_at=now(),
                        payload=payload,
                    )
                )
                inserted += 1
            # Keep the original prediction for this session/version immutable.
        db.flush()
        saved = list(
            db.scalars(
                select(MLPrediction).where(MLPrediction.version == model.version)
            )
        )
        saved_scores = pd.DataFrame(
            [
                {
                    "ticker": p.ticker,
                    "time": pd.Timestamp(p.session),
                    "probability": p.payload["score"] / 100,
                }
                for p in saved
            ]
        )
        if not saved_scores.empty:
            history_scores = rows.merge(
                saved_scores, on=["ticker", "time"], how="inner"
            )
            simulated = simulate(
                prices,
                history_scores,
                model.payload["threshold"],
                costs=model.payload.get("costs"),
            )
            positions = simulated.get("positions", {})
            for prediction in saved:
                if prediction.session == benchmark_day:
                    prediction.payload = {
                        **prediction.payload,
                        "simulation": positions.get(prediction.ticker),
                    }
        db.commit()
    return {
        "status": "ok",
        "writes": inserted,
        "session": str(benchmark_day),
        "version": version,
    }


def daily():
    collected = sync()
    if collected["failed"]:
        return {"status": "partial_sync", "sync": collected, "prediction": "skipped"}
    from stock_platform.modules.recommendations.service import refresh

    rules = refresh()
    today = datetime.now(VN)
    with Session() as db:
        last = db.scalar(
            select(func.max(DailyPrice.time)).where(DailyPrice.ticker == "VNINDEX")
        )
        previous = db.scalar(
            select(MLRun)
            .where(MLRun.command == "daily", MLRun.status == "ok")
            .order_by(MLRun.started_at.desc())
        )
        last_model = db.scalar(select(MLModel).order_by(MLModel.created_at.desc()))
        trained_this_month = last_model and last_model.created_at[:7] == today.strftime(
            "%Y-%m"
        )
        same_session = previous and previous.payload.get("session") == last
        current = active_model(db)
        predicted = current and db.scalar(
            select(MLPrediction).where(
                MLPrediction.version == current.version, MLPrediction.session == last
            )
        )
    training = None
    if last and not trained_this_month:
        training = train()
    if same_session and (current is None or predicted is not None):
        return {
            "status": "no_new_session",
            "session": last,
            "training": training,
            "rules": rules,
        }
    return {
        "status": "ok",
        "session": last,
        "training": training,
        "prediction": predict(),
        "rules": rules,
    }


def execute(args):
    start = perf_counter()
    with lock(), recorded(args.ml_command) as record:
        if args.ml_command == "sync":
            result = sync(args.full, args.limit)
        elif args.ml_command == "train":
            result = train()
        elif args.ml_command == "predict":
            result = predict()
        elif args.ml_command == "daily":
            result = daily()
        elif args.ml_command == "rules":
            from stock_platform.modules.recommendations.service import refresh

            result = refresh(args.ticker)
        elif args.ml_command == "promote":
            result = promote(args.version)
        else:
            with Session() as db:
                model = db.get(MLModel, args.version)
                if model is None:
                    raise ValueError("model_not_found")
                result = {"version": model.version, "evaluation": model.payload}
        record.update(clean(result))
        record["seconds"] = round(perf_counter() - start, 2)
        progress(
            "ml_job_finished",
            command=args.ml_command,
            **{k: v for k, v in record.items() if k != "evaluation"},
        )
        if args.ml_command == "evaluate":
            safe = {k: v for k, v in record.items()}
            safe["evaluation"] = {
                k: v
                for k, v in result["evaluation"].items()
                if k not in ("artifact", "artifact_hash")
            }
            print(json.dumps(safe, ensure_ascii=True))
    return 1 if result.get("failed") or result.get("status") == "partial_sync" else 0
