"""
News aggregation service.
Fetches from RSS feeds, NewsAPI, and Reddit.
Deduplicates, stores, and queues for AI processing.
"""
import hashlib
import asyncio
from datetime import datetime, timezone, timedelta


def _naive(dt: datetime) -> datetime:
    """Strip timezone info — PostgreSQL TIMESTAMP WITHOUT TIME ZONE requires naive datetimes."""
    return dt.replace(tzinfo=None) if dt.tzinfo else dt


def _utcnow() -> datetime:
    """Current UTC time as a naive datetime for DB storage."""
    return datetime.utcnow()
from typing import Optional
import aiohttp
import feedparser
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import get_settings
from app.models.news import NewsArticle

settings = get_settings()

# ─── RSS Feed Sources ─────────────────────────────────────────────────────────

RSS_FEEDS = {
    # Canadian
    "Globe and Mail": "https://www.theglobeandmail.com/investing/rss/",
    "Financial Post": "https://financialpost.com/feed/",
    "BNN Bloomberg": "https://www.bnnbloomberg.ca/rss/",
    "CBC Business": "https://www.cbc.ca/cmlink/rss-business",
    # US
    "Reuters Business": "https://feeds.reuters.com/reuters/businessNews",
    "Yahoo Finance": "https://finance.yahoo.com/news/rssindex",
    "MarketWatch": "https://feeds.marketwatch.com/marketwatch/marketpulse/",
    "Seeking Alpha": "https://seekingalpha.com/feed.xml",
    "The Motley Fool": "https://www.fool.com/feed/",
    # Macro / rates
    "FT Markets": "https://www.ft.com/markets?format=rss",
    "Bloomberg Economics": "https://feeds.bloomberg.com/economics/news.rss",
    # Commodities / FX
    "Oil Price": "https://oilprice.com/rss/main",
}

ASSET_CLASS_KEYWORDS = {
    "equity": ["stock", "shares", "equity", "earnings", "ipo", "tsx", "nyse", "nasdaq", "s&p", "dow jones"],
    "option": ["options", "derivatives", "calls", "puts", "volatility", "iv", "gamma", "expiry"],
    "fixed_income": ["bond", "yield", "treasury", "debt", "credit", "rate", "boc", "fed", "central bank"],
    "commodity": ["oil", "gold", "copper", "wheat", "natural gas", "crude", "commodity", "wti", "brent"],
    "fx": ["cad", "usd", "eur", "forex", "currency", "exchange rate", "loonie", "dollar"],
}

REGION_KEYWORDS = {
    "CA": ["canada", "canadian", "tsx", "bay street", "boc", "bank of canada", "cad", "loonie", "alberta", "ontario", "atb"],
    "US": ["us ", "united states", "federal reserve", "fed ", "wall street", "nyse", "nasdaq", "s&p 500", "dow jones"],
    "GLOBAL": ["global", "international", "emerging markets", "brics", "europe", "european", "china", "japan"],
}

CANADIAN_TICKERS = {
    "RY", "TD", "BNS", "BMO", "CM", "ENB", "CNQ", "SU", "TRP", "MFC",
    "SLF", "BCE", "T", "RCI", "SHOP", "CP", "CNR", "WN", "GIB", "ATD",
}

US_TICKERS = {
    "AAPL", "MSFT", "GOOGL", "AMZN", "NVDA", "META", "TSLA", "BRK.B",
    "JPM", "V", "MA", "UNH", "XOM", "CVX", "BAC", "WMT", "LLY", "AVGO",
    "SPY", "QQQ", "IWM", "GLD", "SLV", "USO", "TLT", "HYG",
}

ALL_TICKERS = CANADIAN_TICKERS | US_TICKERS


def _article_id(url: str) -> str:
    return hashlib.sha256(url.encode()).hexdigest()[:32]


def _classify_article(title: str, content: str) -> dict:
    text = (title + " " + (content or "")).lower()

    asset_classes = [
        cls for cls, keywords in ASSET_CLASS_KEYWORDS.items()
        if any(kw in text for kw in keywords)
    ]
    if not asset_classes:
        asset_classes = ["equity"]  # default

    regions = [
        region for region, keywords in REGION_KEYWORDS.items()
        if any(kw in text for kw in keywords)
    ]
    if not regions:
        regions = ["US"]

    tickers = [t for t in ALL_TICKERS if f" {t.lower()} " in f" {text} "]

    return {
        "asset_classes": asset_classes,
        "regions": regions,
        "tickers_mentioned": tickers[:10],  # cap at 10
    }


