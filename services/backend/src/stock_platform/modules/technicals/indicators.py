"""Deterministic daily indicators; descriptive observations, not investment ratings."""

import math
from statistics import mean, pstdev


def ema(values: list[float], period: int) -> list[float | None]:
    result = [None] * len(values)
    if len(values) < period:
        return result
    current = mean(values[:period])
    result[period - 1] = current
    alpha = 2 / (period + 1)
    for i in range(period, len(values)):
        current = alpha * values[i] + (1 - alpha) * current
        result[i] = current
    return result


def rsi(values: list[float], period: int = 14) -> float | None:
    if len(values) <= period:
        return None
    moves = [b - a for a, b in zip(values, values[1:])]
    gain = mean([max(v, 0) for v in moves[:period]])
    loss = mean([max(-v, 0) for v in moves[:period]])
    for move in moves[period:]:
        gain = (gain * (period - 1) + max(move, 0)) / period
        loss = (loss * (period - 1) + max(-move, 0)) / period
    if gain == loss == 0:
        return 50.0
    return 100.0 if loss == 0 else 100 - 100 / (1 + gain / loss)


def atr(bars: list[dict], period: int = 14) -> float | None:
    if len(bars) < period or any(
        b.get("high") is None or b.get("low") is None for b in bars
    ):
        return None
    ranges = []
    for i, b in enumerate(bars):
        high, low = b["high"], b["low"]
        if high < low:
            return None
        ranges.append(
            max(
                high - low,
                abs(high - bars[i - 1]["close"]),
                abs(low - bars[i - 1]["close"]),
            )
            if i
            else high - low
        )
    value = mean(ranges[:period])
    for tr in ranges[period:]:
        value = ((period - 1) * value + tr) / period
    return value


def analyze_bars(bars: list[dict]) -> dict:
    ordered = sorted(bars, key=lambda b: b["time"])
    if len({b["time"] for b in ordered}) != len(ordered):
        raise ValueError("Duplicate sessions in technical input")
    if any(
        not isinstance(b.get("close"), (int, float))
        or not math.isfinite(b["close"])
        or b["close"] <= 0
        for b in ordered
    ):
        raise ValueError("Technical input requires positive finite closes")
    if not ordered:
        return {
            "count": 0,
            "as_of": None,
            "metrics": {},
            "observations": ["Chưa có lịch sử giá để tính chỉ báo."],
        }
    closes = [b["close"] for b in ordered]
    e12, e26 = ema(closes, 12), ema(closes, 26)
    macds = [a - b for a, b in zip(e12, e26) if a is not None and b is not None]
    signal = ema(macds, 9)[-1] if macds else None
    metrics = {
        f"sma{n}": mean(closes[-n:]) if len(closes) >= n else None
        for n in (20, 50, 200)
    }
    metrics.update(
        {
            "close": closes[-1],
            "rsi14": rsi(closes),
            "macd": macds[-1] if macds else None,
            "macd_signal": signal,
            "macd_histogram": macds[-1] - signal if signal is not None else None,
            "atr14": atr(ordered),
            "bb_middle": mean(closes[-20:]) if len(closes) >= 20 else None,
            "bb_upper": mean(closes[-20:]) + 2 * pstdev(closes[-20:])
            if len(closes) >= 20
            else None,
            "bb_lower": mean(closes[-20:]) - 2 * pstdev(closes[-20:])
            if len(closes) >= 20
            else None,
        }
    )
    volumes = [b.get("volume") for b in ordered[-20:]]
    avg_volume = (
        mean(volumes)
        if len(volumes) == 20
        and all(
            isinstance(v, (int, float)) and math.isfinite(v) and v >= 0 for v in volumes
        )
        else None
    )
    metrics["volume_avg20"] = avg_volume
    metrics["volume_ratio"] = (
        ordered[-1].get("volume", 0) / avg_volume
        if avg_volume and ordered[-1].get("volume") is not None
        else None
    )
    observations = []
    if metrics["rsi14"] is not None:
        value = metrics["rsi14"]
        state = (
            "vùng trên 70 (quá mua theo ngưỡng quy ước)"
            if value > 70
            else "vùng dưới 30 (quá bán theo ngưỡng quy ước)"
            if value < 30
            else "vùng 30–70"
        )
        observations.append(f"RSI14 {value:.1f}: {state}.")
    if signal is not None:
        observations.append(
            "MACD đang "
            + ("trên" if macds[-1] > signal else "dưới hoặc bằng")
            + " đường tín hiệu; không tự suy ra khuyến nghị đầu tư."
        )
    if metrics["sma50"] is not None:
        observations.append(
            "Giá đóng cửa đang "
            + ("trên" if closes[-1] > metrics["sma50"] else "dưới hoặc bằng")
            + " SMA50."
        )
    return {
        "count": len(ordered),
        "as_of": ordered[-1]["time"],
        "metrics": metrics,
        "observations": observations,
        "methodology": "Nến ngày SSI. SMA, EMA seed bằng SMA; RSI14/ATR14 Wilder; Bollinger20 ±2 độ lệch chuẩn tổng thể. Chỉ báo mô tả, không phải backtest hay lệnh mua/bán.",
    }


def normalize_comparison(stock: list[dict], benchmark: list[dict]) -> list[dict]:
    a, b = (
        {x["time"]: x["close"] for x in stock},
        {x["time"]: x["close"] for x in benchmark},
    )
    dates = sorted(a.keys() & b.keys())
    if not dates or a[dates[0]] <= 0 or b[dates[0]] <= 0:
        return []
    return [
        {
            "time": d,
            "stock": a[d] / a[dates[0]] * 100,
            "benchmark": b[d] / b[dates[0]] * 100,
        }
        for d in dates
    ]
