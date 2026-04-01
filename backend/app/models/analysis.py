from datetime import datetime
from sqlalchemy import String, Text, DateTime, JSON, Float, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class TickerAnalysis(Base):
    __tablename__ = "ticker_analysis"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)

    # Overall verdict
    overall_verdict: Mapped[str] = mapped_column(String(16), nullable=False)  # bear/bull/neutral
    one_line_summary: Mapped[str] = mapped_column(Text, nullable=False)

    # Full structured analysis as JSON
    bear_case: Mapped[dict] = mapped_column(JSON, nullable=False)
    bull_case: Mapped[dict] = mapped_column(JSON, nullable=False)
    neutral_perspective: Mapped[str] = mapped_column(Text, nullable=True)
    contrarian_take: Mapped[str] = mapped_column(Text, nullable=True)

    # Context at time of analysis
    price_at_analysis: Mapped[float] = mapped_column(Float, nullable=True)
    time_horizon: Mapped[str] = mapped_column(String(16), default="medium")  # short/medium/long

    # Timestamps
    generated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_analysis_symbol_generated", "symbol", "generated_at"),
    )
