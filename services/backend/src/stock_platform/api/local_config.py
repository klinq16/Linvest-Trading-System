"""Owner configuration boundary shared by local integrations."""

from fastapi import Request

from stock_platform.core.settings import settings

LOCAL_ORIGINS = {"http://127.0.0.1:3000", "http://localhost:3000"}


def local_setup(request: Request):
    return (
        settings.app_env == "development"
        and request.client is not None
        and request.client.host in ("127.0.0.1", "::1")
        and request.url.hostname in ("127.0.0.1", "localhost", "::1")
    )
