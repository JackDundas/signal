from typing import Optional
from fastapi import APIRouter, Query
from pydantic import BaseModel
from app.services.market_data import get_quote, get_quotes, get_indices, search_tickers as _search

router = APIRouter(prefix="/market", tags=["market"])


class QuotesRequest(BaseModel):
    symbols: list[str]


@router.get("/quote/{symbol}")
async def get_market_quote(symbol: str):
    """Get a single ticker quote."""
    quote = await get_quote(symbol.upper())
    if quote:
        return quote
    return {"error": "Quote unavailable", "symbol": symbol.upper()}


@router.post("/quotes")
async def get_market_quotes(request: QuotesRequest):
    """Batch quote fetch."""
    symbols = [s.upper() for s in request.symbols[:50]]
    return await get_quotes(symbols)


@router.get("/indices")
async def get_market_indices():
    """Get all key market indices."""
    return await get_indices()


@router.get("/search")
async def search_tickers(q: str = Query(..., min_length=1)):
    """Search for tickers by name or symbol."""
    return await _search(q)
