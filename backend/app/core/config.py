from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache
from typing import Any


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        env_ignore_empty=True,   # ignore empty system env vars, prefer .env values
    )

    # App
    app_name: str = "Signal"
    debug: bool = False
    api_prefix: str = "/api"

    # Database
    # Accepts postgres://, postgresql://, or postgresql+asyncpg://
    # Neon/Render/Supabase all provide postgres:// — we auto-convert to asyncpg
    database_url: str = "postgresql+asyncpg://signal:signal@localhost:5432/signal"
    database_url_sync: str = "postgresql://signal:signal@localhost:5432/signal"

    # Redis — Upstash provides rediss:// (TLS), local uses redis://
    redis_url: str = "redis://localhost:6379/0"
    celery_broker_url: str = "redis://localhost:6379/1"
    celery_result_backend: str = "redis://localhost:6379/2"

    # Cache TTLs (seconds)
    cache_ttl_quote: int = 60          # live quotes: 1 min
    cache_ttl_news: int = 300          # news feed: 5 min
    cache_ttl_analysis: int = 3600     # analysis: 1 hour
    cache_ttl_greeks: int = 300        # greeks: 5 min

    # AI provider — "groq" (free) or "anthropic"
    ai_provider: str = "groq"

    # Groq (free tier at groq.com)
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"

    # Anthropic / Claude (paid)
    anthropic_api_key: str = ""
    claude_model: str = "claude-sonnet-4-6"

    # Market data
    polygon_api_key: str = ""
    alpha_vantage_api_key: str = ""
    news_api_key: str = ""             # newsapi.org

    # Features
    enable_live_data: bool = True
    enable_ai_analysis: bool = True
    digest_hour: int = 6               # 6am local time

    # CORS — comma-separated string or list
    # Set ALLOWED_ORIGINS=https://your-app.vercel.app,http://localhost:3000 in env
    allowed_origins: list[str] = ["http://localhost:3000"]

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_origins(cls, v: Any) -> list[str]:
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @field_validator("database_url", mode="before")
    @classmethod
    def fix_async_db_url(cls, v: Any) -> str:
        """Convert postgres:// or postgresql:// → postgresql+asyncpg:// for SQLAlchemy async."""
        if not isinstance(v, str):
            return v
        if v.startswith("postgres://"):
            v = "postgresql+asyncpg://" + v[len("postgres://"):]
        elif v.startswith("postgresql://") and "+asyncpg" not in v:
            v = "postgresql+asyncpg://" + v[len("postgresql://"):]
        # Neon uses sslmode=require; asyncpg uses ssl=require
        v = v.replace("sslmode=require", "ssl=require")
        return v

    @field_validator("database_url_sync", mode="before")
    @classmethod
    def fix_sync_db_url(cls, v: Any) -> str:
        """Ensure sync URL uses plain postgresql:// (psycopg2 / alembic)."""
        if not isinstance(v, str):
            return v
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        v = v.replace("postgresql+asyncpg://", "postgresql://")
        return v

    @model_validator(mode="after")
    def derive_sync_url(self) -> "Settings":
        """If only DATABASE_URL is set (e.g. on Render/Neon), derive the sync URL from it."""
        default_sync = "postgresql://signal:signal@localhost:5432/signal"
        if self.database_url_sync == default_sync and self.database_url != \
                "postgresql+asyncpg://signal:signal@localhost:5432/signal":
            # Derive sync URL from the async one
            sync = self.database_url.replace("postgresql+asyncpg://", "postgresql://")
            sync = sync.replace("ssl=require", "sslmode=require")
            self.database_url_sync = sync
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
