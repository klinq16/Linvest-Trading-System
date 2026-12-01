from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[3]
PROJECT_ROOT = BACKEND_ROOT.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(PROJECT_ROOT / ".env.local", BACKEND_ROOT / ".env"), extra="ignore"
    )
    app_env: str = "development"
    llm_enabled: bool = False
    llm_provider: str = "openai"
    openai_api_key: SecretStr = SecretStr("")
    gemini_api_key: SecretStr = SecretStr("")
    openai_model: str = "gpt-6-luna"
    openai_reasoning_effort: Literal[
        "", "none", "low", "medium", "high", "xhigh", "max"
    ] = "none"
    gemini_model: str = ""
    llm_max_output_tokens: int = Field(800, ge=128, le=2000)
    llm_timeout_seconds: float = Field(20, ge=1, le=60)
    research_generation_token: SecretStr = SecretStr("")
    research_max_output_tokens: int = Field(6000, ge=2000, le=10000)
    research_timeout_seconds: float = Field(90, ge=10, le=100)
    research_daily_limit: int = Field(20, ge=1, le=1000)
    fred_api_key: SecretStr = SecretStr("")
    quarterly_import_dir: str = ""
    ml_fee_rate: float = Field(0.00125, ge=0, le=0.1)
    ml_sell_tax: float = Field(0.001, ge=0, le=0.1)
    ml_slippage: float = Field(0.001, ge=0, le=0.1)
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
