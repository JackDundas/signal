"""
Claude/Groq-powered analysis service.
Supports both Groq (free, llama-3.3-70b) and Anthropic (claude-sonnet).
Balanced, neutral investment analysis — presents both sides equally.
"""
import json
from datetime import datetime, timedelta
from typing import Optional
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.core.config import get_settings
from app.models.analysis import TickerAnalysis
from app.core.cache import cache_get, cache_set

settings = get_settings()


# ─── Prompts ──────────────────────────────────────────────────────────────────

ANALYSIS_SYSTEM_PROMPT = """You are a senior investment analyst with expertise in equities, options, fixed income, and macro markets. You work for a Canadian institutional investor who monitors US and global markets.

Your approach: Present a balanced, objective view of every investment. Give equal weight to the bull and bear cases — do not favour either side. Your goal is to give the investor a complete picture so they can decide for themselves.

Your style:
- Explain financial metrics in plain English — as if talking to a smart person who isn't a finance expert
- Be specific and factual — reference actual numbers, not vague generalities
- Present both sides fairly and with equal depth
- Note what the market consensus is, and where it might be wrong
- Use Canadian context where relevant (CAD impact, TSX, Bank of Canada rates)

CRITICAL: Return only valid JSON — no markdown, no preamble, no text outside the JSON."""


ANALYSIS_USER_PROMPT = """Analyze {symbol} for an investment decision.

Recent relevant news:
{news_context}

Current market data:
{market_context}

Return a JSON object with this EXACT structure (no other text):

{{
  "overall_verdict": "neutral",
  "one_line_summary": "One clear, balanced sentence summarising where {symbol} stands right now",
  "bear_case": {{
    "title": "Risks and reasons for caution on {symbol}",
    "risk_rating": 5,
    "points": [
      {{
        "heading": "Short clear heading",
        "explanation": "Plain English explanation (2-3 sentences). What does this mean for an investor?",
        "severity": "high"
      }}
    ],
    "key_metrics": [
      {{
        "name": "P/E Ratio",
        "value": "28x",
        "what_it_means": "What this metric measures in plain English",
        "context": "Is this reading concerning, neutral, or good right now and why",
        "sentiment": "bear"
      }}
    ]
  }},
  "bull_case": {{
    "title": "Opportunities and reasons for optimism on {symbol}",
    "conviction_rating": 5,
    "points": [
      {{
        "heading": "Short clear heading",
        "explanation": "Plain English explanation",
        "severity": "medium"
      }}
    ],
    "key_metrics": [
      {{
        "name": "Revenue Growth",
        "value": "12% YoY",
        "what_it_means": "What this metric measures",
        "context": "Why this matters right now",
        "sentiment": "bull"
      }}
    ]
  }},
  "neutral_perspective": "A balanced 2-3 sentence perspective considering both sides",
  "contrarian_take": "The most important thing consensus investors are getting wrong about {symbol}. Be specific.",
  "time_horizon": "medium"
}}

Rules:
- overall_verdict must be exactly "bear", "bull", or "neutral" — choose based on the weight of evidence
- severity must be exactly "high", "medium", or "low"
- time_horizon must be exactly "short", "medium", or "long"
- Include 4-5 points per case, 3 key metrics per case — give both sides equal depth
- Key metrics should include valuation, a momentum/trend metric, and a risk metric
- Return ONLY the JSON object — nothing before or after it"""


DIGEST_PROMPT = """You are a senior investment analyst writing a morning briefing for a Canadian portfolio manager.

Today's date: {date}

News articles from the past 24 hours:
{news_context}

Market data:
{market_context}

Write a balanced, objective morning summary. Use plain English — no jargon. Be specific with numbers.

Return ONLY this JSON (no other text):
{{
  "market_overview": "2-3 short sentences summarising what is happening in markets today. Be factual and balanced — mention both what is moving and why. Use specific numbers from the market data.",
  "top_risks": [
    "One specific, plain-English risk or development to watch today",
    "Second specific item",
    "Third specific item"
  ],
  "key_themes": ["theme1", "theme2", "theme3", "theme4"],
  "watchlist_impacts": []
}}

Each top_risks item must be concrete and specific — not vague. Write as if briefing someone who is smart but not a market expert."""


