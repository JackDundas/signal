from datetime import datetime
from sqlalchemy import String, Text, Float, DateTime, JSON, Integer, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class NewsArticle(Base):
    __tablename__ = "news_articles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    original_url: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    source: Mapped[str] = mapped_column(String(128), nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=True)
    author: Mapped[str] = mapped_column(String(256), nullable=True)

    # Raw content
    raw_content: Mapped[str] = mapped_column(Text, nullable=True)

    # AI-generated
    summary: Mapped[str] = mapped_column(Text, nullable=True)        # 3-sentence AI summary
    sentiment: Mapped[str] = mapped_column(String(16), nullable=True)  # bear/bull/neutral
    relevance_score: Mapped[float] = mapped_column(Float, default=0.5)

    # Classification
    asset_classes: Mapped[list] = mapped_column(JSON, default=list)       # ["equity", "fx"]
    tickers_mentioned: Mapped[list] = mapped_column(JSON, default=list)   # ["AAPL", "SPY"]
    regions: Mapped[list] = mapped_column(JSON, default=list)             # ["US", "CA"]
    themes: Mapped[list] = mapped_column(JSON, default=list)              # ["inflation", "rates"]

    # Timestamps
    published_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    processed_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_news_published_at", "published_at"),
        Index("ix_news_sentiment", "sentiment"),
        Index("ix_news_source", "source"),
    )
