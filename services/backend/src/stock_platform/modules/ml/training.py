"""Date-grouped walk-forward evaluation and separately refitted serving artifact."""

import hashlib
import importlib.metadata
import json
from pathlib import Path

import numpy as np
import pandas as pd

from .backtest import performance, simulate
from .features import DEFAULT_COSTS, FEATURES, dataset, split_before
from .store import DISCLAIMER, ROOT, clean, now, progress

SEED = 20261130


def fit(rows, family, boundary):
    from sklearn.impute import SimpleImputer
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    # Last three months of the training window calibrate a separately fitted model.
    cal_start = boundary - pd.DateOffset(months=3)
    core = split_before(rows, cal_start)
    calibration = rows[
        (rows.time >= cal_start) & (rows.label_end < boundary) & rows.label.notna()
    ]
    if (
        len(core) < 200
        or len(calibration) < 100
        or core.label.nunique() < 2
        or calibration.label.nunique() < 2
    ):
        raise ValueError("insufficient_training_classes")
    preprocessor = None
    if family == "logistic":
        model = make_pipeline(
            SimpleImputer(strategy="median", add_indicator=True),
            StandardScaler(),
            LogisticRegression(C=1.0, max_iter=1000, random_state=SEED),
        )
    else:
        from catboost import CatBoostClassifier

        preprocessor = SimpleImputer(strategy="median", add_indicator=True)
        model = CatBoostClassifier(
            iterations=250,
            depth=4,
            learning_rate=0.04,
            random_seed=SEED,
            thread_count=2,
            verbose=False,
            allow_writing_files=False,
        )
    x = (
        preprocessor.fit_transform(core[FEATURES])
        if preprocessor is not None
        else core[FEATURES]
    )
    model.fit(x, core.label.astype(int))
    x_cal = (
        preprocessor.transform(calibration[FEATURES])
        if preprocessor is not None
        else calibration[FEATURES]
    )
    probabilities = np.clip(model.predict_proba(x_cal)[:, 1], 1e-6, 1 - 1e-6)
    calibrator = LogisticRegression(C=1.0, random_state=SEED)
    calibrator.fit(
        np.log(probabilities / (1 - probabilities)).reshape(-1, 1),
        calibration.label.astype(int),
    )
    return {
        "model": model,
        "preprocessor": preprocessor,
        "calibrator": calibrator,
        "family": family,
        "background": clean(core[FEATURES].median().to_dict()),
    }


def predict(artifact, rows):
    x = (
        artifact["preprocessor"].transform(rows[FEATURES])
        if artifact.get("preprocessor") is not None
        else rows[FEATURES]
    )
    probabilities = np.clip(artifact["model"].predict_proba(x)[:, 1], 1e-6, 1 - 1e-6)
    return artifact["calibrator"].predict_proba(
        np.log(probabilities / (1 - probabilities)).reshape(-1, 1)
    )[:, 1]


def probability_metrics(rows):
    from sklearn.metrics import brier_score_loss, roc_auc_score

    y, p = rows.label.astype(int), rows.probability
    bins = []
    for lo in np.arange(0, 1, 0.1):
        group = rows[(p >= lo) & (p < lo + 0.1 if lo < 0.9 else p <= 1)]
        if len(group):
            bins.append(
                {
                    "count": len(group),
                    "prediction": float(group.probability.mean()),
                    "observed": float(group.label.mean()),
                }
            )
    ece = sum(b["count"] * abs(b["prediction"] - b["observed"]) for b in bins) / len(
        rows
    )
    return {
        "brier": float(brier_score_loss(y, p)),
        "baseline_brier": float(np.mean((y - rows.baseline) ** 2)),
        "auc": float(roc_auc_score(y, p)) if y.nunique() == 2 else None,
        "calibration_error": ece,
        "samples": len(rows),
        "bins": bins,
    }


def coverage(prices):
    p = prices.copy()
    p["time"] = pd.to_datetime(p.time)
    benchmark = p[p.ticker == "VNINDEX"]
    if benchmark.empty:
        return {"ready": False, "reason": "missing_benchmark", "banks": 0}
    end = benchmark.time.max()
    start = end - pd.DateOffset(years=4)
    groups = p[p.ticker != "VNINDEX"].groupby("ticker")
    eligible = [
        name
        for name, g in groups
        if g.time.min() <= start and g.time.max() == end and len(g) >= 850
    ]
    return {
        "ready": len(eligible) >= 10 and benchmark.time.min() <= start,
        "banks": len(eligible),
        "eligible": eligible,
        "as_of": str(end.date()),
        "benchmark_start": str(benchmark.time.min().date()),
        "basis": "unverified",
    }


