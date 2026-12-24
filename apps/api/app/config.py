from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "ACL API"
    app_env: str = "development"
    database_url: str = "sqlite:///./.data/acl.db"
    cors_origins: str = "http://localhost:3000,http://localhost:3001,http://localhost:3002"
    sql_echo: bool = False
    oidc_issuer: str | None = None
    oidc_audience: str | None = None
    oidc_jwks_uri: str | None = None
    oidc_algorithms: str = "RS256"
    oidc_clock_tolerance: int = 5
    oidc_jwks_timeout: int = 5
    oidc_jwks_cache_seconds: int = 600
    oidc_jwks_cooldown_seconds: int = 30
    oidc_allow_insecure_localhost: bool = False

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def oidc_algorithm_list(self) -> list[str]:
        return [item.strip() for item in self.oidc_algorithms.split(",") if item.strip()]

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
