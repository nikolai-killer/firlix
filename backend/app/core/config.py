"""Validated runtime configuration; authentication secrets never have defaults."""

import base64
import ipaddress
import re
from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore", case_sensitive=False, populate_by_name=True)

    database_url: str = Field(validation_alias="DATABASE_URL")
    operator_username: str = Field(validation_alias="OPERATOR_USERNAME")
    operator_password_hash: SecretStr = Field(validation_alias="OPERATOR_PASSWORD_HASH")
    session_signing_key: SecretStr = Field(validation_alias="SESSION_SIGNING_KEY")
    public_frontend_url: str = Field(validation_alias="PUBLIC_FRONTEND_URL")
    public_api_url: str = Field(validation_alias="PUBLIC_API_URL")
    environment: Literal["development", "test", "production"] = Field(default="production", validation_alias="ENVIRONMENT")
    trusted_proxy_cidrs: str = Field(default="", validation_alias="TRUSTED_PROXY_CIDRS")
    session_ttl_hours: int = Field(default=12, ge=1, le=720)
    login_rate_limit: int = Field(default=10, ge=1, le=100)

    @field_validator("operator_username")
    @classmethod
    def username_is_valid(cls, value: str) -> str:
        if not value or value.strip() != value or any(ch.isspace() for ch in value):
            raise ValueError("OPERATOR_USERNAME must be non-empty and contain no whitespace")
        return value

    @field_validator("operator_password_hash")
    @classmethod
    def password_hash_is_argon2id(cls, value: SecretStr) -> SecretStr:
        encoded = value.get_secret_value()
        parts = encoded.split("$")
        try:
            if len(parts) != 6 or parts[1] != "argon2id" or parts[2] != "v=19":
                raise ValueError
            parameters = dict(token.split("=", 1) for token in parts[3].split(","))
            memory, iterations, parallelism = (int(parameters[key]) for key in ("m", "t", "p"))
            salt = base64.b64decode(parts[4] + "=" * (-len(parts[4]) % 4), validate=True)
            digest = base64.b64decode(parts[5] + "=" * (-len(parts[5]) % 4), validate=True)
            if not (8192 <= memory <= 262144 and 1 <= iterations <= 10 and 1 <= parallelism <= 16 and len(salt) >= 8 and len(digest) >= 16):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            raise ValueError("OPERATOR_PASSWORD_HASH must be a well-formed, bounded Argon2id hash") from None
        return value

    @field_validator("session_signing_key")
    @classmethod
    def signing_key_is_long_enough(cls, value: SecretStr) -> SecretStr:
        if len(value.get_secret_value().encode("utf-8")) < 32:
            raise ValueError("SESSION_SIGNING_KEY must contain at least 32 bytes")
        return value

    @field_validator("trusted_proxy_cidrs")
    @classmethod
    def proxy_networks_are_valid(cls, value: str) -> str:
        entries = [entry.strip() for entry in value.split(",") if entry.strip()]
        try:
            for entry in entries:
                ipaddress.ip_network(entry, strict=False)
        except ValueError as exc:
            raise ValueError("TRUSTED_PROXY_CIDRS must be a comma-separated list of IPs or CIDRs") from exc
        return ",".join(entries)

    @field_validator("database_url")
    @classmethod
    def database_url_is_supported(cls, value: str) -> str:
        try:
            parsed = make_url(value)
        except Exception as exc:
            raise ValueError("DATABASE_URL is malformed") from exc
        return value

    @model_validator(mode="after")
    def validate_runtime_configuration(self) -> "Settings":
        database = make_url(self.database_url)
        if self.environment == "production" and not self.trusted_proxy_cidrs:
            raise ValueError("TRUSTED_PROXY_CIDRS must identify the Coolify proxy in production")
        if database.drivername in {"sqlite", "sqlite+pysqlite"}:
            if self.environment != "test":
                raise ValueError("DATABASE_URL must use PostgreSQL outside the test environment")
        elif database.drivername not in {"postgresql+psycopg", "postgresql"} or not database.database or not database.username or not database.host:
            raise ValueError("DATABASE_URL must specify a PostgreSQL host, database, and username")

        for name in ("public_frontend_url", "public_api_url"):
            raw = getattr(self, name)
            parsed = urlsplit(raw)
            allowed_scheme = {"http", "https"} if self.environment != "production" else {"https"}
            if (
                parsed.scheme not in allowed_scheme
                or not parsed.hostname
                or parsed.username
                or parsed.password
                or parsed.path not in ("", "/")
                or parsed.query
                or parsed.fragment
            ):
                field_name = "PUBLIC_FRONTEND_URL" if name == "public_frontend_url" else "PUBLIC_API_URL"
                raise ValueError(f"{field_name} must be an absolute {'HTTP(S)' if self.environment != 'production' else 'HTTPS'} origin")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Load settings on first use so API startup fails closed on bad configuration."""
    return Settings()
