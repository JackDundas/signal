from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from app.core.config import get_settings
from app.db.base import engine, Base
from app.api import news, analysis, greeks, market, watchlist, alerts, risk
from app.api import settings as settings_router

cfg = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create DB tables on startup."""
    logger.info("Starting Signal API...")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Database tables ready")
    yield
    logger.info("Shutting down Signal API")
    await engine.dispose()


app = FastAPI(
    title="Signal API",
    description="Bear-case-first investment intelligence for Canadian, US, and global markets",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cfg.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include all routers
app.include_router(news.router,            prefix=cfg.api_prefix)
app.include_router(analysis.router,        prefix=cfg.api_prefix)
app.include_router(greeks.router,          prefix=cfg.api_prefix)
app.include_router(market.router,          prefix=cfg.api_prefix)
app.include_router(watchlist.router,       prefix=cfg.api_prefix)
app.include_router(alerts.router,          prefix=cfg.api_prefix)
app.include_router(settings_router.router, prefix=cfg.api_prefix)
app.include_router(risk.router,            prefix=cfg.api_prefix)


@app.get("/health")
async def health():
    if cfg.ai_provider == "groq":
        ai_on = bool(cfg.groq_api_key)
    else:
        ai_on = bool(cfg.anthropic_api_key)
    return {
        "status": "ok",
        "ai_enabled":      ai_on,
        "ai_provider":     cfg.ai_provider,
        "polygon_enabled": bool(cfg.polygon_api_key),
        "newsapi_enabled": bool(cfg.news_api_key),
    }
