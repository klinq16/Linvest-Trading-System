"""Sector (ICB level 1) statistics for the sector pages.

Everything is derived from data the platform already stores: the annual
statements (FY2020–latest), the SSI market snapshot (price, listed shares,
1d/1m/3m returns) and the daily bars kept for the larger tickers. Only the
fields needed here are read from the statement JSON, so a full pass over the
dataset stays well under a second.
"""

import unicodedata
from statistics import median

from sqlalchemy import select

from stock_platform.modules.financials.service import EQUITY, PROFIT, REVENUE
from stock_platform.persistence.models import Annual, DailyPrice, MarketSnapshot, Symbol

RATIOS = (
    "roe",
    "roa",
    "net_margin",
    "gross_margin",
    "debt_to_assets",
    "current_ratio",
    "bank_nim",
    "bank_cir",
    "bank_ldr",
    "bank_credit_cost",
)
PERIODS = ("1d", "1m", "3m")
MIN_MEDIAN = 3  # fewer companies than this give no median

_cache: dict = {}


def slugify(name: str) -> str:
    text = unicodedata.normalize("NFD", name.replace("đ", "d").replace("Đ", "D"))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn").lower()
    out = "".join(c if c.isalnum() else "-" for c in text)
    return "-".join(p for p in out.split("-") if p)


def _median(values, min_count=MIN_MEDIAN):
    values = [v for v in values if isinstance(v, (int, float))]
    return median(values) if len(values) >= min_count else None


def _first(row: dict, keys) -> float | None:
    # An exact 0 here means the line was not extracted from the report (the
    # source writes 0 for a missing income statement), so it counts as missing.
    for k in keys:
        if row.get(k):
            return row[k]
    return None


def _load(db, ds):
    """Per-company statements by year plus the market snapshot rows."""
    value_keys = list(dict.fromkeys(PROFIT + EQUITY + REVENUE))
    cols = [Annual.ticker, Annual.year]
    cols += [Annual.values[k].as_float() for k in value_keys]
    cols += [Annual.ratios[k].as_float() for k in RATIOS]
    statements: dict[str, dict[int, dict]] = {}
    for r in db.execute(select(*cols).where(Annual.dataset_id == ds.id)):
        fields = dict(zip(value_keys + list(RATIOS), r[2:]))
        profit = _first(fields, PROFIT)
        if profit is None:
            # The source stores ROE/ROA as 0 when the income statement is
            # missing; that is "no data", not a zero return.
            for k in ("roe", "roa", "net_margin"):
                fields[k] = None
        statements.setdefault(r[0], {})[r[1]] = {
            "profit": profit,
            "equity": _first(fields, EQUITY),
            "revenue": _first(fields, REVENUE),
            **{k: fields[k] for k in RATIOS},
        }
    snap = db.get(MarketSnapshot, "heatmap")
    market = snap.payload if snap and snap.payload.get("dataset_id") == ds.id else None
    return statements, market, (snap.fetched_at if snap else None)


def _companies(db, ds, statements, market, year):
    rows = {r["ticker"]: r for r in (market or {}).get("rows", [])}
    session = (market or {}).get("as_of")
    out = []
    for s in db.scalars(select(Symbol).where(Symbol.dataset_id == ds.id)):
        if not s.sector or s.sector == "Chưa phân loại":
            continue
        st = statements.get(s.ticker, {}).get(year, {})
        m = rows.get(s.ticker, {})
        cap = m.get("market_cap") if (m.get("market_cap") or 0) > 0 else None
        fresh = m.get("as_of") == session
        profit, equity = st.get("profit"), st.get("equity")
        out.append(
            {
                "ticker": s.ticker,
                "name": s.name,
                "exchange": s.exchange,
                "sector": s.sector,
                "industry": s.industry,
                "market_cap": cap,
                "pe": cap / profit if cap and profit and profit > 0 else None,
                "pb": cap / equity if cap and equity and equity > 0 else None,
                "reported": profit is not None,
                **{k: st.get(k) for k in RATIOS},
                "returns": {
                    p: (m.get("returns") or {}).get(p) if fresh else None for p in PERIODS
                },
            }
        )
    return out


