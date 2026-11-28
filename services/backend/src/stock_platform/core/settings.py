from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import AliasChoices, Field, SecretStr

BACKEND_ROOT = Path(__file__).resolve().parents[3]
PROJECT_ROOT = BACKEND_ROOT.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(PROJECT_ROOT / ".env.local", BACKEND_ROOT / ".env"), extra="ignore"
    )
    app_env: str = "development"
    database_url: SecretStr = SecretStr("sqlite:///local.db")
    direct_database_url: SecretStr = Field(
        default=SecretStr(""),
        validation_alias=AliasChoices("DIRECT_DATABASE_URL", "DATABASE_URL_UNPOOLED"),
    )
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    ssi_api_key: SecretStr = SecretStr("")
    ssi_api_secret: SecretStr = SecretStr("")
    pdf_renderer_url: str = "http://127.0.0.1:8101"
    report_web_origin: str = "http://127.0.0.1:3000"
    pdf_renderer_token: SecretStr = SecretStr("")

    @property
    def ssi_configured(self) -> bool:
        return bool(
            self.ssi_api_key.get_secret_value()
            and self.ssi_api_secret.get_secret_value()
        )


settings = Settings()
