"""Offline analysis of a coherent dataset; web requests only read persisted results."""

import hashlib
import json
import math
from dataclasses import asdict
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import numpy as np
import pandas as pd
from sqlalchemy import select
from stock_platform.modules.financials.service import active_dataset, company_type
from stock_platform.modules.ml.store import VN, clean, now
from stock_platform.persistence.models import (
    Annual,
    Catalog,
    DailyPrice,
    FinancialQuarter,
    MarketSnapshot,
    NewsArticle,
    ResearchAnalysis,
    Symbol,
)

from .analysis import composite, sector
from .analysis.macro import analyze_macro
from .analysis.macro_intl import analyze_international, blend
from .analysis.ratios import compute_ratios, growth_summary
from .analysis.sentiment import analyze_news
from .analysis.technical import recommend
from .analysis.ttm import compute_ttm
from .analysis.valuation import value_company
from .annual_cache import imported_annuals
from .data.fundamentals import _VI_PATTERNS, StandardFinancials, strip_accents
from .data.macro import MacroData
from .data.prices import beta
from .narrative import fallback

VERSION = "fundamental-v1"
MIN_SCORED_NEWS = 3


def missing_reason(key, news, sentiment, valuation) -> str:
    """Why a score group is left out, in words a beginner can check."""
    if key == "sentiment":
        if not news:
            return "Không có tin trong 30 ngày gần nhất."
        toned = (
            "không tiêu đề nào"
            if not sentiment.n_scored
            else f"chỉ {sentiment.n_scored} tiêu đề"
        )
        return (
            f"Có {len(news)} tin trong 30 ngày nhưng {toned} mang sắc thái tích cực/tiêu cực "
            f"(cần ít nhất {MIN_SCORED_NEWS}); phần lớn là công bố thông tin trung tính, "
            "nên nhóm tin tức không được chấm điểm."
        )
    if key == "valuation" and getattr(valuation, "confidence", None) == "THẤP":
        return "Độ tin cậy định giá thấp nên không dùng để chấm điểm."
    return "Không đủ dữ liệu hợp lệ."
KINDS = {
    "bank": "BANK",
    "securities": "SECURITIES",
    "insurance": "INSURANCE",
    "real_estate": "REAL_ESTATE",
    "non_financial": "NON_FINANCIAL",
}


def formula_version():
    root = Path(__file__).parent
    h = hashlib.sha256()
    for path in sorted([*root.rglob("*.py"), *root.glob("*.json")]):
        h.update(path.relative_to(root).as_posix().encode())
        h.update(path.read_bytes())
    return VERSION + "-" + h.hexdigest()[:16]