def _performance(items, market_start):
    """Median and cap-weighted return of a group, per period."""
    out = {}
    for p in PERIODS:
        same = [
            (c["market_cap"], c["returns"][p])
            for c in items
            if c["market_cap"] and c["returns"][p] is not None and c["returns"][p] > -100
        ]
        start = sum(cap / (1 + r / 100) for cap, r in same)
        change = sum(cap for cap, _ in same) - start
        out[p] = {
            "median": _median([r for _, r in same], 1),
            "weighted": change / start * 100 if start else None,
            "contribution": change / market_start[p] * 100 if market_start.get(p) else None,
            "comparable": len(same),
        }
    return out


def _history(tickers, statements, years):
    """Median ROE/ROA per year and same-sample profit and revenue totals.

    Totals only add companies that report the item in every year, so a growing
    number of listed firms does not read as growth.
    """
    hist = []
    for y in years:
        rows = [statements.get(t, {}).get(y, {}) for t in tickers]
        hist.append(
            {
                "year": y,
                "roe": _median([r.get("roe") for r in rows]),
                "roa": _median([r.get("roa") for r in rows]),
            }
        )
    for key in ("profit", "revenue"):
        sample = [
            t for t in tickers
            if all(statements.get(t, {}).get(y, {}).get(key) is not None for y in years)
        ]
        for h in hist:
            h[key] = sum(statements[t][h["year"]][key] for t in sample) if sample else None
        hist[0][f"{key}_sample"] = len(sample)
    return hist


def sector_stats(db, ds):
    """All sector summaries; memoised per dataset and market snapshot."""
    snap = db.get(MarketSnapshot, "heatmap")
    key = (ds.id, snap.fetched_at if snap else None)
    if _cache.get("key") == key:
        return _cache["value"]
    statements, market, _ = _load(db, ds)
    years = sorted({y for by_year in statements.values() for y in by_year})
    year = years[-1] if years else None
    companies = _companies(db, ds, statements, market, year)
    groups: dict[str, list] = {}
    for c in companies:
        groups.setdefault(c["sector"], []).append(c)
    total_cap = sum(c["market_cap"] or 0 for c in companies)
    market_start = {
        p: sum(
            c["market_cap"] / (1 + c["returns"][p] / 100)
            for c in companies
            if c["market_cap"] and c["returns"][p] is not None and c["returns"][p] > -100
        )
        for p in PERIODS
    }
    sectors = []
    for name, items in groups.items():
        industries: dict[str, int] = {}
        for c in items:
            industries[c["industry"]] = industries.get(c["industry"], 0) + 1
        cap = sum(c["market_cap"] or 0 for c in items)
        positive = lambda k: [c[k] for c in items if c[k] is not None and c[k] > 0]  # noqa: E731
        sectors.append(
            {
                "name": name,
                "slug": slugify(name),
                "count": len(items),
                "reported": sum(c["reported"] for c in items),
                "market_cap": cap,
                "cap_share": cap / total_cap if total_cap else None,
                "bank": name == "Ngân hàng",
                "medians": {
                    "pe": _median(positive("pe")),
                    "pb": _median(positive("pb")),
                    **{k: _median([c[k] for c in items]) for k in RATIOS},
                },
                "performance": _performance(items, market_start),
                "industries": [
                    {"name": n, "count": k}
                    for n, k in sorted(industries.items(), key=lambda x: -x[1])
                ],
                "history": _history([c["ticker"] for c in items], statements, years),
            }
        )
    sectors.sort(key=lambda s: -s["market_cap"])
    value = {
        "year": year,
        "years": years,
        "as_of": (market or {}).get("as_of"),
        "market_ready": market is not None,
        "count": len(companies),
        "reported": sum(c["reported"] for c in companies),
        "medians": {
            "pe": _median([c["pe"] for c in companies if c["pe"] and c["pe"] > 0]),
            "pb": _median([c["pb"] for c in companies if c["pb"] and c["pb"] > 0]),
            "roe": _median([c["roe"] for c in companies]),
        },
        "sectors": sectors,
        "companies": companies,
        "note": (
            f"Ngành theo ICB cấp 1. P/E, P/B = vốn hóa (giá SSI phiên gần nhất × số CP niêm yết) "
            f"/ LNST, vốn chủ sở hữu FY{year}; chỉ tính doanh nghiệp có lãi và vốn chủ dương. "
            "Trung vị cần ít nhất 3 doanh nghiệp. Hiệu suất: trung vị và bình quân theo vốn hóa "
            "của các mã giao dịch cùng phiên."
        ),
    }
    _cache.update(key=key, value=value)
    return value


