from datetime import UTC, datetime
from statistics import mean
from typing import Literal

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select

from stock_platform.integrations.ssi import SSIError, ssi
from stock_platform.modules.financials.service import (
    ASSETS,
    PROFIT,
    REVENUE,
    annuals,
    applicable_ratio,
    company_type,
    financial_summary,
    first,
    peer_stats,
)
from stock_platform.modules.fundamental.commentary import draft as draft_commentary
from stock_platform.modules.fundamental.commentary import (
    existing as existing_commentary,
)
from stock_platform.modules.fundamental.results import latest_analysis
from stock_platform.modules.technicals.risk import stock_risk, stored_bars
from stock_platform.modules.technicals.indicators import (
    analyze_bars,
    normalize_comparison,
)
from stock_platform.persistence.models import (
    Annual,
    Catalog,
    NewsCoverage,
    ResearchAnalysis,
    Symbol,
)


class ReportOptions(BaseModel):
    years: int = Field(5, ge=3, le=6)
    chart_days: Literal[0, 30, 90, 180, 365] = 90
    pe_bear: float | None = Field(None, gt=0, le=100)
    pe_base: float | None = Field(None, gt=0, le=100)
    pe_bull: float | None = Field(None, gt=0, le=100)
    pb_bear: float | None = Field(None, gt=0, le=20)
    pb_base: float | None = Field(None, gt=0, le=20)
    pb_bull: float | None = Field(None, gt=0, le=20)

    @model_validator(mode="after")
    def validate_scenarios(self):
        for kind in ("pe", "pb"):
            values = [getattr(self, kind + "_" + k) for k in ("bear", "base", "bull")]
            if any(v is not None for v in values) and (
                any(v is None for v in values)
                or not values[0] <= values[1] <= values[2]
            ):
                raise ValueError(
                    "Kịch bản phải điền đủ ba mức, theo thứ tự bi quan ≤ cơ sở ≤ lạc quan."
                )
        return self


def cagr(start, end, years):
    return (
        (end / start) ** (1 / years) - 1
        if start is not None and end is not None and start > 0 and end > 0 and years > 0
        else None
    )


def metric_mapping(values, catalog, candidates):
    for code in candidates:
        if first(values, [code]) is not None:
            return {
                "code": code,
                "name": catalog.get(code, {}).get("name", code),
                "value": values[code],
            }
    return {"code": None, "name": None, "value": None}


def valuation_scenarios(eps, bvps, price, options):
    methods = []
    for kind, base, label in [
        ("pe", eps, "P/E theo EPS báo cáo năm"),
        ("pb", bvps, "P/B theo BVPS quy đổi"),
    ]:
        if base is None or base <= 0 or getattr(options, kind + "_base") is None:
            continue
        values = {
            k: base * getattr(options, kind + "_" + k) for k in ("bear", "base", "bull")
        }
        methods.append(
            {
                "method": label,
                "kind": kind,
                "input": base,
                "multiples": {
                    k: getattr(options, kind + "_" + k)
                    for k in ("bear", "base", "bull")
                },
                "values": values,
            }
        )
    targets = {
        k: mean(m["values"][k] for m in methods) if methods else None
        for k in ("bear", "base", "bull")
    }
    return {
        "methods": methods,
        "targets": targets,
        "upside": targets["base"] / price - 1 if price and targets["base"] else None,
        "note": "Giả định bội số do người dùng nhập; nếu có hai phương pháp thì trọng số bằng nhau. Không phải giá mục tiêu/khuyến nghị đã kiểm chứng. P/B dùng vốn cuối FY và số CP hiện tại, không phải BVPS cùng thời điểm.",
    }


SCENARIOS = ("bear", "base", "bull")