NEWS_PROCESSING_PROMPT = """Summarise this financial news article in plain, simple English.

Title: {title}
Source: {source}
Content: {content}

Return ONLY this JSON (no other text):
{{
  "summary": "One or two short sentences in plain English: what happened and why it matters to investors. No jargon. Write as if explaining to a smart friend who doesn't follow markets closely.",
  "sentiment": "neutral",
  "relevance_score": 0.7
}}

sentiment must be exactly "bear" (bad for markets), "bull" (good for markets), or "neutral"
relevance_score is 0.0-1.0 — how directly relevant is this to investment or trading decisions"""


# ─── Provider abstraction ─────────────────────────────────────────────────────

def _call_ai(system: str, user: str, max_tokens: int = 2048) -> Optional[str]:
    """
    Unified AI call — routes to Groq or Anthropic based on config.
    Returns raw text response or None on failure.
    """
    provider = settings.ai_provider

    if provider == "groq":
        if not settings.groq_api_key:
            logger.warning("Groq API key not configured")
            return None
        try:
            from groq import Groq
            client = Groq(api_key=settings.groq_api_key)
            resp = client.chat.completions.create(
                model=settings.groq_model,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                max_tokens=max_tokens,
                temperature=0.3,
            )
            return resp.choices[0].message.content.strip()
        except Exception as e:
            logger.error(f"Groq API error: {e}")
            return None

    else:  # anthropic
        if not settings.anthropic_api_key:
            logger.warning("Anthropic API key not configured")
            return None
        try:
            import anthropic
            client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
            resp = client.messages.create(
                model=settings.claude_model,
                max_tokens=max_tokens,
                system=system,
                messages=[{"role": "user", "content": user}],
            )
            return resp.content[0].text.strip()
        except Exception as e:
            logger.error(f"Anthropic API error: {e}")
            return None


def _is_ai_enabled() -> bool:
    if settings.ai_provider == "groq":
        return bool(settings.groq_api_key)
    return bool(settings.anthropic_api_key)


def _parse_json(raw: str) -> Optional[dict]:
    """Strip markdown fences and parse JSON."""
    text = raw.strip()
    # Strip ```json ... ``` fences
    if text.startswith("```"):
        lines = text.split("\n")
        # Remove first line (```json or ```) and last line (```)
        lines = lines[1:] if lines[0].startswith("```") else lines
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    # Find first { and last }
    start = text.find("{")
    end = text.rfind("}") + 1
    if start >= 0 and end > start:
        text = text[start:end]
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        logger.error(f"JSON parse error: {e}\nRaw: {text[:200]}")
        return None


# ─── Service ──────────────────────────────────────────────────────────────────

