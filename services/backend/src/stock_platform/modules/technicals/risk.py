"""Price-based risk for a single stock: how much it swings, how deep it fell, how
easily it trades. Descriptive statistics from daily closes, not a forecast.

Levels use fixed, published Linvest conventions so a beginner can read them; they
are not statistical tests and they are stated next to every number.
"""

import math
from statistics import mean, pstdev

SESSIONS_PER_YEAR = 250
WINDOWS = {"1y": 250, "3y": 750}
# Plain-language bands (annualised volatility, max drawdown, 20-session value).
VOLATILITY_BANDS = (0.25, 0.45)
# For "lower is riskier" metrics the bands run from safe to risky (descending).
DRAWDOWN_BANDS = (-0.20, -0.40)
LIQUIDITY_BANDS = (10e9, 1e9)
RULE_LIQUIDITY = 5e9  # same floor as the technical rule backtest
METHOD = (
    "Tính từ giá đóng cửa ngày SSI. Độ biến động = độ lệch chuẩn lợi suất ngày × √250. "
    "Sụt giảm lớn nhất = mức giảm sâu nhất từ đỉnh trước đó trong kỳ. "
    "Thanh khoản = trung bình giá trị khớp (giá đóng cửa × khối lượng khớp) 20 phiên. "
    "Beta = hiệp phương sai lợi suất tuần với VN-Index / phương sai VN-Index (~2 năm). "
    "Ngưỡng thấp/trung bình/cao là quy ước cố định của Linvest, không phải kiểm định thống kê."
)


def vn_number(value, digits=1):
    """1234.5 -> '1.234,5' (Vietnamese separators)."""
    text = f"{value:,.{digits}f}"
    return text.replace(",", "_").replace(".", ",").replace("_", ".")


def vn_date(iso):
    """'2026-01-29' -> '29/01/2026'; other values are returned unchanged."""
    parts = str(iso or "").split("-")
    return "/".join(reversed(parts)) if len(parts) == 3 else str(iso)


def _closes(bars):
    ordered = sorted(bars, key=lambda b: b["time"])
    return [
        (b["time"], float(b["close"]))
        for b in ordered
        if isinstance(b.get("close"), (int, float))
        and math.isfinite(b["close"])
        and b["close"] > 0
    ]


def volatility(closes, sessions):
    values = [c for _, c in closes][-(sessions + 1) :]
    if len(values) < min(sessions, 60) + 1:
        return None
    returns = [b / a - 1 for a, b in zip(values, values[1:])]
    return pstdev(returns) * math.sqrt(SESSIONS_PER_YEAR)


def max_drawdown(closes, sessions):
    window = closes[-sessions:]
    if len(window) < min(sessions, 60):
        return None
    peak, worst, worst_at, peak_at, from_at = window[0][1], 0.0, None, window[0][0], None
    for time, close in window:
        if close > peak:
            peak, peak_at = close, time
        drop = close / peak - 1
        if drop < worst:
            worst, worst_at, from_at = drop, time, peak_at
    return {"value": worst, "peak": from_at, "trough": worst_at}


PERIODS = {"1T": 21, "3T": 63, "6T": 126, "1N": 250}


def period_returns(closes, bench):
    """Price change over the last N sessions for the stock and VN-Index.

    Uses each series' own sessions; None when the history is shorter than N.
    """
    out = {}
    for key, n in PERIODS.items():
        own = closes[-1][1] / closes[-n - 1][1] - 1 if len(closes) > n else None
        ref = bench[-1][1] / bench[-n - 1][1] - 1 if len(bench) > n else None
        out[key] = {"stock": own, "benchmark": ref}
    return out


def liquidity(bars, sessions=20):
    recent = sorted(bars, key=lambda b: b["time"])[-sessions:]
    values = [
        b["close"] * b["volume"]
        for b in recent
        if isinstance(b.get("volume"), (int, float)) and math.isfinite(b["volume"])
        and isinstance(b.get("close"), (int, float))
    ]
    return mean(values) if len(values) == sessions else None


def weekly_beta(stock, bench, weeks=104):
    import pandas as pd

    from stock_platform.modules.fundamental.data.prices import beta

    def frame(rows):
        return pd.DataFrame(
            {"time": pd.to_datetime([t for t, _ in rows]), "close": [c for _, c in rows]}
        )

    if not stock or not bench:
        return None
    return beta(frame(stock), frame(bench), weeks)


def level(value, bands, higher_is_riskier=True):
    if value is None:
        return None
    low, high = bands
    if higher_is_riskier:
        return "low" if value < low else "medium" if value < high else "high"
    return "low" if value > low else "medium" if value > high else "high"


