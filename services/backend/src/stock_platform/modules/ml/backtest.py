"""Opening-price simulator. Execution never reads that day's closing/high/low."""

import math

import numpy as np
import pandas as pd
from stock_platform.modules.recommendations.logic import exits

from .features import DEFAULT_COSTS, HORIZON


def performance(equity):
    series = pd.Series(equity, dtype=float)
    if len(series) < 2:
        return {"return": 0.0, "cagr": 0.0, "sharpe": 0.0, "max_drawdown": 0.0}
    daily = series.pct_change().dropna()
    daily = daily.mask(daily.abs() < 1e-12, 0.0)
    total = series.iloc[-1] / series.iloc[0] - 1
    if abs(total) < 1e-12:
        total = 0.0
    return {
        "return": float(total),
        "cagr": float((1 + total) ** (252 / (len(series) - 1)) - 1),
        "sharpe": float(daily.mean() / daily.std() * np.sqrt(252))
        if daily.std() > 1e-12
        else 0.0,
        "max_drawdown": float((series / series.cummax() - 1).min()),
    }


def simulate(prices, scores, threshold=0.6, costs=None, mode="model", capital=1e9):
    costs = costs or DEFAULT_COSTS
    p = prices.copy()
    p["time"] = pd.to_datetime(p.time)
    dates = sorted(pd.to_datetime(scores.time.unique()))
    if not dates:
        return {
            **performance([]),
            "trades": 0,
            "win_rate": None,
            "equity": [],
            "orders": [],
        }
    calendar = pd.DatetimeIndex(sorted(p[p.ticker == "VNINDEX"].time.unique()))
    calendar = calendar[(calendar >= dates[0]) & (calendar <= dates[-1])]
    names = sorted(scores.ticker.unique())
    by_bar = {(r.ticker, r.time): r for r in p.itertuples()}
    by_signal = {(r.ticker, r.time): r for r in scores.itertuples()}
    slots = {
        name: {
            "cash": capital / len(names),
            "qty": 0,
            "pending": [],
            "order": None,
            "entry_i": -1,
            "entry_value": 0.0,
            "last": 0.0,
            "bought": False,
        }
        for name in names
    }
    curve, trades, orders = [], [], []
    for i, day in enumerate(calendar):
        for name, a in slots.items():
            a["cash"] += sum(value for due, value in a["pending"] if due <= i)
            a["pending"] = [(due, value) for due, value in a["pending"] if due > i]
            bar = by_bar.get((name, day))
            previous_day = calendar[i - 1] if i else None
            previous = by_signal.get((name, previous_day))
            # Exit after 20 actual holding sessions. Retry max three sessions.
            exit_due = i - a["entry_i"] >= HORIZON
            reason = "Đã đủ 20 phiên nắm giữ."
            if mode == "rule_v1" and a["qty"] and previous is not None:
                prior_bar = by_bar.get((name, previous_day))
                if prior_bar is not None:
                    reasons = exits(
                        prior_bar.close,
                        prior_bar.close / (1 + previous.price_ema50),
                        a["stop"],
                        i - a["entry_i"],
                    )
                    exit_due = bool(reasons)
                    reason = reasons[0] if reasons else reason
            if a["qty"] and exit_due and a["order"] is None:
                a["order"] = ("sell", i)
                a["exit_reason"] = reason
            if not a["qty"] and a["order"] is None and previous is not None:
                trigger = (
                    (mode == "hold" and not a["bought"])
                    or (
                        mode == "rule"
                        and previous.price_ema29 > 0
                        and previous.ema_spread > 0
                        and previous.macd_pct > previous.macd_signal_pct
                        and 50 <= previous.rsi14 <= 70
                        and previous.volume_ratio > 1
                        and previous.market_ema50 > 0
                    )
                    or (mode == "model" and previous.probability >= threshold)
                    or (mode == "rule_v1" and bool(previous.rule_entry))
                )
                if trigger and previous.adv20 >= 5e9:
                    a["order"] = ("buy", i)
            if mode == "hold" and a["qty"]:
                a["order"] = None
            if a["order"]:
                side, created = a["order"]
                if i - created >= 3:
                    orders.append(
                        {
                            "ticker": name,
                            "time": str(day.date()),
                            "side": side,
                            "status": "cancelled",
                        }
                    )
                    a["order"] = None
                elif (
                    bar is not None
                    and previous is not None
                    and np.isfinite(bar.open)
                    and bar.open > 0
                ):
                    # ADV is from the prior session; never execution-day volume.
                    cap = (
                        max(0, previous.adv20 * 0.1)
                        if np.isfinite(previous.adv20)
                        else 0
                    )
                    px = bar.open * (
                        1 + costs["slippage"]
                        if side == "buy"
                        else 1 - costs["slippage"]
                    )
                    available = (
                        a["cash"] / (1 + costs["fee"])
                        if side == "buy"
                        else a["qty"] * px
                    )
                    qty = math.floor(min(cap, available) / px / 100) * 100
                    if side == "sell":
                        qty = (
                            min(math.floor(cap / px / 100) * 100, a["qty"])
                            if i - a["entry_i"] >= 2
                            else 0
                        )
                    if qty > 0:
                        if side == "buy":
                            gross = qty * px * (1 + costs["fee"])
                            a.update(
                                cash=a["cash"] - gross,
                                qty=qty,
                                entry_i=i,
                                entry_value=gross,
                                initial_value=gross,
                                entry_qty=qty,
                                entry_px=px,
                                exit_value=0.0,
                                bought=True,
                            )
                            if mode == "rule_v1":
                                prior_close = by_bar[(name, previous_day)].close
                                a["stop"] = px - 2 * previous.atr_pct * prior_close
                            a["order"] = None
                        else:
                            proceeds = qty * px * (1 - costs["fee"] - costs["tax"])
                            basis = a["entry_value"] * qty / a["qty"]
                            a["pending"].append((i + 2, proceeds))
                            a["exit_value"] += proceeds
                            a["entry_value"] -= basis
                            a["qty"] -= qty
                            if not a["qty"]:
                                trades.append(
                                    {
                                        "ticker": name,
                                        "time": str(day.date()),
                                        "return": a["exit_value"] / a["initial_value"]
                                        - 1,
                                        "shares": a["entry_qty"],
                                        # Execution prices include slippage;
                                        # the exit price is the average over
                                        # partial fills, before fee and tax.
                                        "entry_time": str(calendar[a["entry_i"]].date()),
                                        "entry_price": a["entry_px"],
                                        "exit_price": a["exit_value"]
                                        / (a["entry_qty"] * (1 - costs["fee"] - costs["tax"])),
                                        "sessions": i - a["entry_i"],
                                        "reason": a.get("exit_reason"),
                                    }
                                )
                                a["order"] = None
            if bar is not None and np.isfinite(bar.close):
                a["last"] = bar.close
        nav = sum(
            a["cash"] + sum(v for _, v in a["pending"]) + a["qty"] * a["last"]
            for a in slots.values()
        )
        curve.append({"time": str(day.date()), "value": nav})
    result = performance([capital] + [point["value"] for point in curve])
    return {
        **result,
        "trades": len(trades),
        "win_rate": float(np.mean([t["return"] > 0 for t in trades]))
        if trades
        else None,
        "open_positions": sum(a["qty"] > 0 for a in slots.values()),
        "positions": {
            name: {
                "holding": bool(a["qty"]),
                "shares": a["qty"],
                "entry_session": str(calendar[a["entry_i"]].date())
                if a["qty"]
                else None,
                "entry_price": a.get("entry_px") if a["qty"] else None,
                "holding_sessions": len(calendar) - 1 - a["entry_i"] if a["qty"] else 0,
                "exit_pending": bool(a["order"] and a["order"][0] == "sell"),
            }
            for name, a in slots.items()
        },
        "equity": curve,
        "orders": orders,
        "trade_log": trades,
    }
