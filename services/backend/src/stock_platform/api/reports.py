import json
from uuid import uuid4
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
    read_report,
    report_path,
    save_report,
)
from stock_platform.modules.technicals.indicators import analyze_bars
from stock_platform.persistence.database import get_session

router = APIRouter(prefix="/api/v1")


def stored_report(identifier):
    try:
        return read_report(identifier)
    except TimeoutError:
        raise HTTPException(
            410, "Báo cáo hết hạn sau 24 giờ. Hãy tạo bản mới."
        ) from None
    except (ValueError, FileNotFoundError):
        raise HTTPException(404, "Không tìm thấy báo cáo.") from None


@router.post("/stocks/{ticker}/report")
def create_report(
    ticker: str, options: ReportOptions, db: Session = Depends(get_session)
):
    ds = active_dataset(db)
    if not ds:
        raise HTTPException(503, "Chưa nhập dữ liệu.")
    symbol = get_symbol(db, ticker, ds)
    if not symbol:
        raise HTTPException(404, "Không tìm thấy mã cổ phiếu.")
    return save_report(build_report(db, symbol, ds, options))


@router.get("/reports/{identifier}")
def report(identifier: str):
    return stored_report(identifier)


@router.get("/reports/{identifier}/pdf")
def report_pdf(identifier: str):
    data = stored_report(identifier)
    # A fresh cache namespace avoids returning PDFs with the previous branding.
    path = report_path(identifier, ".linvest.pdf")
    if path.is_file():
        pdf = path.read_bytes()
    else:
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
                pdf = response.read(25 * 1024 * 1024)
            if not pdf.startswith(b"%PDF-"):
                raise ValueError("Invalid PDF")
        except (HTTPError, URLError, TimeoutError, ValueError):
            raise HTTPException(
                503,
                "Chưa xuất được PDF. Kiểm tra dịch vụ PDF hoặc dùng In / Lưu PDF trên trình duyệt.",
            ) from None
        temporary = path.with_suffix(f".{uuid4().hex}.tmp")
        temporary.write_bytes(pdf)
        temporary.replace(path)
    return Response(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{data["profile"]["ticker"]}_research.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/stocks/{ticker}/technical")
def technical(ticker: str):
    import re

    if not re.fullmatch(r"[A-Za-z0-9]{2,12}", ticker):
        raise HTTPException(422, "Mã cổ phiếu không hợp lệ.")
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
