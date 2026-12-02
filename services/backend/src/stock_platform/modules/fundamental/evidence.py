"""Deterministic evidence for commentary; never recalculates investment decisions."""

import hashlib
import json
import math
import statistics

import pandas as pd

from .analysis.ratios import RATIO_LABELS, compute_ratios
from .data.fundamentals import StandardFinancials

VERSION = "research-evidence-2"
TOPICS = [
    ("summary", "Tóm tắt đầu tư"),
    ("growth", "Tăng trưởng và hiệu quả kinh doanh"),
    ("quality", "Chất lượng tài chính"),
    ("valuation", "Định giá và giả định"),
    ("peers", "Vị thế so với ngành"),
    ("technical", "Kỹ thuật và thời điểm"),
    ("risks", "Rủi ro và điều kiện theo dõi"),
    ("limitations", "Nguồn và giới hạn dữ liệu"),
]


def finite(value):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def number(value, digits=1):
    return f"{value:,.{digits}f}".replace(",", "~").replace(".", ",").replace("~", ".")


def packet(row):
    p, raw = row.payload, row.inputs
    facts, sections, charts = {}, {k: [] for k, _ in TOPICS}, []
    periods = set()

    def add(
        topic,
        label,
        display,
        *,
        value=None,
        unit=None,
        period=None,
        source="Bản phân tích đã lưu",
        tone="neutral",
        meaning="",
    ):
        key = f"f{len(facts) + 1:03d}"
        facts[key] = {
            "id": key,
            "label": label,
            "display": str(display),
            "value": value,
            "unit": unit,
            "period": period,
            "source": source,
            "tone": tone,
            "meaning": meaning,
        }
        sections[topic].append(key)
        if period and period not in periods:
            periods.add(period)
            period_key = f"f{len(facts) + 1:03d}"
            facts[period_key] = {
                "id": period_key,
                "label": "Kỳ / cơ sở của dữ kiện",
                "display": str(period),
                "value": None,
                "unit": None,
                "period": None,
                "source": source,
                "tone": "neutral",
                "meaning": "Dùng khi nêu kỳ của dữ kiện tương ứng.",
            }
        return key

    def metric(topic, label, value, unit, period, meaning="", tone="neutral"):
        if not finite(value):
            return
        scale = 100 if unit == "%" else 1e-9 if unit == "tỷ VND" else 1
        digits = 0 if unit in ("đ/cp", "điểm") else 2 if unit == "lần" else 1
        return add(
            topic,
            label,
            f"{number(value * scale, digits)} {unit}",
            value=value * scale,
            unit=unit,
            period=period,
            source="Tính từ dữ liệu của bản phân tích",
            meaning=meaning,
            tone=tone,
        )

    kind = p.get("company_type", "NON_FINANCIAL")
    bank, financial = kind == "BANK", kind in ("BANK", "SECURITIES", "INSURANCE")
    add("summary", "Doanh nghiệp", p.get("name", row.ticker))
    add("summary", "Mã cổ phiếu", row.ticker)
    add("summary", "Xếp hạng hệ thống", p["rating"])
    metric(
        "summary",
        "Điểm tổng hợp",
        p.get("total_score"),
        "điểm",
        "Thang điểm tối đa 100",
    )
    add(
        "summary",
        "Lý do xếp hạng",
        p.get("reason", "Chưa có diễn giải xếp hạng trong bản lưu."),
    )
    add("summary", "Kỳ lợi nhuận dùng định giá", p.get("financial_period", "Chưa có"))
    add("summary", "Phiên giá tham chiếu", p.get("session", "Chưa có"))
    metric("summary", "Giá tham chiếu", p.get("price"), "đ/cp", p.get("session"))
    rows = sorted(
        raw.get("financials", []), key=lambda r: r.get("index", r.get("year", 0))
    )
    frame = pd.DataFrame(rows)
    ratios = pd.DataFrame()
    if not frame.empty:
        frame = frame.set_index("index" if "index" in frame else "year")
        frame.index = frame.index.astype(int)
        fin = StandardFinancials(row.ticker, frame, "BCTC chuẩn hóa của bản phân tích")
        ratios = compute_ratios(fin, kind)
        # Keep the preceding balance sheet for opening/closing averages, then
        # show only the last five years. Do not approximate the first chart year.
        frame, ratios = frame.tail(5), ratios.tail(5)
        years = list(frame.index)
        last_year = int(years[-1])
        income_key = "total_operating_income" if bank else "revenue"
        income_label = "Tổng thu nhập hoạt động" if bank else "Doanh thu"
        selected = [
            (income_key, income_label),
            ("net_income_parent", "LNST cổ đông công ty mẹ"),
        ]
        growth_series = []
        for field, label in selected:
            if field not in frame:
                continue
            points = [
                {"label": str(int(y)), "value": float(v) / 1e9}
                for y, v in frame[field].items()
                if finite(v)
            ]
            if len(points) >= 2:
                growth_series.append({"name": label, "points": points})
            for y, value in frame[field].items():
                metric("growth", label, value, "tỷ VND", f"FY{int(y)}")
            series = frame[field].dropna()
            if len(series) >= 2:
                a, b = float(series.iloc[-2]), float(series.iloc[-1])
                if a > 0 and int(series.index[-1]) - int(series.index[-2]) == 1:
                    rate = b / a - 1
                    metric(
                        "growth",
                        label + " tăng trưởng năm gần nhất",
                        rate,
                        "%",
                        f"FY{last_year}",
                        "Tăng trưởng một năm không chứng minh xu hướng bền vững.",
                        "positive"
                        if rate > 0
                        else "negative"
                        if rate < 0
                        else "neutral",
                    )
                a, b = float(series.iloc[0]), float(series.iloc[-1])
                duration = int(series.index[-1]) - int(series.index[0])
                if a > 0 and b > 0 and duration > 0:
                    metric(
                        "growth",
                        label + " CAGR",
                        (b / a) ** (1 / duration) - 1,
                        "%",
                        f"FY{int(series.index[0])}–FY{int(series.index[-1])}",
                        "CAGR phản ánh hai đầu kỳ, có thể che khuất biến động giữa kỳ.",
                    )
        if growth_series:
            charts.append(
                {
                    "key": "growth",
                    "title": "Diễn biến kết quả kinh doanh",
                    "unit": "tỷ VND",
                    "series": growth_series,
                    "note": "BCTC năm trong bản phân tích; khoảng trống là dữ liệu thiếu. Mỗi chỉ tiêu dùng thang riêng để nhìn rõ xu hướng.",
                }
            )
        ratio_keys = (
            [
                "roe",
                "roa",
                "nim",
                "cir",
                "credit_cost",
                "ldr",
                "equity_to_assets",
                "loan_growth",
            ]
            if bank
            else ["roe", "roa"]
            if financial
            else [
                "gross_margin",
                "net_margin",
                "roe",
                "roa",
                "cfo_to_ni",
                "debt_to_equity",
                "current_ratio",
                "interest_coverage",
            ]
        )
        for key in ratio_keys:
            if key not in ratios or ratios[key].dropna().empty:
                continue
            valid = ratios[key].dropna()
            y, value = int(valid.index[-1]), float(valid.iloc[-1])
            label, fmt = RATIO_LABELS[key]
            unit = "%" if fmt == "pct" else "lần"
            meaning = {
                "roe": "ROE dùng vốn chủ sở hữu bình quân; cần đọc cùng đòn bẩy, không chỉ nhìn mức sinh lời.",
                "nim": "NIM xấp xỉ dùng tổng tài sản bình quân, không phải tài sản sinh lãi bình quân.",
                "cir": "CIR thấp hơn thường hỗ trợ hiệu quả chi phí; không tự chứng minh chất lượng tài sản.",
                "cfo_to_ni": "Đối chiếu lợi nhuận kế toán với tiền từ kinh doanh; biến động vốn lưu động có thể làm sai lệch một năm.",
                "ldr": "LDR xấp xỉ từ số dư cho vay/tiền gửi, không phải tỷ lệ LDR theo quy định giám sát.",
            }.get(
                key,
                "Cần xem xu hướng nhiều kỳ và đặc thù ngành; một tỷ số đơn lẻ chưa đủ kết luận.",
            )
            metric("quality", label, value, unit, f"FY{y}", meaning)
            if len(valid) >= 2 and unit == "%":
                metric(
                    "quality",
                    label + " kỳ trước",
                    float(valid.iloc[-2]),
                    unit,
                    f"FY{int(valid.index[-2])}",
                )
        quality_keys = (
            ["roe", "nim", "cir"]
            if bank
            else ["roe", "roa"]
            if financial
            else ["roe", "net_margin"]
        )
        quality_series = [
            {
                "name": RATIO_LABELS[k][0],
                "points": [
                    {"label": str(int(y)), "value": float(v) * 100}
                    for y, v in ratios[k].items()
                    if finite(v)
                ],
            }
            for k in quality_keys
            if k in ratios and len(ratios[k].dropna()) >= 2
        ]
        if quality_series:
            charts.append(
                {
                    "key": "quality",
                    "title": "Hiệu quả và chất lượng tài chính",
                    "unit": "%",
                    "series": quality_series,
                    "note": "Chỉ số tính từ BCTC chuẩn hóa. NIM ngân hàng là xấp xỉ; ROE dùng vốn bình quân.",
                }
            )
        if not financial:
            for field, label in [
                ("cfo", "Dòng tiền kinh doanh"),
                ("capex", "Chi đầu tư tài sản cố định"),
            ]:
                if field in frame:
                    metric(
                        "quality",
                        label,
                        float(frame[field].iloc[-1]),
                        "tỷ VND",
                        f"FY{last_year}",
                    )
        for field, label in [
            ("total_assets", "Tổng tài sản"),
            ("equity", "Vốn chủ sở hữu"),
        ]:
            if field in frame:
                metric(
                    "quality",
                    label,
                    float(frame[field].iloc[-1]),
                    "tỷ VND",
                    f"FY{last_year}",
                )
    else:
        last_year = None
    v = p.get("valuation", {})
    for key, label in [("bear", "Bi quan"), ("base", "Cơ sở"), ("bull", "Lạc quan")]:
        metric(
            "valuation",
            "Giá mục tiêu " + label.lower(),
            v.get("target", {}).get(key),
            "đ/cp",
            p.get("session"),
        )
    metric(
        "valuation",
        "Upside cơ sở",
        v.get("upside"),
        "%",
        p.get("session"),
        "Là chênh lệch với giá tham chiếu theo giả định, không phải lợi nhuận cam kết.",
    )
    add("valuation", "Độ tin cậy định giá", v.get("confidence", "Chưa đủ"))
    add(
        "valuation",
        "Giới hạn phương pháp",
        v.get("confidence_reason", "Chưa đủ dữ liệu"),
    )
    for method in v.get("methods", []):
        if method.get("weight", 0) <= 0:
            continue
        metric(
            "valuation",
            method["label"] + " — mục tiêu cơ sở",
            method.get("values", {}).get("base"),
            "đ/cp",
            p.get("financial_period"),
        )
        metric(
            "valuation",
            method["label"] + " — trọng số",
            method["weight"],
            "%",
            "Giả định hệ thống",
        )
    assumption_names = {
        "ke": "Chi phí vốn chủ sở hữu",
        "ke_capm": "Chi phí vốn theo CAPM (trước mức sàn)",
        "ke_floor": "Mức sàn chi phí vốn đang áp dụng",
        "wacc": "Chi phí vốn bình quân",
        "growth": "Tăng trưởng lợi nhuận giả định",
        "terminal_growth": "Tăng trưởng dài hạn",
        "bank_ke": "Chi phí vốn ngân hàng (gồm phần bù rủi ro)",
        "bank_roe": "ROE ngân hàng dùng định giá",
        "bank_g": "Tăng trưởng dài hạn ngân hàng",
    }
    for key, label in assumption_names.items():
        metric(
            "valuation",
            label,
            v.get("assumptions", {}).get(key),
            "%",
            "Giả định, không phải kết quả thực tế",
        )
    scenario_points = [
        {"label": label, "value": float(v["target"][key])}
        for key, label in [("bear", "Bi quan"), ("base", "Cơ sở"), ("bull", "Lạc quan")]
        if finite(v.get("target", {}).get(key))
    ]
    if scenario_points:
        charts.append(
            {
                "key": "valuation",
                "title": "Ba kịch bản định giá",
                "unit": "đ/cp",
                "reference": p.get("price"),
                "series": [
                    {"name": "Giá mục tiêu hệ thống", "points": scenario_points}
                ],
                "note": "Đối chiếu với giá tham chiếu của cùng bản phân tích. Kịch bản không có xác suất do AI gán.",
            }
        )
    peers = [
        r
        for r in raw.get("peers", [])
        if r.get("symbol") != row.ticker
        and r.get("kind") == kind
        and r.get("session") == p.get("session")
    ]
    allowed = set(p.get("peer_comparison", {}).get("peer_symbols", []))
    peers = [r for r in peers if r.get("symbol") in allowed]
    peer_points = []
    for key, field in [("pe", "eps"), ("pb", "bvps")]:
        comparable = [
            r
            for r in peers
            if finite(r.get(key))
            and r[key] > 0
            and (
                r.get("ni_period") == p.get("financial_period")
                if key == "pe"
                else r.get("equity_period") == last_year
            )
        ]
        denominator = v.get("per_share", {}).get(field)
        if (
            len(comparable) >= 5
            and finite(denominator)
            and denominator > 0
            and finite(p.get("price"))
        ):
            own, median = (
                p["price"] / denominator,
                statistics.median(r[key] for r in comparable),
            )
            metric("peers", key.upper() + " doanh nghiệp", own, "lần", p.get("session"))
            metric(
                "peers",
                key.upper() + " trung vị nhóm cùng kỳ",
                median,
                "lần",
                p.get("session"),
            )
            add(
                "peers",
                "Nhóm đối chiếu " + key.upper(),
                ", ".join(r["symbol"] for r in comparable),
                source="Nhóm so sánh của bản phân tích",
            )
            peer_points.extend(
                [
                    {"label": key.upper() + " doanh nghiệp", "value": own},
                    {"label": key.upper() + " trung vị", "value": median},
                ]
            )
    if peer_points:
        charts.append(
            {
                "key": "peers",
                "title": "Bội số định giá so với nhóm",
                "unit": "lần",
                "series": [{"name": "Bội số", "points": peer_points}],
                "note": "Chỉ đối chiếu nhóm cùng loại, cùng phiên và cùng kỳ lợi nhuận/vốn chủ sở hữu. Bội số cao/thấp không tự quyết định đắt/rẻ.",
            }
        )
    if not sections["peers"]:
        add(
            "peers",
            "Giới hạn so sánh",
            "Chưa đủ nhóm đối chiếu có cùng loại doanh nghiệp, kỳ và cơ sở tính; không kết luận vị thế cao/thấp hơn ngành.",
        )
    for value in p.get("thesis", []):
        if any(
            word in value.lower()
            for word in ("kỹ thuật", "ichimoku", "macd", "rsi", "ema")
        ):
            add("technical", "Quan sát kỹ thuật đã lưu", value)
    if not sections["technical"]:
        add(
            "technical",
            "Giới hạn kỹ thuật",
            "Bản phân tích chưa có luận điểm kỹ thuật đủ để diễn giải; không suy ra điểm mua hoặc giá hỗ trợ mới.",
        )
    for value in p.get("risks", []):
        add("risks", "Rủi ro trong bản phân tích", value, tone="caution")
    if not sections["risks"]:
        add(
            "risks",
            "Điều kiện cần theo dõi",
            "Theo dõi sự nhất quán của lợi nhuận, chất lượng tài chính và giả định định giá trong kỳ công bố tiếp theo; chưa có bằng chứng về sự kiện tương lai cụ thể.",
            tone="caution",
        )
    if kind in ("SECURITIES", "INSURANCE"):
        add(
            "limitations",
            "Giới hạn chỉ số chuyên ngành",
            "Chưa đủ chỉ tiêu chi tiết để kết luận về danh mục tự doanh, dư nợ margin hoặc dự phòng, bồi thường và khả năng thanh toán bảo hiểm. Không áp dụng máy móc tỷ số dòng tiền và nợ vay của doanh nghiệp sản xuất.",
        )
    if kind == "REAL_ESTATE":
        add(
            "risks",
            "Đặc thù cần kiểm chứng",
            "Cần kiểm chứng tiến độ ghi nhận doanh thu, khả năng chuyển hàng tồn kho thành tiền và tình trạng pháp lý từ nguồn công bố. Dữ liệu hiện có không xác nhận tiến độ hay pháp lý của từng dự án.",
            tone="caution",
        )
    for value in [p.get("disclaimer", ""), *p.get("mapping_notes", [])[:4]]:
        if value:
            add("limitations", "Giới hạn dữ liệu", value)
    add(
        "limitations",
        "Cách đọc báo cáo",
        "Diễn giải dữ liệu đã công bố; không xác nhận lợi thế đầu tư, không thay thế việc kiểm chứng BCTC gốc. Quan hệ giữa chỉ tiêu là phân tích điều kiện, không chứng minh quan hệ nhân quả.",
    )
    result = {
        "version": VERSION,
        "analysis_id": row.id,
        "ticker": row.ticker,
        "company_type": kind,
        "facts": facts,
        "section_facts": sections,
        "charts": charts,
        "sources": p.get("sources", []),
        "summary": {
            "rating": p["rating"],
            "score": p.get("total_score"),
            "price": p.get("price"),
            "target": v.get("target", {}).get("base"),
            "upside": v.get("upside"),
            "session": p.get("session"),
            "period": p.get("financial_period"),
        },
    }
    result["hash"] = hashlib.sha256(
        json.dumps(result, sort_keys=True, ensure_ascii=False, allow_nan=False).encode()
    ).hexdigest()
    return result
