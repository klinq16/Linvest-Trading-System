import json
from typing import Annotated
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from stock_platform.core.settings import settings
from stock_platform.integrations.ssi import SSIError, ssi
from stock_platform.modules.financials.service import active_dataset, get_symbol
from stock_platform.modules.reports.builder import ReportOptions, build_report
from stock_platform.modules.reports.snapshot import (
    read_pdf,
    read_report,
    save_pdf,
    save_report,
)
from stock_platform.modules.technicals.indicators import analyze_bars
from stock_platform.modules.technicals.risk import (
    STORED_SOURCE,
    market_context,
    stock_risk,
    stored_bars,
)
from stock_platform.persistence.database import get_session

router = APIRouter(prefix="/api/v1")
Db = Annotated[Session, Depends(get_session)]


def stored_report(identifier, db):
    try:
        return read_report(identifier, db)
    except TimeoutError:
        raise HTTPException(
            410, "Báo cáo hết hạn sau 24 giờ. Hãy tạo bản mới."
        ) from None
    except (ValueError, FileNotFoundError):
        raise HTTPException(404, "Không tìm thấy báo cáo.") from None


@router.post("/stocks/{ticker}/report")
def create_report(ticker: str, options: ReportOptions, db: Db):
    ds = active_dataset(db)
    if not ds:
        raise HTTPException(503, "Chưa nhập dữ liệu.")
    symbol = get_symbol(db, ticker, ds)
    if not symbol:
        raise HTTPException(404, "Không tìm thấy mã cổ phiếu.")
    return save_report(build_report(db, symbol, ds, options), db)


@router.get("/reports/{identifier}")
def report(identifier: str, db: Db):
    return stored_report(identifier, db)


@router.get("/reports/{identifier}/pdf")
def report_pdf(identifier: str, db: Db):
    data = stored_report(identifier, db)
    pdf = read_pdf(identifier, db)
    # Release the connection while Chromium fetches the snapshot in another request.
    db.rollback()
    if pdf is None:
        url = f"{settings.report_web_origin.rstrip('/')}/report/{data['profile']['ticker']}?snapshot={identifier}&render=1"
        request = Request(
            settings.pdf_renderer_url.rstrip("/") + "/render",
            data=json.dumps({"url": url}).encode(),
            headers={
                "Content-Type": "application/json",
                "Authorization": "Bearer "
                + settings.pdf_renderer_token.get_secret_value(),
            },
            method="POST",
        )
        try:
            with urlopen(request, timeout=90) as response:
                pdf = response.read(4 * 1024 * 1024 + 1)
            if not pdf.startswith(b"%PDF-") or len(pdf) > 4 * 1024 * 1024:
                raise ValueError("Invalid PDF")
        except (HTTPError, URLError, TimeoutError, ValueError):
            raise HTTPException(
                503,
                "Chưa xuất được PDF. Kiểm tra dịch vụ PDF hoặc dùng In / Lưu PDF trên trình duyệt.",
            ) from None
        save_pdf(identifier, pdf, db)
    return Response(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{data["profile"]["ticker"]}_research.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/stocks/{ticker}/technical")
def technical(ticker: str, db: Db):
    import re

    if not re.fullmatch(r"[A-Za-z0-9]{2,12}", ticker):
        raise HTTPException(422, "Mã cổ phiếu không hợp lệ.")
    # Stored bars (~3 years) load instantly and give EMA200/MACD enough history.
    stored = stored_bars(db, ticker.upper())
    if stored:
        payload = {
            "bars": stored,
            "source": STORED_SOURCE,
            "basis": "Giá ngày SSI đã lưu; đã điều chỉnh chia tách/cổ tức cổ phiếu (đối chiếu mẫu VN30, xem docs/market-rule-backtests.md).",
            "stale": False,
        }
    else:
        try:
            payload = ssi.prices(ticker.upper(), 400)
        except SSIError as error:
            raise HTTPException(503, error.message) from None
    return {
        **analyze_bars(payload["bars"]),
        "bars": payload["bars"],
        "source": payload["source"],
        "basis": payload["basis"],
        "stale": payload["stale"],
    }


@router.get("/stocks/{ticker}/risk")
def risk(ticker: str, db: Db):
    """Volatility, drawdown, liquidity and beta from SSI daily prices."""
    import re

    if not re.fullmatch(r"[A-Za-z0-9]{2,12}", ticker):
        raise HTTPException(422, "Mã cổ phiếu không hợp lệ.")
    ticker = ticker.upper()
    notes, summary = [], None

    def load(code):
        # Prefer bars already stored by the research sync; fall back to live SSI.
        stored = stored_bars(db, code)
        if stored:
            return {
                "bars": stored,
                "source": STORED_SOURCE,
                "basis": "Giá ngày SSI đã lưu; đã điều chỉnh chia tách/cổ tức cổ phiếu (đối chiếu mẫu VN30, xem docs/market-rule-backtests.md).",
                "stale": False,
            }
        return ssi.prices(code, 1100)

    try:
        payload = load(ticker)
    except SSIError as error:
        raise HTTPException(503, error.message) from None
    benchmark = {"bars": []}
    try:
        benchmark = load("VNINDEX")
    except SSIError as error:
        notes.append("VN-Index: " + error.message)
    try:
        summary = ssi.index("VNINDEX")
    except SSIError as error:
        notes.append("Độ rộng thị trường: " + error.message)
    dataset = active_dataset(db)
    symbol = get_symbol(db, ticker, dataset) if dataset else None
    return {
        "ticker": ticker,
        **stock_risk(payload["bars"], benchmark["bars"], symbol.exchange if symbol else None),
        "market": market_context(benchmark["bars"], summary),
        "source": payload["source"],
        "basis": payload["basis"],
        "stale": payload["stale"] or bool(benchmark.get("stale")),
        "notes": notes,
    }
