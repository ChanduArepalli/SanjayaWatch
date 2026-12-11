"""Application settings, read from SANJAYAWATCH_* environment variables."""

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SANJAYAWATCH_", extra="ignore")

    environment: Literal["dev", "test", "staging", "production"] = "dev"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    # SanjayaWatch's own database, e.g. postgresql+asyncpg://user:password@db:5432/sanjayawatch
    database_url: SecretStr | None = None
    # 32 random bytes, base64. Wraps the keys that encrypt connection secrets.
    secrets_master_key: SecretStr | None = None
    # Shared result cache, e.g. redis://:password@redis:6379/0. Without it each API process keeps
    # a small in-memory cache of its own.
    redis_url: SecretStr | None = None

    # Limits applied to every query against a monitored database.
    query_timeout_seconds: int = 30
    query_max_rows: int = 2000
    connect_timeout_seconds: int = 10
    min_refresh_seconds: int = 5

    # Where uploaded logs, parsed Parquet and tail snapshots are stored (the ./media Docker volume).
    media_dir: str = "/app/media"
    # Upper bound for an uploaded log file.
    log_upload_max_bytes: int = 200 * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