def finite(value):
    return (
        isinstance(value, (float, int))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def mapping_plan(catalog):
    """Compile the catalog once for the entire batch, not once per company."""
    import re

    plan = {}
    normalized = {
        code: (info.get("statement"), strip_accents(info.get("name", "")))
        for code, info in catalog.items()
    }
    # Parent NI must only match an income-statement item, never parent equity.
    statements = {
        "income": "income_statement",
        "balance": "balance_sheet",
        "cashflow": "cash_flow",
    }
    from .data.fundamentals import _VNSTOCK_CANDIDATES

    extra = {
        "revenue": [r"^doanh so thuan$", r"^doanh thu thuan"],
        "total_liabilities": [r"^(tong )?no phai tra$"],
        "minority_interest": [r"^loi ich (cua )?co dong (thieu so|khong kiem soat)$"],
        "cfo": [r"^luu chuyen tien thuan tu cac hoat dong san xuat kinh doanh$"],
        "cash": [r"^tien va tuong duong tien$", r"^tien mat, vang bac"],
        "capex": [r"^tien chi.*mua sam.*(xay dung|tai san co dinh|tscd)"],
        "gross_profit": [r"^lai gop$"],
        "fixed_assets": [r"^tai san co dinh$"],
        "operating_expense": [r"^chi phi hoat dong$"],
        "loans": [r"^cho vay khach hang$"],
        "deposits": [r"^tien gui cua khach hang$"],
    }
    patterns_by_field = {**_VI_PATTERNS, "minority_interest": []}
    codes = json.loads(
        (Path(__file__).parent / "arminer_codes.json").read_text(encoding="utf-8")
    )
    patterns_by_field = {**{k: [] for k in codes}, **patterns_by_field}
    for field, patterns in patterns_by_field.items():
        patterns = extra.get(field, []) + patterns
        kind = _VNSTOCK_CANDIDATES.get(field, ("income", [], []))[0]
        if codes.get(field):
            kind = {"bs": "balance", "is": "income", "cf": "cashflow"}[
                codes[field][0].split("_")[0]
            ]
        statement = statements[kind]
        exact = [
            [
                code
                for code, (stmt, _) in normalized.items()
                if stmt == statement and re.fullmatch(pattern, code)
            ]
            for pattern in codes.get(field, [])
        ]
        plan[field] = exact + [
            [
                code
                for code, (stmt, name) in normalized.items()
                if stmt == statement and re.search(pattern, name)
            ]
            for pattern in patterns
        ]
    return plan


def standardize(ticker, rows, catalog, plan=None):
    """Resolve each field once with statement-aware, conflict-aware arminer mapping."""
    records, mapping, notes = {}, {}, []
    for field, alternatives in (
        plan if plan is not None else mapping_plan(catalog)
    ).items():
        values, used, conflicted = {}, set(), set()
        for candidates in alternatives:
            if not candidates:
                continue
            for row in rows:
                if row.year in values or row.year in conflicted:
                    continue
                found = [
                    (code, row.values.get(code))
                    for code in candidates
                    if finite(row.values.get(code))
                ]
                unique = {v for _, v in found}
                if len(unique) == 1:
                    values[row.year] = found[0][1]
                    used.update(c for c, _ in found)
                elif len(unique) > 1:
                    conflicted.add(row.year)
                    notes.append(
                        f"FY{row.year}: {field} có các chỉ tiêu xung đột; không sử dụng."
                    )
        if values:
            records[field] = pd.Series(values, dtype=float)
            mapping[field] = ", ".join(sorted(used))
    frame = pd.DataFrame(records).sort_index()
    # Keep imported ratio formulas intact and make their distinct definitions visible.
    if rows:
        frame = frame.reindex(sorted({r.year for r in rows}))
    if "capex" in frame:
        frame["capex"] = -frame.capex.abs()
    # Match the existing arminer mappings where source names are unusually short.
    if "net_income_parent" not in frame:
        notes.append(
            "Thiếu LNST cổ đông công ty mẹ; không dùng LNST toàn doanh nghiệp thay thế."
        )
    return StandardFinancials(
        ticker, frame, "vn-annual-report-miner", mapping, notes=notes
    )


def price_frame(rows):
    f = pd.DataFrame(
        [
            {
                k: getattr(r, k)
                for k in ("time", "open", "high", "low", "close", "volume")
            }
            for r in rows
        ]
    )
    if not f.empty:
        f["time"] = pd.to_datetime(f.time)
        f = f.sort_values("time")
    return f


def ret(frame, days):
    if frame.empty:
        return None
    old = frame[frame.time <= frame.time.iloc[-1] - pd.Timedelta(days=days)]
    return (
        float(frame.close.iloc[-1] / old.close.iloc[-1] - 1) if not old.empty else None
    )


def annual_checks(fin):
    checks = []
    if fin.empty:
        return [
            {"status": "FAIL", "name": "BCTC", "detail": "Chưa có BCTC năm hợp lệ."}
        ]
    row = fin.frame.iloc[-1]
    for field in ("total_assets", "equity", "net_income_parent"):
        if not finite(row.get(field)):
            checks.append(
                {
                    "status": "FAIL",
                    "name": field,
                    "detail": "Thiếu chỉ tiêu thiết yếu cùng kỳ gần nhất.",
                }
            )
    a, e, debt = (row.get(k) for k in ("total_assets", "equity", "total_liabilities"))
    if all(finite(v) for v in (a, e, debt)):
        bad = a < 1e9 or abs(a - e - debt) / a > 0.01
        checks.append(
            {
                "status": "FAIL" if bad else "PASS",
                "name": "Cân đối và đơn vị",
                "detail": "Kiểm tra tài sản = nợ + vốn, sai lệch tối đa 1%; đơn vị VND.",
            }
        )
    return checks


def load_context(db):
    ds = active_dataset(db)
    if ds is None:
        raise ValueError("No active dataset")
    catalog = db.get(Catalog, ds.id)
    items = catalog.data.get("items", {}) if catalog else {}
    plan = mapping_plan(items)
    symbols = list(
        db.scalars(
            select(Symbol).where(Symbol.dataset_id == ds.id).order_by(Symbol.ticker)
        )
    )
    annuals = {}
    annual_rows = imported_annuals(ds)
    if annual_rows is None:
        annual_rows = db.scalars(
            select(Annual).where(Annual.dataset_id == ds.id).order_by(Annual.year)
        )
    for row in annual_rows:
        annuals.setdefault(row.ticker, []).append(row)
    for rows in annuals.values():
        rows.sort(key=lambda r: r.year)
    prices = {}
    for row in db.scalars(select(DailyPrice).order_by(DailyPrice.time)):
        prices.setdefault(row.ticker, []).append(row)
    quarter_rows = {}
    for row in db.scalars(
        select(FinancialQuarter)
        .where(FinancialQuarter.dataset_id == ds.id)
        .order_by(
            FinancialQuarter.ticker, FinancialQuarter.year, FinancialQuarter.quarter
        )
    ):
        quarter_rows.setdefault(row.ticker, []).append(row.payload)
    market = db.get(MarketSnapshot, "heatmap")
    market_rows = (
        {r["ticker"]: r for r in market.payload.get("rows", [])}
        if market and market.payload.get("dataset_id") == ds.id
        else {}
    )
    research_shares = db.get(MarketSnapshot, "research:shares")
    if research_shares and research_shares.payload.get("dataset_id") == ds.id:
        for record in research_shares.payload.get("rows", []):
            market_rows[record["ticker"]] = {
                **market_rows.get(record["ticker"], {}),
                **record,
            }
    macro = db.get(MarketSnapshot, "research:macro")
    quarterly_failures = {
        r.key.removeprefix("research-sync:"): r.payload.get("quarters_error")
        for r in db.scalars(
            select(MarketSnapshot).where(MarketSnapshot.key.like("research-sync:%"))
        )
    }
    context = {
        "dataset": ds,
        "symbols": symbols,
        "annuals": annuals,
        "raw_prices": prices,
        "quarters": quarter_rows,
        "items": items,
        "market": market_rows,
        "macro": macro.payload if macro else {},
        "financials": {},
        "prices": {},
        "universe": [],
    }
    for symbol in symbols:
        ticker = symbol.ticker
        fin = standardize(ticker, annuals.get(ticker, []), items, plan)
        p = price_frame(prices.get(ticker, []))
        context["financials"][ticker], context["prices"][ticker] = fin, p
        count = market_rows.get(ticker, {}).get("listed_shares")
        shares = count if finite(count) and count > 0 else None
        price = float(p.close.iloc[-1]) if not p.empty else None
        # TTM is only used with recorded publication dates and a single source/basis.
        q = pd.DataFrame(quarter_rows.get(ticker, []))
        if quarterly_failures.get(ticker):
            q = q.iloc[0:0]
            fin.notes.append("Đồng bộ quý chưa thành công; định giá dùng BCTC năm FY.")
        if not q.empty:
            q = q.drop(columns=["mapping"], errors="ignore")
            if "published_at" not in q or "basis" not in q or "consolidated" not in q:
                q = q.iloc[0:0]
            else:
                q = q[
                    (
                        pd.to_datetime(q.published_at, errors="coerce").dt.date
                        <= datetime.now(VN).date()
                    )
                    & q.basis.eq("standalone-quarter")
                    & q.consolidated.eq(True)
                ]
        ttm = compute_ttm(q) if not q.empty else None
        ni = ttm.get("net_income_parent") if ttm and ttm.ok else None
        if (
            ttm
            and ttm.end
            and fin.last_year()
            and ttm.end[0] * 4 + ttm.end[1] < fin.last_year() * 4 + 4
        ):
            ni = None  # An older TTM must not replace a more recent completed FY.
        ni_period = ttm.label if ni is not None else f"FY{fin.last_year()}"
        if ni is None:
            ni = fin.get("net_income_parent")
        equity = fin.get("equity")
        minority = fin.get("minority_interest")
        ep = equity - (minority or 0) if equity is not None else None
        cap = price * shares if price and shares else None
        ratios = compute_ratios(fin, KINDS[company_type(symbol)])
        avg = float((p.close * p.volume).tail(20).mean()) if len(p) >= 20 else None
        pbt, dep = fin.get("pbt"), fin.get("depreciation")
        ebitda = (
            pbt + abs(fin.get("interest_expense") or 0) + abs(dep)
            if pbt is not None and dep is not None
            else None
        )
        enterprise = (
            cap
            + (fin.get("short_debt") or 0)
            + (fin.get("long_debt") or 0)
            - (fin.get("cash") or 0)
            - (fin.get("short_investments") or 0)
            + (minority or 0)
            if cap
            else None
        )
        context["universe"].append(
            {
                "symbol": ticker,
                "kind": KINDS[company_type(symbol)],
                "sector": symbol.sector,
                "industry": symbol.industry,
                "icb4": symbol.icb4,
                "shares": shares,
                "price": price,
                "session": str(p.time.iloc[-1].date()) if not p.empty else None,
                "market_cap": cap,
                "net_income_parent": ni,
                "ni_ttm": ni if ni_period.startswith("TTM") else None,
                "ni_period": ni_period,
                "equity_period": fin.last_year(),
                "equity_parent": ep,
                "pe": cap / ni if cap and ni is not None and ni > 0 else None,
                "pb": cap / ep if cap and ep is not None and ep > 0 else None,
                "ev_ebitda": enterprise / ebitda
                if enterprise and ebitda and ebitda > 0
                else None,
                "roe": clean(ratios.iloc[-1].get("roe")) if not ratios.empty else None,
                "avg_value_20d": avg,
                "liquidity_flag": bool(avg and avg >= 5e9),
                "ret_3m": ret(p, 90),
                "ret_1y": ret(p, 365),
            }
        )
    context["universe"] = pd.DataFrame(context["universe"])
    return context


def macro_for(payload, kind, sector_name):
    domestic = MacroData(
        latest=payload.get("latest", {}), notes=payload.get("notes", [])
    )
    for key, rows in payload.get("history", {}).items():
        domestic.history[key] = pd.Series({int(y): v for y, v in rows.items()})
    international = None
    if payload.get("fred"):
        from .data.fred import SERIES

        results = {
            k: SimpleNamespace(
                values=pd.Series(
                    {pd.Timestamp(d): v for d, v in rows.items()}
                ).sort_index(),
                series=SERIES[k],
                source=payload.get("fred_sources", {}).get(k, "FRED CSV"),
                stale=False,
            )
            for k, rows in payload["fred"].items()
            if k in SERIES and rows
        }
        international = analyze_international(results, kind, sector_name)
    result = blend(analyze_macro(domestic, kind), international)
    result.international_rows = international.rows if international else []
    return result


def peer_group(candidates, symbol, min_peers=3, count=None):
    """Narrowest ICB level (icb4 → industry → sector) with enough peers.

    Comparability beats sample size: requiring 5 peers sent MWG to the broad
    consumer-services sector, so a retailer was valued against airlines and
    hotels (P/E median 34x) instead of its 3 retail peers. `count(peers)` is
    the number actually used for the multiples (after the market-cap filter);
    a median of 2 was too fragile (HPG vs two steelmakers at trough earnings).
    Falls back to the broadest classified level when none qualifies."""
    count = count or (lambda p: int(p.liquidity_flag.sum()))
    peers, level, name = candidates.iloc[0:0], "sector", symbol.sector
    for attr in ("icb4", "industry", "sector"):
        value = getattr(symbol, attr)
        if value and value != "Chưa phân loại":
            peers = candidates[candidates[attr] == value]
            level, name = attr, value
            if count(peers) >= min_peers:
                break
    return peers, level, name


def analyze(db, ctx, symbol):
    ticker = symbol.ticker
    fin, p = ctx["financials"][ticker], ctx["prices"][ticker]
    own = ctx["universe"].loc[ctx["universe"].symbol == ticker].iloc[0].to_dict()
    kind = own["kind"]
    ratios = compute_ratios(fin, kind)
    growth = growth_summary(fin, kind)
    macro = macro_for(ctx["macro"], kind, symbol.sector)
    # Compare only same-type peers, same price session and income/equity periods.
    candidates = ctx["universe"]
    candidates = candidates[
        (candidates.symbol != ticker)
        & (candidates.kind == kind)
        & (candidates.session == own["session"])
        & (candidates.ni_period == own["ni_period"])
        & (candidates.equity_period == own["equity_period"])
    ]
    from .config import get_settings

    target_cap = clean(own["market_cap"])

    def used(group):
        return sector.valuation_comparison(group, ticker, target_cap)[1]["peer_count"]

    peers, level, name = peer_group(
        candidates, symbol, get_settings().get("valuation.min_peers", 3), used
    )
    quant, audit = sector.valuation_comparison(peers, ticker, target_cap)
    ev = peers.loc[peers.liquidity_flag, "ev_ebitda"].dropna()
    ev = ev[(ev > 0) & (ev < 50)]
    if len(ev) >= 3:
        quant["ev_ebitda"] = tuple(float(ev.quantile(q)) for q in (0.25, 0.5, 0.75))
    regression = None
    liquid = peers.loc[peers.liquidity_flag, ["pb", "roe"]].dropna()
    liquid = liquid[(liquid.pb > 0) & (liquid.pb <= 20) & liquid.roe.between(-0.2, 0.6)]
    special = ticker in get_settings().get("valuation.special_cases", {})
    if (
        not special
        and len(liquid) >= 8
        and "pb" in quant
        and finite(own["roe"])
        and liquid.roe.nunique() > 1
    ):
        slope, intercept = np.polyfit(liquid.roe, liquid.pb, 1)
        r2 = float(liquid.roe.corr(liquid.pb) ** 2)
        if finite(r2) and slope > 0 and r2 >= 0.1:
            predicted = float(
                np.clip(
                    intercept + slope * own["roe"],
                    liquid.pb.quantile(0.25),
                    liquid.pb.quantile(0.9),
                )
            )
            quant["pb"] = (quant["pb"][0], predicted, max(predicted, quant["pb"][2]))
            regression = {
                "slope": slope,
                "intercept": intercept,
                "r2": r2,
                "n": len(liquid),
            }
    benchmark = price_frame(ctx["raw_prices"].get("VNINDEX", []))
    stats = {}
    for period, days in (("3m", 90), ("1y", 365)):
        valid = peers.dropna(subset=["ret_" + period, "market_cap"])
        b = ret(benchmark, days)
        if not valid.empty and valid.market_cap.sum() > 0 and b is not None:
            stats["ret_" + period + "_vs_index"] = (
                float(np.average(valid["ret_" + period], weights=valid.market_cap)) - b
            )
    rr = peers.loc[peers.liquidity_flag, "roe"].dropna()
    if len(rr) >= 3:
        stats["roe"] = {"median": float(rr.median())}
    sc = sector.sector_score_universe(stats, macro.sector_score if len(peers) else None)
    tech = recommend(p.reset_index(drop=True), ticker) if len(p) >= 120 else None
    articles = list(
        db.scalars(
            select(NewsArticle)
            .where(
                NewsArticle.ticker == ticker,
                NewsArticle.published_at
                >= (datetime.now(VN) - pd.Timedelta(days=30)).isoformat(),
            )
            .order_by(NewsArticle.published_at, NewsArticle.id)
        )
    )
    news = [
        {"title": a.title, "published_at": a.published_at, "link": a.url}
        for a in articles
    ]
    sentiment = analyze_news(news, pd.Timestamp.now(tz=VN).tz_localize(None))
    rates = ctx["macro"].get("latest", {}).get("gov_bond_10y", {}).get("value")
    checks = annual_checks(fin)
    if not own["price"] or not finite(own["shares"]):
        checks.append(
            {
                "status": "FAIL",
                "name": "Giá / số cổ phiếu",
                "detail": "Thiếu giá hoặc số cổ phiếu dương hợp lệ.",
            }
        )
    ref = own["session"]
    stale = (
        not ref
        or (datetime.now(VN).date() - datetime.fromisoformat(ref).date()).days > 4
    )
    if benchmark.empty or ref != str(benchmark.time.iloc[-1].date()):
        stale = True
    if stale:
        checks.append(
            {
                "status": "FAIL",
                "name": "Độ mới giá",
                "detail": "Giá thiếu, khác phiên VN-Index hoặc cũ hơn 4 ngày lịch; chưa thay thế lịch nghỉ lễ.",
            }
        )
    values = value_company(
        fin,
        kind,
        clean(own["price"]),
        clean(own["shares"]),
        ratios,
        quant,
        beta(p, benchmark),
        rates / 100 if rates else None,
        net_income_ttm=clean(own["ni_ttm"]),
        historical_multiples=historical_multiples(fin, p, clean(own["shares"])),
        symbol=ticker,
    )
    if any(c["status"] == "FAIL" for c in checks):
        values.confidence = "THẤP"
        values.confidence_reason += "; dữ liệu thiết yếu chưa đạt kiểm tra"
    scores = {
        "macro": macro.sector_score,
        "sector": sc["score"],
        "quality": composite.quality_score(ratios, kind),
        "growth": composite.growth_score(growth),
        "valuation": composite.valuation_score(values.upside)
        if values.confidence != "THẤP"
        else None,
        "technical": composite.technical_score(tech.total_score if tech else None),
        # Too few scored headlines is missing evidence, not a neutral 50:
        # drop the group so the remaining weights are renormalised.
        "sentiment": sentiment.score_100
        if news and sentiment.n_scored >= MIN_SCORED_NEWS
        else None,
    }
    scores = {k: float(v) if finite(v) else None for k, v in scores.items()}
    result = composite.combine(
        scores, values.upside, values.confidence, values.confidence_reason
    )
    if result.total is None:
        result.rating = "THEO DÕI"
        result.rating_reason = "Chưa đủ ít nhất ba nhóm điểm hợp lệ."
    view = SimpleNamespace(
        medians={"roe": float(rr.median()) if len(rr) >= 3 else None}, performance={}
    )
    composite.build_thesis_and_risks(
        {
            "ratios": ratios,
            "growth": growth,
            "valuation": values,
            "macro": macro,
            "sector": view,
            "technical": tech,
            "sentiment": sentiment,
            "company_type": kind,
        },
        result,
    )
    sources = [
        {
            "item": "BCTC năm",
            "source": fin.source,
            "period": f"FY{fin.last_year()}",
            "mapping": fin.mapping,
        },
        {
            "item": "Giá",
            "source": "SSI FastConnect",
            "as_of": ref,
            "basis": "Điều chỉnh cổ tức/chia tách chưa xác minh",
        },
        {
            "item": "Số cổ phiếu",
            "source": "SSI securitiesByBoard listedShare",
            "as_of": ctx["market"].get(ticker, {}).get("as_of"),
            "note": "Số cổ phiếu niêm yết hiện tại, không phải số bình quân lịch sử.",
        },
        {
            "item": "LN dùng định giá",
            "source": "VCI raw quarterly"
            if own["ni_period"].startswith("TTM")
            else fin.source,
            "period": own["ni_period"],
        },
    ]
    sources += [
        {"item": "Vĩ mô: " + r["label"], "source": r["source"], "period": r["period"]}
        for r in macro.table
    ]
    sources += [
        {
            "item": "Vĩ mô quốc tế: " + r["label"],
            "source": r["source"],
            "as_of": r.get("date"),
            "note": r.get("note", ""),
        }
        for r in getattr(macro, "international_rows", [])
    ]
    if news:
        sources.append(
            {
                "item": "Tin tức",
                "source": "Tin doanh nghiệp đã lưu trong Linvest",
                "as_of": articles[-1].published_at,
                "note": "Cảm xúc từ điển tài chính tiếng Việt, cửa sổ 30 ngày.",
            }
        )
    payload = clean(
        {
            "ticker": ticker,
            "name": symbol.name,
            "company_type": kind,
            "status": "stale" if stale else "ready",
            "session": ref,
            "price": own["price"],
            "financial_period": own["ni_period"],
            "rating": result.rating or "THEO DÕI",
            "base_rating": result.base_rating,
            "reason": result.rating_reason,
            "total_score": result.total,
            "scores": {
                k: {
                    "value": scores[k],
                    "weight": result.weights_used.get(k, 0),
                    "reason": missing_reason(k, news, sentiment, values)
                    if scores[k] is None
                    else "",
                }
                for k in scores
            },
            "valuation": asdict(values),
            "thesis": result.thesis,
            "risks": result.risks,
            "checks": checks,
            "sources": sources,
            "peer_comparison": {
                **audit,
                "level": level,
                "name": name,
                "pb_roe_regression": regression,
            },
            "macro": {**asdict(macro), "international_rows": macro.international_rows},
            "mapping_notes": fin.notes,
            "disclaimer": "Ước tính theo giả định, chưa chứng minh lợi thế đầu tư. Giá và BCTC khác kỳ; điều chỉnh giá SSI chưa xác minh.",
        }
    )
    inputs = clean(
        {
            "financials": fin.frame.reset_index().to_dict("records"),
            "mapping": fin.mapping,
            "annual_ratios": [
                {"year": r.year, "ratios": r.ratios}
                for r in ctx["annuals"].get(ticker, [])
            ],
            "prices": p.to_dict("records"),
            "benchmark": benchmark.to_dict("records"),
            "shares": own["shares"],
            "peers": peers.to_dict("records"),
            "macro": ctx["macro"],
            "quarters": ctx["quarters"].get(ticker, []),
            "news": news,
        }
    )
    return payload, inputs


def historical_multiples(fin, prices, shares):
    """Same five-FY fallback as invest-system; current shares are disclosed."""
    if fin.empty or prices.empty or not shares:
        return {}
    december = prices[prices.time.dt.month == 12].groupby(prices.time.dt.year).tail(1)
    by_year = {r.time.year: r.close for r in december.itertuples()}
    multiples = {"pe": [], "pb": []}
    for year in fin.years[-5:]:
        cap = by_year.get(year, 0) * shares
        ni, equity = fin.get("net_income_parent", year), fin.get("equity", year)
        equity = (
            equity - (fin.get("minority_interest", year) or 0)
            if equity is not None
            else None
        )
        for key, den, maximum in (("pe", ni, 60), ("pb", equity, 20)):
            if cap > 0 and den and den > 0 and cap / den < maximum:
                multiples[key].append(cap / den)
    return {
        k: tuple(float(pd.Series(v).quantile(q)) for q in (0.25, 0.5, 0.75))
        for k, v in multiples.items()
        if len(v) >= 3
    }


def persist(db, ctx, symbol, version):
    payload, inputs = analyze(db, ctx, symbol)

    # Retrieval timestamps do not affect calculations and should not cause duplicates.
    def canonical(value):
        if isinstance(value, dict):
            return {
                k: canonical(v)
                for k, v in value.items()
                if k not in ("fetched_at", "generated_at")
            }
        if isinstance(value, list):
            return [canonical(v) for v in value]
        return value

    digest = hashlib.sha256(
        json.dumps(
            {"version": version, "inputs": canonical(inputs)},
            sort_keys=True,
            ensure_ascii=False,
            allow_nan=False,
        ).encode()
    ).hexdigest()
    previous = db.scalar(
        select(ResearchAnalysis).where(
            ResearchAnalysis.dataset_id == ctx["dataset"].id,
            ResearchAnalysis.ticker == symbol.ticker,
            ResearchAnalysis.input_hash == digest,
        )
    )
    if previous:
        return previous, False
    row = ResearchAnalysis(
        id=uuid4().hex,
        dataset_id=ctx["dataset"].id,
        ticker=symbol.ticker,
        created_at=now(),
        version=version,
        input_hash=digest,
        inputs=inputs,
        payload=payload,
        narrative=fallback(payload),
    )
    db.add(row)
    db.commit()  # Deterministic results remain usable even if the process dies during AI.
    return row, True