def train(prices, version):
    import joblib

    cov = coverage(prices)
    if not cov["ready"]:
        return {
            "status": "insufficient_data",
            "coverage": cov,
            "serving_ready": False,
            "disclaimer": DISCLAIMER,
        }
    prices = prices[prices.ticker.isin(cov["eligible"] + ["VNINDEX"])].copy()
    folder = ROOT / "models" / version
    folder.mkdir(parents=True, exist_ok=False)
    prices = prices.sort_values(["ticker", "time"])
    prices.to_parquet(folder / "prices.parquet", index=False)
    snapshot_hash = hashlib.sha256((folder / "prices.parquet").read_bytes()).hexdigest()
    source_folder = folder / "source"
    source_folder.mkdir()
    code_hashes = {}
    for name in ("features.py", "training.py", "backtest.py"):
        content = (Path(__file__).parent / name).read_bytes()
        (source_folder / name).write_bytes(content)
        code_hashes[name] = hashlib.sha256(content).hexdigest()
    rows = dataset(prices)
    labeled = rows[rows.label.notna()].copy()
    # Holdout is 12 months of *mature* labels, not the final unlabeled month.
    mature_end = labeled.time.max() + pd.Timedelta(days=1)
    test_start = mature_end - pd.DateOffset(months=12)
    development = split_before(labeled, test_start)
    test = labeled[labeled.time >= test_start].copy()
    folds, scored = [], {family: [] for family in ("logistic", "catboost")}
    boundary = development.time.min() + pd.DateOffset(months=24)
    while boundary < test_start:
        end = min(boundary + pd.DateOffset(months=6), test_start)
        training = split_before(development, boundary)
        training = training[training.time >= boundary - pd.DateOffset(months=24)]
        validation = development[
            (development.time >= boundary)
            & (development.time < end)
            & (development.label_end < end)
        ].copy()
        if len(validation) >= 100:
            for family, parts in scored.items():
                artifact = fit(training, family, boundary)
                part = validation.copy()
                part["probability"] = predict(artifact, part)
                part["baseline"] = float(training.label.mean())
                parts.append(part)
                folds.append(
                    {
                        "family": family,
                        "start": str(boundary.date()),
                        "end": str(end.date()),
                        **probability_metrics(part),
                    }
                )
                progress(
                    "ml_fold",
                    family=family,
                    start=str(boundary.date()),
                    samples=len(part),
                )
        boundary = end
    if not all(scored.values()):
        return {
            "status": "insufficient_validation",
            "coverage": cov,
            "serving_ready": False,
            "disclaimer": DISCLAIMER,
        }
    combined = {family: pd.concat(parts) for family, parts in scored.items()}
    metrics = {family: probability_metrics(part) for family, part in combined.items()}
    winner = min(metrics, key=lambda f: (metrics[f]["brier"], f != "logistic"))
    threshold_results = []
    for threshold in (0.55, 0.60, 0.65):
        simulation = simulate(prices, combined[winner], threshold)
        threshold_results.append(
            {
                "threshold": threshold,
                **{k: simulation[k] for k in ("sharpe", "trades", "return")},
            }
        )
    usable = [r for r in threshold_results if r["trades"] >= 30]
    threshold = (
        max(usable, key=lambda r: (r["sharpe"], r["threshold"]))["threshold"]
        if usable
        else None
    )
    evaluation_artifact = fit(development, winner, test_start)
    test["probability"] = predict(evaluation_artifact, test)
    test["baseline"] = float(development.label.mean())
    evaluation = probability_metrics(test)
    tests = {}
    for name, mode, costs in (
        ("model", "model", DEFAULT_COSTS),
        ("buy_hold", "hold", DEFAULT_COSTS),
        ("rule", "rule", DEFAULT_COSTS),
        ("double_cost", "model", {k: v * 2 for k, v in DEFAULT_COSTS.items()}),
    ):
        tests[name] = simulate(prices, test, threshold or 1.01, costs, mode)
    benchmark = prices.copy()
    benchmark["time"] = pd.to_datetime(benchmark.time)
    benchmark = benchmark[
        (benchmark.ticker == "VNINDEX")
        & (benchmark.time >= test.time.min())
        & (benchmark.time <= test.time.max())
    ]
    tests["vnindex"] = {
        **performance(benchmark.close),
        "equity": [
            {
                "time": str(r.time.date()),
                "value": float(r.close / benchmark.close.iloc[0] * 1e9),
            }
            for r in benchmark.itertuples()
        ],
    }
    # Refit the same frozen recipe on all mature labels for future predictions only.
    serving = fit(labeled, winner, rows.time.max() + pd.Timedelta(days=1))
    serving.update(threshold=threshold, features=FEATURES, snapshot_hash=snapshot_hash)
    joblib.dump(serving, folder / "serving.joblib")
    joblib.dump(evaluation_artifact, folder / "evaluation.joblib")
    test.to_parquet(folder / "holdout_predictions.parquet", index=False)
    good_probability = (
        metrics[winner]["brier"] < metrics[winner]["baseline_brier"]
        and metrics[winner]["calibration_error"] <= 0.10
    )
    payload = clean(
        {
            "status": "evaluated",
            "coverage": cov,
            "family": winner,
            "features": FEATURES,
            "seed": SEED,
            "costs": DEFAULT_COSTS,
            "horizon": 20,
            "threshold": threshold,
            "serving_ready": bool(usable) and good_probability,
            "probability_visible": good_probability,
            "artifact": str(folder / "serving.joblib"),
            "artifact_hash": hashlib.sha256(
                (folder / "serving.joblib").read_bytes()
            ).hexdigest(),
            "snapshot_hash": snapshot_hash,
            "code_hashes": code_hashes,
            "test_start": str(test_start.date()),
            "test_end": str(test.time.max().date()),
            "validation": metrics,
            "folds": folds,
            "threshold_trials": threshold_results,
            "evaluation": evaluation,
            "backtests": tests,
            "disclaimer": DISCLAIMER,
            "created_at": now(),
            "versions": {
                name: importlib.metadata.version(name)
                for name in ("scikit-learn", "catboost", "numpy", "pandas", "joblib")
            },
            "recipe": {
                "logistic": {"C": 1, "max_iter": 1000},
                "catboost": {"iterations": 250, "depth": 4, "learning_rate": 0.04},
                "calibration": "sigmoid; last 3 training months; purged",
            },
        }
    )
    (folder / "evaluation.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf8"
    )
    return payload
