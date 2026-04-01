from datetime import datetime, timezone, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Query, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, and_

from app.db.base import get_db
from app.models.news import NewsArticle
from app.services.news_aggregator import aggregate_news
from app.services.ai_analysis import ai_service
from app.services.market_data import get_indices
from app.core.cache import cache_get, cache_set
from app.core.config import get_settings

router = APIRouter(prefix="/news", tags=["news"])
settings = get_settings()


@router.get("/feed")
async def get_news_feed(
    asset_class: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    sentiment: Optional[str] = Query(None),
    sort_by: str = Query(default="impact"),   # "impact" | "recent"
    limit: int = Query(default=20, le=100),
    offset: int = Query(default=0),
    db: AsyncSession = Depends(get_db),
):
    """Get paginated news feed with optional filters.
    sort_by=impact  → highest relevance_score first, then most recent (default)
    sort_by=recent  → newest first
    """
    cutoff = datetime.utcnow() - timedelta(hours=48)
    query = select(NewsArticle).where(NewsArticle.published_at >= cutoff)

    if sentiment:
        query = query.where(NewsArticle.sentiment == sentiment)

    if sort_by == "impact":
        # Primary: relevance score (high = market-moving)
        # Secondary: recency as tiebreaker
        query = query.order_by(
            desc(NewsArticle.relevance_score),
            desc(NewsArticle.published_at),
        )
    else:
        query = query.order_by(desc(NewsArticle.published_at))

    result = await db.execute(query.offset(offset).limit(limit))
    articles = result.scalars().all()

    return {
        "articles": [_article_to_dict(a) for a in articles],
        "total": len(articles),
        "offset": offset,
        "limit": limit,
        "sort_by": sort_by,
    }


@router.get("/digest")
async def get_digest(
    date: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Get or generate the daily digest."""
    target_date = date or datetime.utcnow().strftime("%Y-%m-%d")
    cache_key = f"digest:{target_date}"

    cached = await cache_get(cache_key)
    if cached:
        return cached

    # Fetch recent articles
    cutoff = datetime.utcnow() - timedelta(hours=24)
    result = await db.execute(
        select(NewsArticle)
        .where(NewsArticle.published_at >= cutoff)
        .where(NewsArticle.summary.is_not(None))
        .order_by(desc(NewsArticle.relevance_score))
        .limit(25)
    )
    articles = result.scalars().all()

    if not articles:
        return {"message": "No articles available. Run /news/refresh first."}

    # Get market context
    indices = await get_indices()
    market_context = {"indices": indices}

    digest = await ai_service.generate_daily_digest(
        news_articles=[_article_to_dict(a) for a in articles],
        market_context=market_context,
        watchlist_symbols=[],
    )

    if digest:
        await cache_set(cache_key, digest, ttl=3600)  # 1 hour
        return digest

    return {"message": "Digest generation failed. Check Claude API key in settings."}


@router.post("/refresh")
async def refresh_news(
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Trigger a news aggregation refresh."""
    new_count = await aggregate_news(db)
    # Queue AI processing for unprocessed articles
    background_tasks.add_task(_process_unprocessed_articles, db)
    return {"message": f"Fetched {new_count} new articles", "queued_processing": True}


async def _process_unprocessed_articles(db: AsyncSession):
    """Background task: run AI processing on articles without summaries."""
    result = await db.execute(
        select(NewsArticle)
        .where(NewsArticle.summary.is_(None))
        .where(NewsArticle.raw_content.is_not(None))
        .limit(20)
    )
    articles = result.scalars().all()

    for article in articles:
        processed = await ai_service.process_article(
            article_id=article.id,
            title=article.title,
            source=article.source,
            content=article.raw_content or "",
        )
        if processed:
            article.summary = processed.get("summary", "")
            article.sentiment = processed.get("sentiment", "neutral")
            article.relevance_score = processed.get("relevance_score", 0.5)
            article.processed_at = datetime.utcnow()

    await db.commit()


def _article_to_dict(a: NewsArticle) -> dict:
    score = a.relevance_score or 0.5
    if score >= 0.75:
        impact_level = "high"
    elif score >= 0.5:
        impact_level = "medium"
    else:
        impact_level = "low"

    return {
        "id": a.id,
        "title": a.title,
        "summary": a.summary or "",
        "source": a.source,
        "source_url": a.source_url,
        "original_url": a.original_url,
        "published_at": a.published_at.isoformat() if a.published_at else None,
        "asset_classes": a.asset_classes or [],
        "tickers_mentioned": a.tickers_mentioned or [],
        "regions": a.regions or [],
        "sentiment": a.sentiment or "neutral",
        "relevance_score": round(score, 2),
        "impact_level": impact_level,   # "high" | "medium" | "low"
    }
