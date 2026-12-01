"""Owner configuration persists safely and never generates analysis."""

from unittest.mock import MagicMock

import pytest
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from pydantic import SecretStr

from stock_platform.api.main import app
from stock_platform.core.settings import settings
from stock_platform.integrations import ai


@pytest.fixture
def owner(tmp_path, monkeypatch):
    monkeypatch.setattr(ai, "BACKEND_ROOT", tmp_path)
    for name, value in {
        "app_env": "development",
        "llm_enabled": False,
        "llm_provider": "openai",
        "openai_api_key": SecretStr(""),
        "openai_model": "",
        "gemini_api_key": SecretStr("other-key"),
        "gemini_model": "other-model",
    }.items():
        monkeypatch.setattr(settings, name, value)
    (tmp_path / ".env").write_text(
        "DATABASE_URL=sentinel\nSSI_API_KEY=preserved\nGEMINI_API_KEY=other-key\n",
        encoding="utf-8",
    )
    with TestClient(
        app,
        base_url="http://127.0.0.1:8100",
        client=("127.0.0.1", 50000),
        headers={"Origin": "http://127.0.0.1:3000"},
    ) as client:
        yield client, tmp_path


def payload(**kwargs):
    return dict(
        provider="openai",
        model="test-model",
        enabled=True,
        api_key="test-secret",
        **kwargs,
    )


def test_save_preserves_other_settings_and_never_returns_key(owner, monkeypatch):
    client, root = owner
    verify = MagicMock()
    monkeypatch.setattr(ai, "verify", verify)
    response = client.post("/api/v1/integrations/ai/config", json=payload())
    assert response.status_code == 200
    assert "test-secret" not in response.text
    env = dotenv_values(root / ".env")
    assert env["DATABASE_URL"] == "sentinel"
    assert env["SSI_API_KEY"] == "preserved"
    assert env["GEMINI_API_KEY"] == "other-key"
    assert env["OPENAI_API_KEY"] == "test-secret"
    assert settings.llm_enabled
    verify.assert_not_called()
    response = client.get("/api/v1/integrations/ai/status")
    assert response.json()["providers"]["openai"]["has_key"]
    assert "test-secret" not in response.text and "other-key" not in response.text
    body = payload()
    body["api_key"] = None
    assert client.post("/api/v1/integrations/ai/config", json=body).status_code == 200
    assert settings.openai_api_key.get_secret_value() == "test-secret"
    body.update(clear_api_key=True, enabled=False)
    assert client.post("/api/v1/integrations/ai/config", json=body).status_code == 200
    assert not settings.openai_api_key.get_secret_value()
    assert not settings.llm_enabled


def test_test_connection_uses_candidate_without_saving(owner, monkeypatch):
    client, root = owner
    original = (root / ".env").read_bytes()
    verify = MagicMock()
    monkeypatch.setattr(ai, "verify", verify)
    response = client.post("/api/v1/integrations/ai/test", json=payload())
    assert response.status_code == 200
    verify.assert_called_once_with("openai", "test-model", "test-secret")
    assert (root / ".env").read_bytes() == original
    assert not settings.llm_enabled
    assert not settings.openai_api_key.get_secret_value()
    verify.side_effect = RuntimeError("provider leaked test-secret")
    response = client.post("/api/v1/integrations/ai/test", json=payload())
    assert response.status_code == 502 and "test-secret" not in response.text


def test_rejects_invalid_secret_remote_and_missing_config(owner):
    client, root = owner
    original = (root / ".env").read_bytes()
    body = payload()
    body["api_key"] = "secret\ninvalid"
    response = client.post("/api/v1/integrations/ai/config", json=body)
    assert response.status_code == 422 and "secret" not in response.text
    body["api_key"] = None
    assert client.post("/api/v1/integrations/ai/config", json=body).status_code == 422
    assert (
        client.post(
            "/api/v1/integrations/ai/config",
            json=payload(),
            headers={"Origin": "https://external.example"},
        ).status_code
        == 403
    )
    assert (root / ".env").read_bytes() == original


def test_failed_write_does_not_change_runtime_or_original_file(owner, monkeypatch):
    client, root = owner
    original = (root / ".env").read_bytes()
    monkeypatch.setattr(ai.os, "replace", MagicMock(side_effect=OSError("failure")))
    assert (
        client.post("/api/v1/integrations/ai/config", json=payload()).status_code == 503
    )
    assert (root / ".env").read_bytes() == original
    assert not settings.llm_enabled
    assert not settings.openai_api_key.get_secret_value()
    assert not list(root.glob(".env.ai-*.tmp"))


@pytest.mark.parametrize("provider", ["openai", "gemini"])
def test_verify_only_reads_model_metadata(provider, monkeypatch):
    factory = MagicMock()
    client = factory.return_value.__enter__.return_value
    if provider == "openai":
        import openai

        monkeypatch.setattr(openai, "OpenAI", factory)
    else:
        pytest.importorskip("google.genai")
        from google import genai

        monkeypatch.setattr(genai, "Client", factory)
    ai.verify(provider, "test-model", "test-secret")
    if provider == "openai":
        client.models.retrieve.assert_called_once_with("test-model")
        client.responses.create.assert_not_called()
    else:
        client.models.get.assert_called_once_with(model="test-model")
        client.models.generate_content.assert_not_called()
