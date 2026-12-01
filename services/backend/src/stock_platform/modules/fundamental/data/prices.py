from __future__ import annotations

import pandas as pd


def beta(stock: pd.DataFrame, bench: pd.DataFrame, weeks: int = 104) -> float | None:
    """Beta theo loi suat TUAN (giam nhieu so voi loi suat ngay) trong ~2 nam."""
    if stock is None or bench is None or stock.empty or bench.empty:
        return None
    s = (
        stock.set_index("time")["close"]
        .astype(float)
        .resample("W-FRI")
        .last()
        .pct_change(fill_method=None)
    )
    b = (
        bench.set_index("time")["close"]
        .astype(float)
        .resample("W-FRI")
        .last()
        .pct_change(fill_method=None)
    )
    both = pd.concat({"s": s, "b": b}, axis=1).dropna().tail(weeks)
    if len(both) < 26 or both["b"].var() == 0:
        return None
    return float(both["s"].cov(both["b"]) / both["b"].var())
