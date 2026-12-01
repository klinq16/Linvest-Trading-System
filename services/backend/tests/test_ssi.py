import time

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from stock_platform.api.main import app
from stock_platform.api import ssi as routes
from stock_platform.integrations.ssi import SSIClient, SSIError, numeric


def token():
    return {
        "accessToken": "test-access-token",
        "expiresAt": (time.time() + 3600) * 1000,
    }


def test_auth_token_reused_and_index_normalized():
    calls = []

    def handle(request):
        calls.append(request.url.path)
        if request.url.path.endswith("auth/token"):
            return httpx.Response(200, json=token())
        assert request.headers["Authorization"] == "Bearer test-access-token"
        return httpx.Response(
            200,
            json=[
                {
                    "tradingDate": "2026/11/27",
                    "indexValue": "1653.9",
                    "indexChangePercentage": "1.49",
                }
            ],
        )

    client = SSIClient("test-key", "test-secret", httpx.MockTransport(handle))
    a = client.index()
    assert a["price"] == 1653.9 and a["change_percent"] == 1.49
    assert a["as_of"] == "2026-11-27" and a["mode"] == "rest_polling"
    assert client.index() == a
    assert len(calls) == 2


def test_prices_follow_pages_filter_zero_and_sort():
    def handle(request):
        if request.url.path.endswith("auth/token"):
            return httpx.Response(200, json=token())
        page = request.url.params["pageIndex"]
        rows = (
            [
                {"tradingDate": "2026/11/27", "close": "100"},
                {"tradingDate": "2026/11/25", "close": "0"},
            ]
            if page == "1"
            else [{"tradingDate": "2026/11/26", "close": "90"}]
        )
        return httpx.Response(200, json={"data": rows, "pagesCount": 2})

    client = SSIClient("key", "secret", httpx.MockTransport(handle))
    result = client.prices("FPT")
    assert [b["close"] for b in result["bars"]] == [90, 100]
    assert result["as_of"] == "2026-11-27"
    assert numeric("nan") is None and numeric(None) is None


def test_upstream_failure_preserves_snapshot_with_stale_label():
    failing = False

    def handle(request):
        if request.url.path.endswith("auth/token"):
            return httpx.Response(200, json=token())
        if failing:
            return httpx.Response(429, json={"msg": "PRIVATE-SHOULD-NOT-ECHO"})
        return httpx.Response(
            200, json=[{"indexValue": "10", "tradingDate": "2026/11/27"}]
        )

    client = SSIClient("key", "secret", httpx.MockTransport(handle))
    client.rate_limit_delays = ()
    first = client.index()
    client.cache["index"] = (-100, client.cache["index"][1])
    failing = True
    stale = client.index()
    assert stale["stale"] and stale["price"] == first["price"]
    assert "PRIVATE-SHOULD-NOT-ECHO" not in stale["note"]


def test_auth_failure_does_not_echo_provider_response():
    client = SSIClient(
        "key",
        "private-secret",
        httpx.MockTransport(
            lambda _: httpx.Response(403, json={"msg": "private-secret"})
        ),
    )
    with pytest.raises(SSIError) as result:
        client.index()
    assert "private-secret" not in str(result.value)


def test_local_config_validates_before_saving_and_returns_no_secrets(
    monkeypatch, tmp_path
):
    class Candidate:
        def __init__(self, *_):
            pass

        def index(self):
            return {"price": 123, "source": "SSI"}

    monkeypatch.setattr(routes, "SSIClient", Candidate)
    monkeypatch.setattr(routes, "BACKEND_ROOT", tmp_path)
    monkeypatch.setattr(routes.settings, "app_env", "development")
    monkeypatch.setattr(routes.settings, "ssi_api_key", SecretStr(""))
    monkeypatch.setattr(routes.settings, "ssi_api_secret", SecretStr(""))
    with TestClient(
        app, base_url="http://127.0.0.1:8100", client=("127.0.0.1", 50000)
    ) as client:
        response = client.post(
            "/api/v1/integrations/ssi/config",
            headers={"Origin": "http://127.0.0.1:3000"},
            json={
                "api_key": "sample-private-key",
                "api_secret": "sample-private-secret",
            },
        )
        assert response.status_code == 200
        assert "sample-private" not in response.text
        assert "sample-private-secret" in (tmp_path / ".env").read_text()


def test_config_rejects_remote_origin_production_and_redacts_validation(monkeypatch):
    payload = {"api_key": "example-key", "api_secret": "example-secret"}
    monkeypatch.setattr(routes.settings, "app_env", "development")
    with TestClient(
        app, base_url="http://127.0.0.1:8100", client=("127.0.0.1", 50000)
    ) as client:
        assert (
            client.post(
                "/api/v1/integrations/ssi/config",
                headers={"Origin": "https://evil.example"},
                json=payload,
            ).status_code
            == 403
        )
        monkeypatch.setattr(routes.settings, "app_env", "production")
        assert (
            client.post(
                "/api/v1/integrations/ssi/config",
                headers={"Origin": "http://127.0.0.1:3000"},
                json=payload,
            ).status_code
            == 403
        )
        invalid = client.post(
            "/api/v1/integrations/ssi/config",
            json={"api_key": "private key with space", "api_secret": ""},
        )
        assert invalid.status_code == 422 and "private key" not in invalid.text


def test_rate_limit_is_retried_then_succeeds(monkeypatch):
    calls = {"n": 0}

    def handle(request):
        if request.url.path.endswith("auth/token"):
            return httpx.Response(200, json=token())
        calls["n"] += 1
        if calls["n"] < 3:
            return httpx.Response(429, json={})
        return httpx.Response(
            200, json=[{"indexValue": "10", "tradingDate": "2026/11/27"}]
        )

    monkeypatch.setattr("stock_platform.integrations.ssi.time.sleep", lambda s: None)
    client = SSIClient("key", "secret", httpx.MockTransport(handle))
    assert client.index()["price"] == 10
    assert calls["n"] == 3
