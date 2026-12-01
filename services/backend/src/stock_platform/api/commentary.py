"""Read cached research; generation requires the web server's private credential."""

import hmac
import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from stock_platform.api.fundamental import dataset
from stock_platform.core.settings import settings
from stock_platform.modules.fundamental import commentary
from stock_platform.modules.fundamental.results import (
    latest_statement,
    present_analysis,
)
from stock_platform.persistence.database import get_session

router = APIRouter(prefix="/api/v1/stocks/{ticker}/research-commentary")
Db = Annotated[Session, Depends(get_session)]


class GenerateBody(BaseModel):
    analysis_id: str = Field(pattern=r"^[a-f0-9]{32}$")


def current(db, ticker):
    if not re.fullmatch(r"[A-Z0-9]{2,12}", ticker):
        raise HTTPException(404, "Mã cổ phiếu không hợp lệ.")
    ds = dataset(db, ticker)
    row = db.scalar(latest_statement(ds.id, ticker))
    if row is None:
        raise HTTPException(
            409, "Chưa có bản phân tích cơ bản. Cần cập nhật phân tích trước."
        )
    return row


@router.get("")
def read(ticker: str, db: Db, response: Response):
    response.headers["Cache-Control"] = "no-store"
    row = current(db, ticker.upper())
    result = commentary.existing(db, row.id)
    if result is None:
        result = commentary.draft(row)
    state = present_analysis(db, row, ticker)
    return {
        **result,
        "analysis_status": state["status"],
        "analysis_message": state.get("message"),
    }


@router.post("")
def create(
    ticker: str, body: GenerateBody, request: Request, db: Db, response: Response
):
    token = settings.research_generation_token.get_secret_value()
    if not token or not hmac.compare_digest(
        request.headers.get("authorization", "").encode(), ("Bearer " + token).encode()
    ):
        raise HTTPException(403, "Yêu cầu tạo nhận định phải đi qua ứng dụng web.")
    row = current(db, ticker.upper())
    if row.id != body.analysis_id:
        raise HTTPException(
            409, "Đã có bản phân tích mới. Tải lại trang trước khi tạo."
        )
    prior = commentary.existing(db, row.id)
    if prior:
        response.headers["Cache-Control"] = "no-store"
        return prior
    if present_analysis(db, row, ticker)["status"] != "ready":
        raise HTTPException(
            409,
            "Dữ liệu phân tích đã cũ hoặc chưa sẵn sàng. Cần cập nhật dữ liệu trước.",
        )
    db.commit()
    try:
        response.headers["Cache-Control"] = "no-store"
        return commentary.generate(body.analysis_id)
    except commentary.GenerationError as exc:
        raise HTTPException(exc.code, exc.message) from None
