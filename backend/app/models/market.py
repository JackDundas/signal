from datetime import datetime
from sqlalchemy import String, Text, DateTime, Float, Boolean, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class WatchlistItem(Base):
    __tablename__ = "watchlist_items"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(256), nullable=True)
    exchange: Mapped[str] = mapped_column(String(32), nullable=True)
    region: Mapped[str] = mapped_column(String(8), nullable=True)         # CA/US/GLOBAL
    asset_class: Mapped[str] = mapped_column(String(32), nullable=True)

    notes: Mapped[str] = mapped_column(Text, nullable=True)
    alert_price_above: Mapped[float] = mapped_column(Float, nullable=True)
    alert_price_below: Mapped[float] = mapped_column(Float, nullable=True)

    added_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=True, index=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), default="medium")  # low/medium/high/critical
    alert_type: Mapped[str] = mapped_column(String(32), default="news")  # price/news/greeks/macro
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("ix_alerts_created_at", "created_at"),
        Index("ix_alerts_read", "read"),
    )