def default_multiples(recommendation: dict) -> dict:
    """Bear/base/bull P/E and P/B implied by the saved fundamental valuation.

    The fundamental job prices P/E on forward EPS and P/B on BVPS using sector
    quartiles (or the company's own 5-year history); dividing its scenario
    values by those inputs recovers the multiples it actually used.
    """
    out = {}
    methods = (recommendation or {}).get("valuation", {}).get("methods") or []
    for method in methods:
        kind = {"pe_relative": "pe", "pb_relative": "pb"}.get(method.get("key"))
        base = (method.get("inputs") or {}).get(
            "EPS dự phóng" if kind == "pe" else "BVPS"
        )
        values = method.get("values") or {}
        if not kind or not isinstance(base, (int, float)) or base <= 0:
            continue
        multiples = {
            sc: round(values[sc] / base, 2)
            for sc in SCENARIOS
            if isinstance(values.get(sc), (int, float)) and values[sc] > 0
        }
        if len(multiples) == 3 and multiples["bear"] <= multiples["base"] <= multiples["bull"]:
            out[kind] = {
                **multiples,
                "source": (method.get("inputs") or {}).get("Nguồn bội số", ""),
            }
    return out


def apply_default_multiples(options: ReportOptions, defaults: dict):
    """Fill empty scenario inputs from defaults; warn on implausible user input."""
    filled, warnings = {}, []
    for kind in ("pe", "pb"):
        user = [getattr(options, f"{kind}_{sc}") for sc in SCENARIOS]
        reference = defaults.get(kind)
        if all(v is None for v in user):
            if reference:
                filled.update({f"{kind}_{sc}": reference[sc] for sc in SCENARIOS})
            continue
        if reference and not (
            reference["bear"] / 2 <= user[1] <= reference["bull"] * 2
        ):
            warnings.append(
                f"{kind.upper()} cơ sở {user[1]:g}× nằm ngoài khoảng hợp lý "
                f"{reference['bear'] / 2:.1f}–{reference['bull'] * 2:.1f}× "
                f"(½ mức bi quan đến 2 lần mức lạc quan của {reference['source'] or 'bộ đánh giá'})."
            )
    return options.model_copy(update=filled), sorted(filled), warnings


# Same threshold as the valuation confidence cap and the web's * marker.
LARGE_GAP = 0.4


def default_warnings(defaulted, defaults, rec_valuation) -> list[str]:
    """Caveats a beginner needs when scenarios use the saved valuation's multiples."""
    if not defaulted:
        return []
    warnings = []
    if rec_valuation.get("confidence") == "THẤP":
        reason = rec_valuation.get("confidence_reason")
        warnings.append(
            "Bản đánh giá cơ bản xếp độ tin cậy định giá THẤP"
            + (f" ({reason})" if reason else "")
            + ". Các kịch bản dưới đây chỉ để tham khảo, không nên dùng làm giá hợp lý."
        )
    if any("lịch sử" in str(x.get("source", "")) for x in defaults.values()):
        # SSI history is split/bonus-adjusted (no band-breaking sessions around
        # large share issues), so adjusted price × current shares is consistent;
        # the caveat is about relying on the company's own past, not share counts.
        warnings.append(
            "Bội số lấy từ lịch sử 5 năm của chính doanh nghiệp, không phải nhóm cùng ngành. "
            "Nếu triển vọng hiện tại khác quá khứ (tăng trưởng chậm lại, rủi ro tăng), mức bội số cũ có thể không còn phù hợp."
        )
    justified = next(
        (
            m.get("inputs") or {}
            for m in rec_valuation.get("methods") or []
            if "P/B hợp lý" in (m.get("inputs") or {})
        ),
        None,
    )
    upside = rec_valuation.get("upside")
    if justified and upside is not None and upside > LARGE_GAP:
        roe = justified.get("ROE bq 3 năm")
        warnings.append(
            "Phần lớn chênh lệch đến từ công thức P/B hợp lý = (ROE − g) / (Ke − g)"
            + (f" với ROE bình quân {roe * 100:.1f}%".replace(".", ",") if roe else "")
            + ". Công thức này rất nhạy: ROE giảm vài điểm % hoặc chi phí vốn Ke cao hơn sẽ kéo giá hợp lý xuống đáng kể."
        )
    elif (
        upside is not None
        and abs(upside) > LARGE_GAP
        and rec_valuation.get("confidence") != "THẤP"
    ):
        warnings.append(
            f"Chênh lệch {upside * 100:+.0f}% so với giá hiện tại là rất lớn. "
            "Mức này thường phản ánh giả định (bội số mục tiêu, tăng trưởng, chi phí vốn) hơn là cơ hội chắc chắn; "
            "hãy xem kịch bản bi quan và phần giả định trước khi dựa vào con số này."
        )
    return warnings


