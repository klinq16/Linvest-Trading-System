"""Shared live/backtest rule definitions; no future data or model scores."""

import math

VERSION = "trend-ema29-50-v1"


def finite(value):
    return isinstance(value, (float, int)) and math.isfinite(value)


def entry_checks(row):
    definitions = [
        ("price_ema29", "Giá đóng cửa trên EMA29", lambda x: x > 0),
        ("ema_spread", "EMA29 trên EMA50", lambda x: x > 0),
        ("macd_gap", "MACD trên đường tín hiệu", lambda x: x > 0),
        ("rsi14", "RSI14 từ 50 đến 70", lambda x: 50 <= x <= 70),
        ("volume_ratio", "Khối lượng trên trung bình 20 phiên trước", lambda x: x > 1),
        ("market_ema50", "VN-Index trên EMA50", lambda x: x > 0),
        ("adv20", "GTGD trung bình 20 phiên từ 5 tỷ đồng", lambda x: x >= 5e9),
    ]
    return [
        {
            "key": key,
            "label": label,
            "value": row.get(key),
            "passed": bool(test(row[key])) if finite(row.get(key)) else None,
        }
        for key, label, test in definitions
    ]


def qualified(row):
    return all(check["passed"] is True for check in entry_checks(row))


def exits(close, ema50, stop, held):
    reasons = []
    if close <= ema50:
        reasons.append("Giá đóng cửa xuống dưới hoặc bằng EMA50.")
    if close <= stop:
        reasons.append("Giá đóng cửa chạm mức dừng lỗ ban đầu 2 ATR14.")
    if held >= 20:
        reasons.append("Đã đủ 20 phiên nắm giữ.")
    return reasons
