from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import Optional

from app.db.base import get_db
from app.models.market import WatchlistItem
from app.services.market_data import get_quote

router = APIRouter(prefix="/watchlist", tags=["watchlist"])


class AddWatchlistRequest(BaseModel):
    symbol: str
    notes: Optional[str] = None


class UpdateWatchlistRequest(BaseModel):
    notes: Optional[str] = None
    alert_price_above: Optional[float] = None
    alert_price_below: Optional[float] = None


@router.get("")
async def get_watchlist(db: AsyncSession = Depends(get_db)):
    """Get all watchlist items with live quotes."""
    result = await db.execute(select(WatchlistItem).order_by(WatchlistItem.added_at.desc()))
    items = result.scalars().all()

    watchlist = []
    for item in items:
        quote = await get_quote(item.symbol)
        watchlist.append({
            "id": item.id,
            "symbol": item.symbol,
            "name": item.name,
            "exchange": item.exchange,
            "region": item.region,
            "asset_class": item.asset_class,
            "notes": item.notes,
            "alert_price_above": item.alert_price_above,
            "alert_price_below": item.alert_price_below,
            "added_at": item.added_at.isoformat() if item.added_at else None,
            "quote": quote,
        })

    return watchlist


@router.post("")
async def add_to_watchlist(request: AddWatchlistRequest, db: AsyncSession = Depends(get_db)):
    """Add a symbol to the watchlist."""
    symbol = request.symbol.upper()

    existing = await db.execute(select(WatchlistItem).where(WatchlistItem.symbol == symbol))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail=f"{symbol} is already in your watchlist")

    quote = await get_quote(symbol)
    item = WatchlistItem(
        symbol=symbol,
        name=quote.get("name") if quote else None,
        exchange=quote.get("exchange") if quote else None,
        notes=request.notes,
    )
    db.add(item)
    await db.commit()
    return {"message": f"{symbol} added to watchlist", "symbol": symbol}


@router.delete("/{symbol}")
async def remove_from_watchlist(symbol: str, db: AsyncSession = Depends(get_db)):
    """Remove a symbol from the watchlist."""
    symbol = symbol.upper()
    result = await db.execute(select(WatchlistItem).where(WatchlistItem.symbol == symbol))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail=f"{symbol} not in watchlist")
    await db.delete(item)
    await db.commit()
    return {"message": f"{symbol} removed from watchlist"}


@router.patch("/{symbol}")
async def update_watchlist_item(
    symbol: str,
    request: UpdateWatchlistRequest,
    db: AsyncSession = Depends(get_db),
):
    """Update watchlist item notes or price alerts."""
    symbol = symbol.upper()
    result = await db.execute(select(WatchlistItem).where(WatchlistItem.symbol == symbol))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail=f"{symbol} not in watchlist")

    if request.notes is not None:
        item.notes = request.notes
    if request.alert_price_above is not None:
        item.alert_price_above = request.alert_price_above
    if request.alert_price_below is not None:
        item.alert_price_below = request.alert_price_below

    await db.commit()
    return {"message": f"{symbol} updated"}