async def fetch_rss_feed(session: aiohttp.ClientSession, name: str, url: str) -> list[dict]:
    """Fetch and parse a single RSS feed."""
    try:
        async with session.get(url, timeout=aiohttp.ClientTimeout(total=15)) as resp:
            if resp.status != 200:
                logger.warning(f"RSS {name}: HTTP {resp.status}")
                return []
            content = await resp.text()

        feed = feedparser.parse(content)
        articles = []

        for entry in feed.entries[:20]:  # cap per feed
            url_str = entry.get("link", "")
            if not url_str:
                continue

            title = entry.get("title", "")
            raw_content = entry.get("summary", entry.get("description", ""))

            # Parse published date
            published = None
            if entry.get("published_parsed"):
                import time
                published = _naive(datetime.fromtimestamp(
                    time.mktime(entry.published_parsed), tz=timezone.utc
                ))
            else:
                published = _utcnow()

            classification = _classify_article(title, raw_content)

            articles.append({
                "id": _article_id(url_str),
                "title": title,
                "original_url": url_str,
                "source": name,
                "source_url": url,
                "raw_content": raw_content[:2000],
                "published_at": published,
                "fetched_at": _utcnow(),
                **classification,
            })

        logger.info(f"RSS {name}: fetched {len(articles)} articles")
        return articles

    except Exception as e:
        logger.error(f"RSS {name} failed: {e}")
        return []


async def fetch_newsapi(query: str = "market investing finance canada") -> list[dict]:
    """Fetch from NewsAPI.org if key is configured."""
    if not settings.news_api_key:
        return []

    url = "https://newsapi.org/v2/everything"
    params = {
        "q": query,
        "language": "en",
        "sortBy": "publishedAt",
        "pageSize": 30,
        "apiKey": settings.news_api_key,
        "from": (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat(),
    }

    async with aiohttp.ClientSession() as session:
        try:
            async with session.get(url, params=params, timeout=aiohttp.ClientTimeout(total=20)) as resp:
                if resp.status != 200:
                    logger.warning(f"NewsAPI: HTTP {resp.status}")
                    return []
                data = await resp.json()

            articles = []
            for art in data.get("articles", []):
                url_str = art.get("url", "")
                if not url_str or url_str == "https://removed.com":
                    continue

                title = art.get("title", "")
                content = art.get("description", "") or art.get("content", "")
                classification = _classify_article(title, content)

                published_str = art.get("publishedAt", "")
                try:
                    published = _naive(datetime.fromisoformat(published_str.replace("Z", "+00:00")))
                except Exception:
                    published = _utcnow()

                articles.append({
                    "id": _article_id(url_str),
                    "title": title,
                    "original_url": url_str,
                    "source": art.get("source", {}).get("name", "NewsAPI"),
                    "raw_content": content[:2000],
                    "published_at": published,
                    "fetched_at": _utcnow(),
                    **classification,
                })

            logger.info(f"NewsAPI: fetched {len(articles)} articles")
            return articles

        except Exception as e:
            logger.error(f"NewsAPI failed: {e}")
            return []


async def aggregate_news(db: AsyncSession, cutoff_hours: int = 24) -> int:
    """
    Main aggregation entry point.
    Fetches all sources, deduplicates, and stores new articles.
    Returns count of new articles stored.
    """
    cutoff = datetime.utcnow() - timedelta(hours=cutoff_hours)

    # Fetch all RSS feeds concurrently
    async with aiohttp.ClientSession(
        headers={"User-Agent": "Signal/1.0 Investment Intelligence Bot"}
    ) as session:
        rss_tasks = [
            fetch_rss_feed(session, name, url)
            for name, url in RSS_FEEDS.items()
        ]
        rss_results = await asyncio.gather(*rss_tasks, return_exceptions=True)

    all_articles: list[dict] = []
    for result in rss_results:
        if isinstance(result, list):
            all_articles.extend(result)

    # NewsAPI
    newsapi_articles = await fetch_newsapi()
    all_articles.extend(newsapi_articles)

    # Filter by cutoff
    all_articles = [a for a in all_articles if a["published_at"] >= cutoff]

    # Deduplicate by ID
    seen_ids = set()
    unique_articles = []
    for art in all_articles:
        if art["id"] not in seen_ids:
            seen_ids.add(art["id"])
            unique_articles.append(art)

    # Check which IDs already exist in DB
    if unique_articles:
        existing = await db.execute(
            select(NewsArticle.id).where(
                NewsArticle.id.in_([a["id"] for a in unique_articles])
            )
        )
        existing_ids = {row[0] for row in existing.fetchall()}

        new_articles = [a for a in unique_articles if a["id"] not in existing_ids]

        for art_data in new_articles:
            article = NewsArticle(**art_data)
            db.add(article)

        await db.commit()
        logger.info(f"News aggregation: {len(new_articles)} new articles stored")
        return len(new_articles)

    return 0
