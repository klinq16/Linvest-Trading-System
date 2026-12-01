"""Causal daily features and labels aligned to a common exchange calendar."""

import numpy as np
import pandas as pd
from stock_platform.core.settings import settings

FEATURES = [
    "price_ema29",
    "price_ema50",
    "ema_spread",
    "ema_slope5",
    "rsi14",
    "macd_pct",
    "macd_signal_pct",
    "ret5",
    "ret10",
    "ret20",
    "ret60",
    "atr_pct",
    "volatility20",
    "drawdown60",
    "volume_ratio",
    "adv20",
    "market_ret20",
    "market_ema50",
    "relative_ret20",
]
HORIZON = 20
# A stock's indicators are computed on its own trading sessions. Short absences
# (suspension, no prints) do not restart EMA/RSI/ATR warm-up; longer ones do.
MAX_GAP_SESSIONS = 5
DEFAULT_COSTS = {
    "fee": settings.ml_fee_rate,
    "tax": settings.ml_sell_tax,
    "slippage": settings.ml_slippage,
}


def ema(series, period):
    # SMA seed matches the existing technical panel. Restart after missing data.
    result = pd.Series(np.nan, index=series.index)
    current, count, total = None, 0, 0.0
    for i, value in enumerate(series):
        if not np.isfinite(value):
            current, count, total = None, 0, 0.0
            continue
        if current is None:
            count += 1
            total += value
            if count == period:
                current = total / period
        else:
            current += 2 / (period + 1) * (value - current)
        if current is not None:
            result.iloc[i] = current
    return result


def wilder(series, period=14):
    result = pd.Series(np.nan, index=series.index)
    current = None
    for i in range(len(series)):
        value = series.iloc[i]
        if not np.isfinite(value):
            current = None
        elif current is not None:
            current = ((period - 1) * current + value) / period
            result.iloc[i] = current
        elif i >= period - 1 and series.iloc[i - period + 1 : i + 1].notna().all():
            current = series.iloc[i - period + 1 : i + 1].mean()
            result.iloc[i] = current
    return result


def valid_bar(bar):
    try:
        o, h, lo, c, v = [
            float(bar[k]) for k in ("open", "high", "low", "close", "volume")
        ]
        return (
            all(np.isfinite(x) and x > 0 for x in (o, h, lo, c))
            and np.isfinite(v)
            and v >= 0
            and h >= max(o, lo, c)
            and lo <= min(o, h, c)
        )
    except (KeyError, TypeError, ValueError):
        return False


def net_return(entry, exit, costs=None):
    costs = costs or DEFAULT_COSTS
    return (
        exit
        * (1 - costs["slippage"])
        * (1 - costs["fee"] - costs["tax"])
        / (entry * (1 + costs["slippage"]) * (1 + costs["fee"]))
        - 1
    )


def _session_features(f):
    """Indicators over consecutive own sessions; no rows are invented."""
    c, v = f["close"], f["volume"]
    e29, e50 = ema(c, 29), ema(c, 50)
    out = pd.DataFrame(index=f.index)
    out["price_ema29"], out["price_ema50"] = c / e29 - 1, c / e50 - 1
    out["ema_spread"], out["ema_slope5"] = e29 / e50 - 1, e29 / e29.shift(5) - 1
    delta = c.diff()
    gain, loss = wilder(delta.clip(lower=0)), wilder(-delta.clip(upper=0))
    out["rsi14"] = (
        (100 - 100 / (1 + gain / loss))
        .where(loss != 0, 100)
        .where((gain != 0) | (loss != 0), 50)
    )
    macd = ema(c, 12) - ema(c, 26)
    out["macd_pct"], out["macd_signal_pct"] = macd / c, ema(macd, 9) / c
    for n in (5, 10, 20, 60):
        out[f"ret{n}"] = c / c.shift(n) - 1
    tr = pd.concat(
        [f.high - f.low, (f.high - c.shift()).abs(), (f.low - c.shift()).abs()],
        axis=1,
    ).max(axis=1)
    out["atr_pct"] = wilder(tr) / c
    out["volatility20"] = c.pct_change(fill_method=None).rolling(20).std()
    out["drawdown60"] = c / c.rolling(60).max() - 1
    out["volume_ratio"] = v / v.shift(1).rolling(20).mean().replace(0, np.nan)
    out["adv20"] = (c * v).rolling(20).mean()
    return out


def feature_frame(frame, calendar):
    f = frame.set_index("time").reindex(calendar)
    present = f["close"].notna().to_numpy()
    position = np.arange(len(calendar))[present]
    own = f[present]
    if own.empty:
        out = _session_features(f.iloc[:0]).reindex(calendar)
        out["warm"] = False
        return out
    # Calendar sessions skipped before each own session; a long gap starts a segment.
    skipped = np.diff(position, prepend=position[0]) - 1
    segment = np.cumsum(skipped > MAX_GAP_SESSIONS)
    parts = [_session_features(rows) for _, rows in own.groupby(segment, sort=False)]
    out = pd.concat(parts).reindex(calendar)
    out["warm"] = (pd.Series(present, index=calendar).cumsum() >= 200) & present
    return out.replace([np.inf, -np.inf], np.nan)


def dataset(prices):
    """Retain unlabeled rows for inference; label_end is used for purging folds."""
    prices = prices.copy()
    prices["time"] = pd.to_datetime(prices.time)
    prices = prices.sort_values(["ticker", "time"]).drop_duplicates(["ticker", "time"])
    index = prices[prices.ticker == "VNINDEX"]
    if index.empty:
        raise ValueError("missing_benchmark")
    calendar = pd.DatetimeIndex(index.time)
    market = feature_frame(index, calendar)
    parts = []
    for ticker, rows in prices[prices.ticker != "VNINDEX"].groupby("ticker"):
        f = feature_frame(rows, calendar)
        aligned = rows.set_index("time").reindex(calendar)
        f["market_ret20"], f["market_ema50"] = market.ret20, market.price_ema50
        f["relative_ret20"] = f.ret20 - f.market_ret20
        f["ticker"], f["time"] = ticker, calendar
        f["entry_time"] = pd.Series(calendar, index=calendar).shift(-1)
        f["label_end"] = pd.Series(calendar, index=calendar).shift(-HORIZON - 1)
        f["forward_return"] = net_return(
            aligned.open.shift(-1), aligned.open.shift(-HORIZON - 1)
        )
        # A suspension/missing session inside the label window is not a clean label.
        complete = (
            aligned.close.notna().iloc[::-1].rolling(HORIZON + 2).sum().iloc[::-1]
            == HORIZON + 2
        )
        f["forward_return"] = f.forward_return.where(complete)
        f["label"] = (
            (f.forward_return > 0).astype(float).where(f.forward_return.notna())
        )
        parts.append(f[f.warm & aligned.close.notna()])
    return (
        pd.concat(parts, ignore_index=True).replace([np.inf, -np.inf], np.nan)
        if parts
        else pd.DataFrame()
    )


def split_before(rows, cutoff):
    """Purge by label end date, not row counts in a multi-symbol panel."""
    return rows[(rows.time < cutoff) & (rows.label_end < cutoff) & rows.label.notna()]
