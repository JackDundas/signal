from datetime import datetime
from sqlalchemy import String, DateTime, JSON, Float, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class MarketGreeksSnapshot(Base):
    __tablename__ = "market_greeks_snapshots"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    as_of: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    # Aggregate Greeks
    net_gamma_exposure: Mapped[float] = mapped_column(Float, nullable=True)
    net_delta_exposure: Mapped[float] = mapped_column(Float, nullable=True)
    net_vanna: Mapped[float] = mapped_column(Float, nullable=True)
    net_charm: Mapped[float] = mapped_column(Float, nullable=True)

    # Key levels
    gamma_flip_level: Mapped[float] = mapped_column(Float, nullable=True)
    major_call_wall: Mapped[float] = mapped_column(Float, nullable=True)
    major_put_wall: Mapped[float] = mapped_column(Float, nullable=True)

    # Vol
    iv_rank: Mapped[float] = mapped_column(Float, nullable=True)
    iv_percentile: Mapped[float] = mapped_column(Float, nullable=True)
    atm_iv: Mapped[float] = mapped_column(Float, nullable=True)
    skew: Mapped[float] = mapped_column(Float, nullable=True)

    # Full strike data and term structure stored as JSON
    gex_by_strike: Mapped[list] = mapped_column(JSON, default=list)
    term_structure: Mapped[list] = mapped_column(JSON, default=list)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("ix_greeks_symbol_as_of", "symbol", "as_of"),
    )
