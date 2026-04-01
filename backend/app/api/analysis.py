from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.db.base import get_db
from app.models.news import NewsArticle
from app.services.ai_analysis import ai_service
from app.services.market_data import get_quote

router = APIRouter(prefix="/analysis", tags=["analysis"])


@router.get("/ticker/{symbol}")
async def get_ticker_analysis(
    symbol: str,
    force_refresh: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
):
    """Get bear-case-first analysis for a ticker."""
    symbol = symbol.upper()

    if not force_refresh:
        cached = await ai_service.get_cached_analysis(symbol, db)
        if cached:
            return cached

    # Get market context
    quote = await get_quote(symbol)
    market_context = quote or {}

    # Get relevant recent news — fetch recent articles and filter by symbol in Python
    # (JSON array containment requires JSONB; filtering in Python is safe for small volumes)
    cutoff = datetime.utcnow() - timedelta(hours=48)
    result = await db.execute(
        select(NewsArticle)
        .where(NewsArticle.published_at >= cutoff)
        .order_by(desc(NewsArticle.published_at))
        .limit(50)
    )
    all_recent = result.scalars().all()
    related_articles = [
        a for a in all_recent
        if symbol in (a.tickers_mentioned or [])
    ][:10]

    analysis = await ai_service.generate_ticker_analysis(
        symbol=symbol,
        market_context=market_context,
        news_articles=[
            {
                "source": a.source,
                "title": a.title,
                "summary": a.summary,
                "raw_content": a.raw_content,
            }
            for a in related_articles
        ],
        db=db,
    )

    if analysis:
        return analysis

    return {
        "error": "Analysis unavailable",
        "message": "Configure Claude API key in Settings to enable AI analysis",
        "symbol": symbol,
    }


@router.get("/ticker/{symbol}/bear")
async def get_bear_case(symbol: str, db: AsyncSession = Depends(get_db)):
    """Get just the bear case for a ticker."""
    symbol = symbol.upper()
    analysis = await ai_service.get_cached_analysis(symbol, db)
    if analysis and "bear_case" in analysis:
        return {
            "symbol": symbol,
            "bear_case": analysis["bear_case"],
            "contrarian_take": analysis.get("contrarian_take"),
            "generated_at": analysis.get("generated_at"),
        }
    return {"error": "No analysis available", "symbol": symbol}


@router.get("/ticker/{symbol}/contrarian")
async def get_contrarian_take(symbol: str, db: AsyncSession = Depends(get_db)):
    """Get just the contrarian perspective."""
    symbol = symbol.upper()
    analysis = await ai_service.get_cached_analysis(symbol, db)
    if analysis and "contrarian_take" in analysis:
        return {
            "symbol": symbol,
            "contrarian_take": analysis["contrarian_take"],
            "generated_at": analysis.get("generated_at"),
        }
    return {"error": "No analysis available", "symbol": symbol}