class AIAnalysisService:

    async def process_article(
        self, article_id: str, title: str, source: str, content: str
    ) -> Optional[dict]:
        """Process a news article — generate summary, sentiment, relevance."""
        if not _is_ai_enabled():
            return None
        prompt = NEWS_PROCESSING_PROMPT.format(
            title=title, source=source, content=content[:3000]
        )
        raw = _call_ai(
            system="You are a financial news analyst. Return only valid JSON.",
            user=prompt,
            max_tokens=512,
        )
        if not raw:
            return None
        return _parse_json(raw)

    async def generate_ticker_analysis(
        self,
        symbol: str,
        market_context: dict,
        news_articles: list[dict],
        db: AsyncSession,
    ) -> Optional[dict]:
        """Generate full bear-case-first analysis for a ticker."""
        if not _is_ai_enabled():
            return None

        cache_key = f"analysis:{symbol}"
        cached = await cache_get(cache_key)
        if cached:
            return cached

        news_text = "\n\n".join([
            f"[{a['source']}] {a['title']}\n{a.get('summary') or a.get('raw_content', '')[:300]}"
            for a in news_articles[:8]
        ]) or "No recent news available for this ticker."

        market_text = json.dumps(market_context, indent=2) if market_context else "Market data unavailable."

        prompt = ANALYSIS_USER_PROMPT.format(
            symbol=symbol,
            news_context=news_text,
            market_context=market_text,
        )

        raw = _call_ai(
            system=ANALYSIS_SYSTEM_PROMPT,
            user=prompt,
            max_tokens=4096,
        )
        if not raw:
            return None

        analysis = _parse_json(raw)
        if not analysis:
            return None

        analysis["symbol"] = symbol
        analysis["generated_at"] = datetime.utcnow().isoformat()
        analysis["price_at_analysis"] = market_context.get("price")

        # Persist to DB
        try:
            db_record = TickerAnalysis(
                symbol=symbol,
                overall_verdict=analysis.get("overall_verdict", "neutral"),
                one_line_summary=analysis.get("one_line_summary", ""),
                bear_case=analysis.get("bear_case", {}),
                bull_case=analysis.get("bull_case", {}),
                neutral_perspective=analysis.get("neutral_perspective", ""),
                contrarian_take=analysis.get("contrarian_take", ""),
                price_at_analysis=market_context.get("price"),
                time_horizon=analysis.get("time_horizon", "medium"),
                generated_at=datetime.utcnow(),
                expires_at=datetime.utcnow() + timedelta(hours=1),
            )
            db.add(db_record)
            await db.commit()
        except Exception as e:
            logger.error(f"DB persist error for {symbol}: {e}")

        await cache_set(cache_key, analysis, ttl=settings.cache_ttl_analysis)
        return analysis

    async def get_cached_analysis(self, symbol: str, db: AsyncSession) -> Optional[dict]:
        """Return cached or DB analysis without regenerating."""
        cache_key = f"analysis:{symbol}"
        cached = await cache_get(cache_key)
        if cached:
            return cached

        result = await db.execute(
            select(TickerAnalysis)
            .where(TickerAnalysis.symbol == symbol)
            .where(TickerAnalysis.expires_at > datetime.utcnow())
            .order_by(desc(TickerAnalysis.generated_at))
            .limit(1)
        )
        record = result.scalar_one_or_none()
        if record:
            analysis = {
                "symbol": record.symbol,
                "overall_verdict": record.overall_verdict,
                "one_line_summary": record.one_line_summary,
                "bear_case": record.bear_case,
                "bull_case": record.bull_case,
                "neutral_perspective": record.neutral_perspective,
                "contrarian_take": record.contrarian_take,
                "generated_at": record.generated_at.isoformat(),
                "time_horizon": record.time_horizon,
            }
            await cache_set(cache_key, analysis, ttl=settings.cache_ttl_analysis)
            return analysis

        return None

    async def generate_daily_digest(
        self,
        news_articles: list[dict],
        market_context: dict,
        watchlist_symbols: list[str],
    ) -> Optional[dict]:
        """Generate the morning digest."""
        if not _is_ai_enabled():
            return None

        today = datetime.utcnow().strftime("%A, %B %d, %Y")
        news_text = "\n\n".join([
            f"[{a['source']}] {a['title']}\n{a.get('summary', a.get('raw_content', '')[:200])}"
            for a in news_articles[:20]
        ])
        market_text = json.dumps(market_context, indent=2)

        prompt = DIGEST_PROMPT.format(
            date=today,
            news_context=news_text,
            market_context=market_text,
        )

        raw = _call_ai(
            system="You are a senior investment strategist. Return only valid JSON.",
            user=prompt,
            max_tokens=2048,
        )
        if not raw:
            return None

        digest = _parse_json(raw)
        if not digest:
            return None

        digest["date"] = today
        digest["generated_at"] = datetime.utcnow().isoformat()
        return digest


ai_service = AIAnalysisService()
