"""Local owner AI settings. Persist atomically; never return credentials."""

import logging
import os
import shutil
import tempfile
import threading

from dotenv import set_key

from stock_platform.core.settings import BACKEND_ROOT, settings

log = logging.getLogger(__name__)
config_lock = threading.Lock()
PROVIDERS = {
    "openai": ("openai_api_key", "openai_model"),
    "gemini": ("gemini_api_key", "gemini_model"),
}


def provider_settings(provider):
    key_field, model_field = PROVIDERS[provider]
    return getattr(settings, key_field), getattr(settings, model_field)


def public_status():
    providers = {
        p: {
            "has_key": bool(provider_settings(p)[0].get_secret_value()),
            "model": provider_settings(p)[1],
        }
        for p in PROVIDERS
    }
    selected = providers.get(settings.llm_provider, {"has_key": False, "model": ""})
    return {
        "enabled": settings.llm_enabled,
        "provider": settings.llm_provider,
        "configured": bool(selected["has_key"] and selected["model"]),
        "providers": providers,
        "max_output_tokens": settings.llm_max_output_tokens,
        "timeout_seconds": settings.llm_timeout_seconds,
    }


def write_environment(changes):
    path = BACKEND_ROOT / ".env"
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=".env.ai-", suffix=".tmp", dir=path.parent)
    os.close(fd)
    try:
        if path.exists():
            shutil.copyfile(path, temporary)
            shutil.copymode(path, temporary)
        for name, value in changes.items():
            set_key(temporary, name, value)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def save(provider, model, key, enabled):
    key_field, model_field = PROVIDERS[provider]
    changes = {
        "LLM_ENABLED": "1" if enabled else "0",
        "LLM_PROVIDER": provider,
        model_field.upper(): model,
        key_field.upper(): key.get_secret_value(),
    }
    write_environment(changes)
    # Publish in memory only after the complete file replacement succeeded.
    setattr(settings, key_field, key)
    setattr(settings, model_field, model)
    settings.llm_provider = provider
    settings.llm_enabled = enabled


def verify(provider, model, key):
    """Retrieve model metadata only: no text generation or analysis changes."""
    if provider == "openai":
        from openai import OpenAI

        with OpenAI(
            api_key=key, timeout=settings.llm_timeout_seconds, max_retries=0
        ) as client:
            client.models.retrieve(model)
    else:
        from google import genai
        from google.genai import types

        with genai.Client(
            api_key=key,
            http_options=types.HttpOptions(
                timeout=int(settings.llm_timeout_seconds * 1000),
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        ) as client:
            client.models.get(model=model)
