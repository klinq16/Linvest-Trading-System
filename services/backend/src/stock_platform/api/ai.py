"""AI integration status and owner-local configuration; no secret in responses."""

import logging
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)

from stock_platform.api.local_config import LOCAL_ORIGINS, local_setup
from stock_platform.integrations import ai

router = APIRouter(
    prefix="/api/v1/integrations/ai", tags=["AI narrative configuration"]
)
log = logging.getLogger(__name__)


class AIConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")
    provider: Literal["openai", "gemini"]
    model: str = Field(default="", max_length=200, pattern=r"^[A-Za-z0-9_./:-]*$")
    enabled: bool = False
    api_key: SecretStr | None = Field(default=None, min_length=1, max_length=512)
    clear_api_key: bool = False

    @field_validator("api_key")
    @classmethod
    def clean_key(cls, value):
        if value and any(
            c.isspace() or not c.isascii() or ord(c) < 33
            for c in value.get_secret_value()
        ):
            raise ValueError("Key must contain printable characters without whitespace")
        return value

    @model_validator(mode="after")
    def consistent_key(self):
        if self.api_key is not None and self.clear_api_key:
            raise ValueError("Cannot set and clear a key together")
        return self


def require_owner(request):
    if not local_setup(request) or request.headers.get("origin") not in LOCAL_ORIGINS:
        raise HTTPException(
            403,
            "Chỉ chủ ứng dụng trên giao diện local được thay cấu hình AI. Bản deploy dùng secret môi trường.",
        )


def candidate(body):
    existing, _ = ai.provider_settings(body.provider)
    key = (
        SecretStr("")
        if body.clear_api_key
        else body.api_key
        if body.api_key is not None
        else existing
    )
    return key


@router.get("/status")
def status(request: Request):
    with ai.config_lock:
        return {**ai.public_status(), "local_setup_enabled": local_setup(request)}


@router.post("/config")
def configure(body: AIConfig, request: Request):
    require_owner(request)
    with ai.config_lock:
        key = candidate(body)
        if body.enabled and (not key.get_secret_value() or not body.model):
            raise HTTPException(422, "Cần có API key và tên model trước khi bật AI.")
        try:
            ai.save(body.provider, body.model, key, body.enabled)
        except OSError as exc:
            log.warning("AI config write failed (%s)", type(exc).__name__)
            raise HTTPException(
                503, "Chưa lưu được cấu hình AI. Kiểm tra quyền ghi file của backend."
            ) from None
        return {
            **ai.public_status(),
            "note": "Đã lưu cấu hình. Áp dụng cho lần cập nhật phân tích tiếp theo; chưa gọi AI sinh nhận định.",
        }


@router.post("/test")
def test_connection(body: AIConfig, request: Request):
    require_owner(request)
    with ai.config_lock:
        key = candidate(body).get_secret_value()
    if not key or not body.model:
        raise HTTPException(422, "Nhập API key và tên model để kiểm tra kết nối.")
    try:
        ai.verify(body.provider, body.model, key)
    except Exception as exc:  # noqa: BLE001 - optional external providers expose different errors
        code = getattr(exc, "status_code", None) or getattr(exc, "code", None)
        log.warning("AI connection check failed (%s)", type(exc).__name__)
        if code in (401, 403):
            raise HTTPException(
                400, "Key không hợp lệ hoặc chưa có quyền dùng model này."
            ) from None
        if code == 404:
            raise HTTPException(
                400, "Không tìm thấy model hoặc tài khoản chưa có quyền truy cập."
            ) from None
        if code == 429:
            raise HTTPException(
                429, "Nhà cung cấp đang giới hạn yêu cầu. Vui lòng thử lại sau."
            ) from None
        raise HTTPException(
            502,
            "Chưa kiểm tra được kết nối AI. Kiểm tra key, model và kết nối tới nhà cung cấp.",
        ) from None
    return {
        "verified": True,
        "provider": body.provider,
        "model": body.model,
        "note": "Đã xác thực key và truy cập được thông tin model. Chưa sinh nhận định hoặc lưu thay đổi.",
    }