def overview(db, ds):
    stats = sector_stats(db, ds)
    return {k: v for k, v in stats.items() if k != "companies"} | {
        "sectors": [{k: v for k, v in s.items() if k != "history"} for s in stats["sectors"]]
    }


def _index(db, tickers_caps, sessions=250):
    """Cap-weighted price index (fixed current weights) for the tickers with
    stored daily bars, against VN-Index, both rebased to 100."""
    tickers = list(tickers_caps)
    if not tickers:
        return None
    vn = db.execute(
        select(DailyPrice.time, DailyPrice.close)
        .where(DailyPrice.ticker == "VNINDEX")
        .order_by(DailyPrice.time.desc())
        .limit(sessions)
    ).all()
    if len(vn) < 20:
        return None
    dates = [r.time for r in reversed(vn)]
    vn_close = {r.time: r.close for r in vn}
    closes: dict[str, dict[str, float]] = {}
    for t, d, c in db.execute(
        select(DailyPrice.ticker, DailyPrice.time, DailyPrice.close).where(
            DailyPrice.ticker.in_(tickers), DailyPrice.time >= dates[0]
        )
    ):
        closes.setdefault(t, {})[d] = c
    # Members need a close on the first session and most sessions after it.
    used = {
        t: c for t, c in closes.items()
        if dates[0] in c and len(c) >= 0.9 * len(dates) and c[dates[0]] > 0
    }
    if not used:
        return None
    weight = sum(tickers_caps[t] for t in used)
    last = {t: c[dates[0]] for t, c in used.items()}
    points = []
    for d in dates:
        value = 0.0
        for t, c in used.items():
            last[t] = c.get(d, last[t])
            value += tickers_caps[t] / weight * last[t] / used[t][dates[0]]
        points.append(
            {"time": d, "sector": value * 100, "vnindex": vn_close[d] / vn_close[dates[0]] * 100}
        )
    return {"points": points, "members": sorted(used), "weight": weight}


def detail(db, ds, slug):
    stats = sector_stats(db, ds)
    sector = next((s for s in stats["sectors"] if s["slug"] == slug), None)
    if sector is None:
        return None
    members = sorted(
        (c for c in stats["companies"] if c["sector"] == sector["name"]),
        key=lambda c: -(c["market_cap"] or 0),
    )
    caps = {c["ticker"]: c["market_cap"] for c in members if c["market_cap"]}
    index = _index(db, caps)
    if index:
        index["cap_share"] = index.pop("weight") / sector["market_cap"] if sector["market_cap"] else None
    return {
        "year": stats["year"],
        "as_of": stats["as_of"],
        "sector": sector,
        "others": [{"name": s["name"], "slug": s["slug"]} for s in stats["sectors"]],
        "market_medians": stats["medians"],
        "members": members,
        "index": index,
        "note": stats["note"],
        "index_note": (
            "Chỉ số ngành tự tính: bình quân theo vốn hóa hiện tại của các mã có lịch sử giá ngày "
            "đã lưu, gốc 100 ở phiên đầu; giá SSI chưa xác minh điều chỉnh quyền, không phải chỉ số chính thức."
        ),
    }
