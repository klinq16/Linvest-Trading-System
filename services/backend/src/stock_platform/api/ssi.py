import threading
from datetime import datetime, timezone

from dotenv import set_key
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator

from stock_platform.core.settings import BACKEND_ROOT, settings
from stock_platform.integrations.ssi import INDICES, SSIClient, SSIError, ssi

router = APIRouter(prefix="/api/v1", tags=["SSI Market Data"])
config_lock = threading.Lock()
LOCAL_ORIGINS = {"http://127.0.0.1:3000", "http://localhost:3000"}


def local_setup(request: Request):
    return (
        settings.app_env == "development"
        and request.client is not None
        and request.client.host in ("127.0.0.1", "::1")
        and request.url.hostname in ("127.0.0.1", "localhost", "::1")
    )


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    api_key: SecretStr = Field(min_length=1, max_length=512)
    api_secret: SecretStr = Field(min_length=1, max_length=512)

    @field_validator("api_key", "api_secret")
    @classmethod
    def reject_control_chars(cls, value):
        if any(c.isspace() or ord(c) < 32 for c in value.get_secret_value()):
            raise ValueError("Không chấp nhận khoảng trắng trong key")
        return value


@router.get("/integrations/ssi/status")
def status(request: Request):
    return {
        "configured": ssi.configured,
        "state": "connected"
        if ssi.last_success and not ssi.last_error
        else "error"
        if ssi.last_error
        else "unverified"
        if ssi.configured
        else "not_configured",
        "last_success": ssi.last_success,
        "error": ssi.last_error,
        "local_setup_enabled": local_setup(request),
        "mode": "rest_polling",
    }


@router.post("/integrations/ssi/config")
def configure(body: Credentials, request: Request):
    if not local_setup(request) or request.headers.get("origin") not in LOCAL_ORIGINS:
        raise HTTPException(
            403,
            "Chỉ cho phép cấu hình SSI từ giao diện local của chủ ứng dụng. Production dùng secret môi trường.",
        )
    with config_lock:
        candidate = SSIClient(
            body.api_key.get_secret_value(), body.api_secret.get_secret_value()
        )
        try:
            index = candidate.index()
        except SSIError as error:
            raise HTTPException(error.status, error.message) from None
        # Save only after validating the candidate, and never change DB settings.
        path = BACKEND_ROOT / ".env"
        path.touch(exist_ok=True)
        set_key(str(path), "SSI_API_KEY", body.api_key.get_secret_value())
        set_key(str(path), "SSI_API_SECRET", body.api_secret.get_secret_value())
        settings.ssi_api_key, settings.ssi_api_secret = body.api_key, body.api_secret
        ssi.reset()
        ssi.last_success = (
            index.get("fetched_at") or datetime.now(timezone.utc).isoformat()
        )
        return {
            "configured": True,
            "verified": True,
            "index": index,
            "note": "Đã lưu trên backend local. Không lưu key trong browser hoặc database.",
        }


@router.get("/market/ssi")
def market():
    try:
        return ssi.index()
    except SSIError as error:
        raise HTTPException(error.status, error.message) from None


@router.get("/indices/{symbol}/summary")
def index_summary(symbol: str):
    if symbol not in INDICES:
        raise HTTPException(404, "Unsupported index")
    try:
        return ssi.index() if symbol == "VNINDEX" else ssi.index(symbol)
    except SSIError as error:
        raise HTTPException(error.status, error.message) from None


@router.get("/indices/{symbol}/prices")
def index_prices(symbol: str, days: int = Query(120, ge=7, le=730)):
    if symbol not in INDICES:
        raise HTTPException(404, "Unsupported index")
    try:
        return ssi.prices(symbol, days)
    except SSIError as error:
        raise HTTPException(error.status, error.message) from None


@router.get("/stocks/{ticker}/prices")
def prices(ticker: str, days: int = Query(120, ge=7, le=730)):
    if not ticker.isalnum() or not 2 <= len(ticker) <= 12:
        raise HTTPException(422, "Mã chứng khoán không hợp lệ.")
    try:
        return ssi.prices(ticker, days)
    except SSIError as error:
        raise HTTPException(error.status, error.message) from None