def build_report(db, symbol: Symbol, dataset, options: ReportOptions) -> dict:
    rows = annuals(db, symbol.ticker, dataset)[-options.years :]
    catalog = db.get(Catalog, dataset.id).data
    latest = rows[-1] if rows else None
    values = latest.values if latest else {}
    selected = {
        "revenue": REVENUE,
        "profit": PROFIT,
        "assets": ASSETS,
        "liabilities": ["bs_tong_no_phai_tra", "bs_no_phai_tra"],
        "equity": [
            "bs_von_chu_so_huu_6cda78ae",
            "bs_von_chu_so_huu_4d280b22",
            "bs_von_chu_so_huu",
        ],
        "eps": ["is_lai_co_ban_tren_co_phieu"],
        "cfo": [
            "cf_luu_chuyen_tien_thuan_tu_cac_hoat_dong_san_xuat_kinh_doanh",
            "cf_luu_chuyen_tien_thuan_tu_hoat_dong_kinh_doanh",
        ],
    }
    mapping = {
        key: metric_mapping(values, catalog["items"], candidates)
        for key, candidates in selected.items()
    }
    sources = [
        {
            "item": "BCTC năm / tỷ số",
            "source": "vn-annual-report-miner",
            "as_of": f"FY{latest.year}" if latest else None,
            "fetched_at": dataset.created_at,
            "note": "Ngày nhập không phải ngày công bố; giữ công thức gốc.",
        }
    ]
    limitations = list(dataset.manifest.get("notes", []))
    prices = {"bars": [], "as_of": None, "fetched_at": None, "stale": False}
    benchmark = {"bars": [], "as_of": None, "fetched_at": None}
    for code, label in [(symbol.ticker, "Giá cổ phiếu"), ("VNINDEX", "VN-Index")]:
        try:
            payload = ssi.prices(code, 400)
            if code == symbol.ticker:
                prices = payload
            else:
                benchmark = payload
            sources.append(
                {
                    "item": label,
                    "source": payload["source"],
                    "as_of": payload.get("as_of"),
                    "fetched_at": payload.get("fetched_at"),
                    "note": payload.get("basis", "")
                    + (" Cache cũ do lỗi nguồn." if payload.get("stale") else ""),
                }
            )
        except SSIError as error:
            limitations.append(label + ": " + error.message)
    shares = None
    try:
        metadata = ssi.security(symbol.ticker)
        shares = metadata.get("shares")
        sources.append(
            {
                "item": "Số cổ phiếu hiện tại",
                "source": metadata["source"],
                "as_of": None,
                "fetched_at": metadata.get("fetched_at"),
                "note": "listedShare tại lúc truy vấn, không phải số CP lịch sử hoặc số CP bình quân tính EPS.",
            }
        )
    except SSIError as error:
        limitations.append("Số cổ phiếu: " + error.message)
    technical = analyze_bars(prices["bars"])
    technical.update(
        {
            "source": prices.get("source", "SSI"),
            "basis": prices.get("basis", "unverified"),
            "stale": prices.get("stale", False),
        }
    )
    comparisons = normalize_comparison(prices["bars"], benchmark["bars"])
    # Same 3-year window as the stock page when stored bars exist; else 400 days.
    risk = stock_risk(
        stored_bars(db, symbol.ticker) or prices["bars"],
        stored_bars(db, "VNINDEX") or benchmark["bars"],
        symbol.exchange,
    )
    summary = financial_summary(rows)
    growth = (
        cagr(
            summary[0]["profit"],
            summary[-1]["profit"],
            summary[-1]["year"] - summary[0]["year"],
        )
        if len(summary) >= 2
        else None
    )
    quote = prices["bars"][-1]["close"] if prices["bars"] else None
    eps = mapping["eps"]["value"]
    bvps = (
        mapping["equity"]["value"] / shares
        if shares and mapping["equity"]["value"] is not None
        else None
    )
    recommendation = latest_analysis(db, dataset.id, symbol.ticker)
    defaults = default_multiples(recommendation)
    effective, defaulted, valuation_warnings = apply_default_multiples(
        options, defaults
    )
    valuation = valuation_scenarios(eps, bvps, quote, effective)
    valuation.update(
        defaults=defaults,
        defaulted=defaulted,
        warnings=valuation_warnings,
    )
    valuation["warnings"] += default_warnings(
        defaulted, defaults, recommendation.get("valuation") or {}
    )
    if defaulted:
        valuation["note"] = (
            "Bội số mặc định lấy từ bản đánh giá cơ bản đã lưu (P25/trung vị/P75 nhóm cùng "
            "ngành hoặc lịch sử 5 năm của chính doanh nghiệp), áp vào EPS và BVPS của báo cáo. "
            "Có thể ghi đè ở mục tùy chọn nâng cao. "
        ) + valuation["note"]
    if not latest:
        peer = {
            "year": None,
            "count": 0,
            "metrics": [],
            "note": "Không có BCTC để so sánh.",
        }
    else:
        peer = peer_stats(db, symbol, dataset, latest.year)
    peers = []
    if latest and peer.get("level") and peer.get("name"):
        candidates = db.execute(
            select(Symbol, Annual.ratios)
            .join(
                Annual,
                (Symbol.ticker == Annual.ticker)
                & (Symbol.dataset_id == Annual.dataset_id),
            )
            .where(
                Symbol.dataset_id == dataset.id,
                Annual.year == latest.year,
                getattr(Symbol, peer["level"]) == peer["name"],
                Symbol.ticker != symbol.ticker,
            )
            .order_by(Symbol.ticker)
        )
        peers = [
            {
                "ticker": p.ticker,
                "name": p.name,
                "roe": ratios.get("roe"),
                "roa": ratios.get("roa"),
            }
            for p, ratios in candidates
            if company_type(p) == company_type(symbol)
        ][:30]
    now = datetime.now(UTC)
    detailed = None
    if recommendation.get("id"):
        detailed = existing_commentary(db, recommendation["id"])
        if detailed is None:
            detailed = draft_commentary(db.get(ResearchAnalysis, recommendation["id"]))
        sources.append(
            {
                "item": "Khuyến nghị đầu tư đã lưu",
                "source": "Bộ phân tích cơ bản Linvest",
                "as_of": recommendation.get("session"),
                "fetched_at": recommendation.get("created_at"),
                "note": f"Bản {recommendation['id']} · {recommendation.get('financial_period', '')}. Điểm, mục tiêu và nhãn được giữ nguyên; không tính lại khi tạo PDF.",
            }
        )
    from stock_platform.modules.news.service import news_payload

    news_data = news_payload(db, symbol.ticker, now=now)
    coverage = db.get(NewsCoverage, symbol.ticker)
    sources.append(
        {
            "item": "Tin 30 ngày",
            "source": "Kho tin đã thu thập",
            "as_of": "30 ngày trước thời điểm tạo báo cáo",
            "fetched_at": coverage.checked_at if coverage else None,
            "note": coverage.note
            if coverage
            else "Chưa thu thập; không kết luận không có tin.",
        }
    )
    checks = [
        {
            "status": "PASS" if rows else "WARN",
            "name": "Có BCTC năm",
            "detail": f"{len(rows)} kỳ được chọn; không tự điền năm thiếu.",
        },
        {
            "status": "PASS" if len(rows) >= 3 else "WARN",
            "name": "Số kỳ phân tích",
            "detail": "Cần ít nhất 3 kỳ cho bối cảnh tài chính.",
        },
        {
            "status": "SKIP",
            "name": "Ngày công bố / vintage",
            "detail": "Nguồn hiện tại chưa có; không dùng làm backtest cơ bản point-in-time.",
        },
        {
            "status": "PASS" if prices["bars"] else "WARN",
            "name": "Lịch sử giá",
            "detail": f"{len(prices['bars'])} phiên SSI; basis điều chỉnh chưa xác minh.",
        },
        {
            "status": "PASS" if len(comparisons) >= 2 else "WARN",
            "name": "So sánh VN-Index",
            "detail": f"{len(comparisons)} ngày chung; gốc 100 tại ngày chung đầu tiên.",
        },
        {
            "status": "WARN" if not coverage or coverage.state != "ready" else "PASS",
            "name": "Độ phủ tin tức",
            "detail": coverage.note if coverage else "Chưa thu thập cho mã này.",
        },
    ]
    for row in rows:
        assets = first(row.values, selected["assets"])
        debt = first(row.values, selected["liabilities"])
        equity = first(row.values, selected["equity"])
        if assets is None or assets <= 0 or debt is None or equity is None:
            status, detail = "SKIP", "Thiếu hoặc chưa xác định chỉ tiêu tổng hợp."
        else:
            gap = abs(assets - debt - equity) / assets
            status, detail = (
                ("PASS" if gap <= 0.01 else "WARN"),
                f"Sai lệch {gap:.2%}; ngưỡng kiểm tra 1%, không tự chỉnh số.",
            )
        checks.append(
            {
                "status": status,
                "name": f"FY{row.year}: tài sản = nợ + vốn",
                "detail": detail,
            }
        )
    if prices.get("as_of"):
        age = (now.date() - datetime.fromisoformat(prices["as_of"]).date()).days
        checks.append(
            {
                "status": "WARN" if age > 7 or prices.get("stale") else "PASS",
                "name": "Độ mới giá",
                "detail": f"{age} ngày lịch; ngưỡng cảnh báo 7 ngày, chưa phải lịch phiên giao dịch đầy đủ.",
            }
        )
    findings = []
    if growth is not None:
        findings.append(
            f"LNST theo chỉ tiêu đã ánh xạ: CAGR {summary[0]['year']}–{summary[-1]['year']} là {growth:.1%}."
        )
    if latest:
        findings.append(
            f"BCTC mới nhất trong bộ dữ liệu là FY{latest.year}; các tỷ số giữ định nghĩa từ arminer."
        )
    if technical["observations"]:
        findings.append(technical["observations"][0])
    ratios = [
        {"code": key, **info, "values": {str(r.year): r.ratios.get(key) for r in rows}}
        for key, info in catalog["ratios"].items()
        if applicable_ratio(info, symbol) and any(key in r.ratios for r in rows)
    ]
    tables = {}
    for statement in ("income_statement", "balance_sheet", "cash_flow"):
        tables[statement] = [
            {
                "code": code,
                "name": info["name"],
                "values": {str(r.year): r.values.get(code) for r in rows},
            }
            for code, info in catalog["items"].items()
            if info["statement"] == statement
            and any(code in r.values and r.values[code] != 0 for r in rows)
        ]
    return {
        "version": 3,
        "research_commentary": detailed,
        "recommendation": recommendation,
        "price_history": {
            "bars": prices["bars"],
            "source": prices.get("source", "SSI"),
            "basis": prices.get("basis", "unverified"),
            "as_of": prices.get("as_of"),
            "stale": prices.get("stale", False),
        },
        "profile": {
            "ticker": symbol.ticker,
            "name": symbol.name,
            "exchange": symbol.exchange,
            "sector": symbol.sector,
            "industry": symbol.industry,
            "icb4": symbol.icb4,
        },
        "dataset_id": dataset.id,
        "options": options.model_dump(),
        "years": [r.year for r in rows],
        "summary": summary,
        "tables": tables,
        "ratios": ratios,
        "quote": {
            "price": quote,
            "as_of": prices.get("as_of"),
            "shares": shares,
            "eps": eps,
            "bvps": bvps,
            "pe": quote / eps if quote and eps and eps > 0 else None,
            "pb": quote / bvps if quote and bvps and bvps > 0 else None,
        },
        "comparison": comparisons,
        "technical": technical,
        "risk": risk,
        "peers": peer,
        "peer_rows": peers,
        "valuation": valuation,
        "news": news_data["items"],
        "news_coverage": coverage.state if coverage else "pending",
        "mapping": mapping,
        "checks": checks,
        "sources": sources,
        "findings": findings,
        "limitations": limitations
        + [
            "Khuyến nghị là bản phân tích đã lưu theo ngày và kỳ ghi riêng; giá báo cáo có thể thuộc phiên khác. Tạo PDF không cập nhật khuyến nghị hoặc gọi AI.",
            "AI (nếu có trong bản phân tích) chỉ diễn giải; điểm, giá mục tiêu và nhãn do bộ quy tắc quyết định.",
            "Số liệu BCTC và giá có thể khác thời điểm; P/E/P/B là tỷ lệ tham khảo theo basis đã nêu, chưa phải định giá đã kiểm chứng.",
        ],
    }