def risk_metrics(bars, benchmark_bars=(), flags=()):
    closes, bench = _closes(bars), _closes(benchmark_bars)
    if len(closes) < 61:
        return {
            "state": "insufficient",
            "count": len(closes),
            "as_of": closes[-1][0] if closes else None,
            "note": "Cần ít nhất 61 phiên giá để tính rủi ro.",
            "method": METHOD,
        }
    windows = {}
    for key, sessions in WINDOWS.items():
        if len(closes) < sessions and key != "1y":
            continue
        vol = volatility(closes, sessions)
        dd = max_drawdown(closes, sessions)
        windows[key] = {
            "sessions": min(sessions, len(closes)),
            "volatility": vol,
            "volatility_level": level(vol, VOLATILITY_BANDS),
            "max_drawdown": dd,
            "drawdown_level": level(dd and dd["value"], DRAWDOWN_BANDS, False),
            "benchmark_volatility": volatility(bench, sessions) if bench else None,
            "benchmark_drawdown": max_drawdown(bench, sessions) if bench else None,
        }
    value = liquidity(bars)
    b = weekly_beta(closes, bench)
    observations = []
    one = windows.get("1y", {})
    if one.get("volatility") is not None:
        ref = one.get("benchmark_volatility")
        ratio = f", gấp {vn_number(one['volatility'] / ref)} lần VN-Index" if ref else ""
        observations.append(
            f"Giá dao động khoảng {vn_number(one['volatility'] * 100, 0)}%/năm{ratio}."
        )
    if one.get("max_drawdown"):
        dd = one["max_drawdown"]
        observations.append(
            f"Trong {one['sessions']} phiên gần nhất, giá từng giảm {vn_number(abs(dd['value']) * 100, 0)}% "
            f"từ đỉnh {vn_date(dd['peak'])} xuống đáy {vn_date(dd['trough'])}."
        )
    if value is not None:
        observations.append(
            f"Giá trị khớp trung bình 20 phiên khoảng {vn_number(value / 1e9)} tỷ đồng/phiên"
            + (
                "; dưới mức 5 tỷ mà quy tắc backtest dùng làm ngưỡng thanh khoản."
                if value < RULE_LIQUIDITY
                else "."
            )
        )
    if b is not None:
        observations.append(
            f"Beta {vn_number(b, 2)}: khi VN-Index biến động 1%, giá mã này thường biến động khoảng {vn_number(abs(b), 2)}%"
            + (" cùng chiều." if b >= 0 else " ngược chiều.")
        )
    if flags:
        observations.append(
            "Có phiên biến động vượt biên độ sàn, nghi giá chưa điều chỉnh chia tách/cổ phiếu thưởng; "
            "sụt giảm và độ biến động có thể bị phóng đại."
        )
    return {
        "state": "ready",
        "count": len(closes),
        "as_of": closes[-1][0],
        "windows": windows,
        "liquidity": {
            "value": value,
            "level": level(value, LIQUIDITY_BANDS, False),
            "rule_threshold": RULE_LIQUIDITY,
        },
        "beta": b,
        "returns": period_returns(closes, bench),
        "adjustment_flags": [{"session": d, "move": m} for d, m in flags][:10],
        "observations": observations,
        "method": METHOD,
    }


def market_context(index_bars, summary=None):
    """VN-Index trend and breadth for the session; descriptive only."""
    closes = [c for _, c in _closes(index_bars)]
    context = {"above_ema50": None, "ema50": None, "close": closes[-1] if closes else None}
    if len(closes) >= 50:
        alpha, current = 2 / 51, mean(closes[:50])
        for value in closes[50:]:
            current = alpha * value + (1 - alpha) * current
        context.update(ema50=current, above_ema50=closes[-1] > current)
    if summary:
        up, down = summary.get("advances"), summary.get("declines")
        context.update(
            advances=up,
            declines=down,
            unchanged=summary.get("unchanged"),
            breadth=(up / (up + down)) if up is not None and down and up + down else None,
            as_of=summary.get("as_of"),
        )
    return context


STORED_SOURCE = "SSI FastConnect · nến ngày đã lưu"


def stored_bars(db, ticker, sessions=800, max_age_days=5):
    """Recent daily bars already collected by the research job, or None.

    The research sync keeps ~6 years of SSI bars per ticker; reading them avoids
    ~25 SSI calls per page view. Returns None when the store is missing, too
    short for a 1-year window, or older than ``max_age_days`` calendar days.
    """
    from datetime import date

    from sqlalchemy import select

    from stock_platform.persistence.models import DailyPrice

    rows = db.execute(
        select(
            DailyPrice.time,
            DailyPrice.open,
            DailyPrice.high,
            DailyPrice.low,
            DailyPrice.close,
            DailyPrice.volume,
        )
        .where(DailyPrice.ticker == ticker)
        .order_by(DailyPrice.time.desc())
        .limit(sessions)
    ).all()
    if len(rows) < WINDOWS["1y"] + 1:
        return None
    latest = date.fromisoformat(rows[0].time)
    if (date.today() - latest).days > max_age_days:
        return None
    return [
        {"time": r.time, "open": r.open, "high": r.high, "low": r.low,
         "close": r.close, "volume": r.volume}
        for r in reversed(rows)
    ]


def stock_risk(bars, benchmark_bars, exchange=None):
    """Risk metrics plus band-violation flags from the same SSI bars."""
    flags = []
    if bars and benchmark_bars:
        import pandas as pd

        from stock_platform.modules.recommendations.market_data import (
            suspected_adjustments,
        )

        prices = pd.DataFrame(
            {"time": [b["time"] for b in bars], "close": [b["close"] for b in bars]}
        )
        calendar = pd.DatetimeIndex(
            sorted(pd.to_datetime([b["time"] for b in benchmark_bars]))
        )
        flags = suspected_adjustments(prices, exchange, calendar)
    return risk_metrics(bars, benchmark_bars, flags)
