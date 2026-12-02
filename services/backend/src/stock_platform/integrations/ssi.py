"""SSI v3 read-only market adapter. Secrets/tokens never enter API responses."""

import math
import threading
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx

from stock_platform.core.settings import settings

INDICES = {"VNINDEX": "VN-Index", "HNXINDEX": "HNX-Index", "UPCOMINDEX": "UPCoM-Index"}


class SSIError(Exception):
    def __init__(self, message: str, status: int = 502):
        self.message, self.status = message, status
        super().__init__(message)


def numeric(value):
    try:
        result = float(value)
        return result if math.isfinite(result) else None
    except (ValueError, TypeError):
        return None


class SSIClient:
    def __init__(self, api_key=None, api_secret=None, transport=None):
        self.api_key = api_key
        self.api_secret = api_secret
        self.transport = transport
        self.lock = threading.RLock()
        self.token = None
        self.expires = 0.0
        self.cache = {}
        self.last_error = None
        self.last_success = None

    @property
    def configured(self):
        return bool(self.credentials()[0] and self.credentials()[1])

    def credentials(self):
        return (
            self.api_key
            if self.api_key is not None
            else settings.ssi_api_key.get_secret_value(),
            self.api_secret
            if self.api_secret is not None
            else settings.ssi_api_secret.get_secret_value(),
        )

    def reset(self):
        with self.lock:
            self.token, self.expires = None, 0
            self.cache.clear()
            self.last_success, self.last_error = None, None

    # Waits (seconds) before each retry after HTTP 429; empty disables retrying.
    rate_limit_delays = (1.0, 2.0, 4.0)

    def request(self, route, params=None, retry_auth=True):
        for delay in (*self.rate_limit_delays, None):
            try:
                return self._request_once(route, params, retry_auth)
            except SSIError as error:
                if error.status != 429 or delay is None:
                    raise
                time.sleep(delay)

    def _request_once(self, route, params=None, retry_auth=True):
        if not self.configured:
            raise SSIError("Chưa cấu hình API key SSI trên server.", 503)
        try:
            with httpx.Client(
                base_url="https://api.ssi.com.vn/api/v3/",
                timeout=15,
                transport=self.transport,
                headers={"Content-Type": "application/json"},
            ) as client:
                if not self.token or self.expires <= time.time() + 30:
                    key, secret = self.credentials()
                    response = client.post(
                        "auth/token", json={"apiKey": key, "apiSecret": secret}
                    )
                    if response.status_code != 200:
                        raise SSIError(
                            "SSI từ chối xác thực. Kiểm tra key/secret và quyền Market Data.",
                            401,
                        )
                    auth = response.json()
                    if not auth.get("accessToken"):
                        raise SSIError("SSI không trả access token hợp lệ.")
                    self.token = auth["accessToken"]
                    self.expires = float(auth.get("expiresAt", 0)) / 1000
                response = client.get(
                    route,
                    params=params,
                    headers={"Authorization": "Bearer " + self.token},
                )
                if response.status_code == 401 and retry_auth:
                    self.token = None
                    return self._request_once(route, params, False)
                if response.status_code == 429:
                    raise SSIError("SSI đang giới hạn lượt gọi. Chờ rồi thử lại.", 429)
                if response.status_code in (401, 403):
                    raise SSIError("Key SSI chưa có quyền truy cập dữ liệu này.", 403)
                if response.status_code == 204:
                    return []
                if response.status_code != 200:
                    raise SSIError(
                        f"SSI chưa trả dữ liệu hợp lệ (HTTP {response.status_code})."
                    )
                return response.json()
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            raise SSIError(
                "Chưa kết nối được SSI hoặc dữ liệu trả về chưa hợp lệ. Thử lại sau."
            ) from None

    def cached(self, key, loader, ttl=30):
        with self.lock:
            previous = self.cache.get(key)
            if previous and time.monotonic() - previous[0] < ttl:
                return {**previous[1], "stale": False}
            try:
                value = loader()
                self.last_success = datetime.now(timezone.utc).isoformat()
                self.last_error = None
                result = {
                    **value,
                    "fetched_at": self.last_success,
                    "source": "SSI FastConnect v3 REST",
                    "mode": "rest_polling",
                }
                self.cache[key] = (time.monotonic(), result)
                return {**result, "stale": False}
            except SSIError as error:
                self.last_error = error.message
                if previous:
                    return {**previous[1], "stale": True, "note": error.message}
                raise

    def index(self, symbol="VNINDEX"):
        symbol = symbol.upper()
        if symbol not in INDICES:
            raise SSIError("Unsupported market index", 422)

        def load():
            data = self.request("data/indexSummary", {"index": symbol})
            if not isinstance(data, list) or not data:
                raise SSIError("SSI chưa có dữ liệu VN-Index trong phản hồi.")
            row = max(data, key=lambda r: r.get("tradingDate", ""))
            if numeric(row.get("indexValue")) is None:
                raise SSIError("Giá trị VN-Index từ SSI chưa hợp lệ.")
            return {
                "symbol": symbol,
                "price": numeric(row.get("indexValue")),
                "change": numeric(row.get("indexChange")),
                "change_percent": numeric(row.get("indexChangePercentage")),
                "as_of": (row.get("tradingDate") or "").replace("/", "-"),
                "volume": numeric(row.get("totalTrade")),
                "value": numeric(row.get("totalTradeValue")),
                "advances": numeric(row.get("totalAdvanceStock")),
                "declines": numeric(row.get("totalDeclineStock")),
                "unchanged": numeric(row.get("totalNoChangeStock")),
            }

        return self.cached("index" if symbol == "VNINDEX" else ("index", symbol), load)

    def security(self, symbol):
        def load():
            data = self.request("data/securitiesByBoard", {"symbol": symbol.upper()})
            rows = data if isinstance(data, list) else []
            row = next((r for r in rows if r.get("symbol") == symbol.upper()), None)
            if row is None:
                raise SSIError("SSI chưa trả thông tin số cổ phiếu cho mã này.")
            shares = numeric(row.get("listedShare"))
            return {
                "symbol": symbol.upper(),
                "shares": shares if shares and shares > 0 else None,
            }

        return self.cached(("security", symbol.upper()), load, ttl=3600)

    def prices(self, symbol, days=120):
        symbol = symbol.upper()

        def load():
            today = datetime.now(ZoneInfo("Asia/Saigon"))
            params = {
                "index" if symbol in INDICES else "symbol": symbol,
                "from": (today - timedelta(days=days)).strftime("%Y/%m/%d"),
                "to": today.strftime("%Y/%m/%d"),
                "pageIndex": 1,
                "pageSize": 100,
            }
            rows = []
            # SSI long-range pages can overlap or omit sessions. Small date windows
            # fit within one normal page; keep pagination for unusual responses.
            start = today - timedelta(days=days)
            while start <= today:
                end = min(today, start + timedelta(days=89))
                params["from"], params["to"] = (
                    start.strftime("%Y/%m/%d"),
                    end.strftime("%Y/%m/%d"),
                )
                for page in range(1, 12):
                    params["pageIndex"] = page
                    payload = self.request("data/securitiesSummary", params)
                    if isinstance(payload, dict) and str(payload.get("code")) == "204":
                        break
                    if isinstance(payload, list) and not payload:
                        break
                    if not isinstance(payload, dict) or not isinstance(
                        payload.get("data"), list
                    ):
                        raise SSIError("Lịch sử giá SSI chưa đúng cấu trúc.")
                    rows.extend(payload["data"])
                    if page >= int(payload.get("pagesCount") or 1):
                        break
                else:
                    raise SSIError(
                        "Lịch sử SSI vượt giới hạn phân trang; chọn khoảng ngắn hơn."
                    )
                start = end + timedelta(days=1)
            bars = {}
            for row in rows:
                close = numeric(row.get("close"))
                if close is None or close <= 0:
                    continue
                date = row.get("tradingDate", "").replace("/", "-")
                bars[date] = {
                    "time": date,
                    "open": numeric(row.get("open")),
                    "high": numeric(row.get("high")),
                    "low": numeric(row.get("low")),
                    "close": close,
                    "volume": numeric(row.get("totalMatch")),
                    "change_percent": numeric(row.get("priceChangePercentage")),
                }
            ordered = [bars[d] for d in sorted(bars)]
            return {
                "symbol": symbol,
                "bars": ordered,
                "as_of": ordered[-1]["time"] if ordered else None,
                "basis": "Chỉ số thị trường theo SSI securitiesSummary."
                if symbol in INDICES
                else "Giá ngày từ SSI securitiesSummary; đã điều chỉnh chia tách/cổ tức cổ phiếu (đối chiếu mẫu VN30: không có phiên giảm vượt biên độ sàn).",
            }

        return self.cached((symbol, days), load, ttl=60)


ssi = SSIClient()
