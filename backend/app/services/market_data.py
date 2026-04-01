"""
Market data service.
Fetches quotes, options chains, and index data.
Uses yfinance with proper async handling via thread pool executor.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Optional
import httpx
import yfinance as yf
from loguru import logger

from app.core.config import get_settings
from app.core.cache import cache_get, cache_set

settings = get_settings()

_executor = ThreadPoolExecutor(max_workers=8)

INDICES = [
    {"index": "S&P 500",    "symbol": "^GSPC",    "region": "US"},
    {"index": "TSX",        "symbol": "^GSPTSE",  "region": "CA"},
    {"index": "NASDAQ",     "symbol": "^IXIC",    "region": "US"},
    {"index": "Russell 2K", "symbol": "^RUT",     "region": "US"},
    {"index": "VIX",        "symbol": "^VIX",     "region": "US"},
    {"index": "DXY",        "symbol": "DX-Y.NYB", "region": "GLOBAL"},
    {"index": "CAD/USD",    "symbol": "CADUSD=X", "region": "CA"},
    {"index": "Gold",       "symbol": "GC=F",     "region": "GLOBAL"},
    {"index": "WTI Oil",    "symbol": "CL=F",     "region": "GLOBAL"},
    {"index": "10Y UST",    "symbol": "^TNX",     "region": "US"},
]


def _fetch_quote_sync(symbol: str) -> Optional[dict]:
    """Synchronous yfinance fetch using history (more reliable than fast_info)."""
    try:
        ticker = yf.Ticker(symbol)
        hist = ticker.history(period="5d", auto_adjust=True)
        if hist.empty:
            return None

        price = float(hist["Close"].iloc[-1])
        prev  = float(hist["Close"].iloc[-2]) if len(hist) > 1 else price
        change = price - prev
        change_pct = (change / prev * 100) if prev else 0.0

        info = {}
        try:
            info = ticker.info or {}
        except Exception:
            pass

        return {
            "symbol":       symbol,
            "price":        round(price, 2),
            "change":       round(change, 2),
            "change_pct":   round(change_pct, 2),
            "volume":       int(hist["Volume"].iloc[-1]) if "Volume" in hist.columns else 0,
            "market_cap":   info.get("marketCap"),
            "name":         info.get("longName") or info.get("shortName") or symbol,
            "exchange":     info.get("exchange", ""),
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as e:
        logger.warning(f"yfinance quote failed for {symbol}: {e}")
        return None


def _fetch_index_sync(idx: dict) -> dict:
    """Fetch a single index — returns zero-filled dict on failure."""
    try:
        ticker = yf.Ticker(idx["symbol"])
        hist = ticker.history(period="5d", auto_adjust=True)
        if hist.empty:
            raise ValueError("empty history")

        price = float(hist["Close"].iloc[-1])
        prev  = float(hist["Close"].iloc[-2]) if len(hist) > 1 else price
        change = price - prev
        change_pct = (change / prev * 100) if prev else 0.0

        return {
            "index":      idx["index"],
            "symbol":     idx["symbol"],
            "region":     idx["region"],
            "value":      round(price, 2),
            "change":     round(change, 2),
            "change_pct": round(change_pct, 2),
        }
    except Exception as e:
        logger.warning(f"Index fetch failed for {idx['symbol']}: {e}")
        return {
            "index": idx["index"], "symbol": idx["symbol"], "region": idx["region"],
            "value": 0.0, "change": 0.0, "change_pct": 0.0,
        }


async def get_quote(symbol: str) -> Optional[dict]:
    """Get a single quote with Redis caching."""
    cache_key = f"quote:{symbol}"
    cached = await cache_get(cache_key)
    if cached:
        return cached

    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(_executor, _fetch_quote_sync, symbol)
    if result:
        await cache_set(cache_key, result, ttl=settings.cache_ttl_quote)
    return result


async def get_quotes(symbols: list[str]) -> dict[str, dict]:
    """Batch quote fetch in parallel."""
    tasks = [get_quote(s) for s in symbols]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    return {sym: res for sym, res in zip(symbols, results) if isinstance(res, dict)}


async def get_indices() -> list[dict]:
    """Fetch all market indices in parallel with caching."""
    cache_key = "indices:all"
    cached = await cache_get(cache_key)
    if cached:
        return cached

    loop = asyncio.get_event_loop()
    tasks = [loop.run_in_executor(_executor, _fetch_index_sync, idx) for idx in INDICES]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    valid = [r for r in results if isinstance(r, dict)]

    if valid:
        await cache_set(cache_key, valid, ttl=settings.cache_ttl_quote)
    return valid


async def get_options_chain(symbol: str) -> Optional[dict]:
    """Fetch options chain and compute market-wide Greeks."""
    cache_key = f"options:{symbol}"
    cached = await cache_get(cache_key)
    if cached:
        return cached

    if settings.polygon_api_key:
        result = await _get_options_polygon(symbol)
    else:
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(_executor, _get_options_yfinance_sync, symbol)

    if result:
        await cache_set(cache_key, result, ttl=settings.cache_ttl_greeks)
    return result


async def _get_options_polygon(symbol: str) -> Optional[dict]:
    url = f"https://api.polygon.io/v3/snapshot/options/{symbol}"
    params = {"apiKey": settings.polygon_api_key, "limit": 250}
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(url, params=params, timeout=20)
            if resp.status_code != 200:
                return None
            return _calculate_gex(symbol, resp.json().get("results", []), "polygon")
    except Exception as e:
        logger.error(f"Polygon options failed for {symbol}: {e}")
        return None


def _get_options_yfinance_sync(symbol: str) -> Optional[dict]:
    try:
        ticker = yf.Ticker(symbol)
        expirations = ticker.options[:4]
        if not expirations:
            return None

        contracts = []
        for exp in expirations:
            try:
                chain = ticker.option_chain(exp)
                for _, row in chain.calls.iterrows():
                    contracts.append({
                        "type": "call", "expiry": exp,
                        "strike": float(row.get("strike", 0)),
                        "openInterest": int(row.get("openInterest", 0) or 0),
                        "gamma": float(row.get("gamma", 0) or 0),
                        "delta": float(row.get("delta", 0) or 0),
                        "impliedVolatility": float(row.get("impliedVolatility", 0) or 0),
                    })
                for _, row in chain.puts.iterrows():
                    contracts.append({
                        "type": "put", "expiry": exp,
                        "strike": float(row.get("strike", 0)),
                        "openInterest": int(row.get("openInterest", 0) or 0),
                        "gamma": float(row.get("gamma", 0) or 0),
                        "delta": float(row.get("delta", 0) or 0),
                        "impliedVolatility": float(row.get("impliedVolatility", 0) or 0),
                    })
            except Exception:
                continue
        return _calculate_gex(symbol, contracts, "yfinance")
    except Exception as e:
        logger.error(f"yfinance options failed for {symbol}: {e}")
        return None


def _calculate_gex(symbol: str, contracts: list, source: str) -> dict:
    if not contracts:
        return _empty_greeks(symbol)

    strikes = [c.get("strike", 0) for c in contracts if c.get("strike")]
    if not strikes:
        return _empty_greeks(symbol)

    spot = sorted(strikes)[len(strikes) // 2]
    gex_map: dict[float, dict] = {}
    ivs_by_exp: dict[str, list] = {}
    call_oi: dict[float, float] = {}
    put_oi:  dict[float, float] = {}
    total_delta = 0.0

    for c in contracts:
        strike = c.get("strike", 0)
        oi     = c.get("openInterest", 0) or 0
        gamma  = c.get("gamma", 0) or 0
        delta  = c.get("delta", 0) or 0
        iv     = c.get("impliedVolatility", 0) or 0
        expiry = c.get("expiry", "")
        opt    = c.get("type", "call")
        if strike <= 0 or oi <= 0:
            continue

        gex = gamma * oi * 100 * (spot ** 2) * 0.01
        if opt == "call":
            gex = -gex
            call_oi[strike] = call_oi.get(strike, 0) + oi
        else:
            put_oi[strike] = put_oi.get(strike, 0) + oi

        if strike not in gex_map:
            gex_map[strike] = {"call_gex": 0.0, "put_gex": 0.0, "oi": 0}
        gex_map[strike]["call_gex" if opt == "call" else "put_gex"] += gex
        gex_map[strike]["oi"] += oi
        total_delta += delta * oi * 100 * (1 if opt == "call" else -1)
        if expiry and iv > 0:
            ivs_by_exp.setdefault(expiry, []).append(iv)

    gex_list, total_gex, cumulative, gamma_flip = [], 0.0, 0.0, spot
    for s in sorted(gex_map.keys()):
        d = gex_map[s]
        net = d["call_gex"] + d["put_gex"]
        total_gex += net
        gex_list.append({"strike": s, "call_gex": round(d["call_gex"], 0),
                         "put_gex": round(d["put_gex"], 0), "net_gex": round(net, 0),
                         "open_interest": d["oi"]})

    for item in gex_list:
        cumulative += item["net_gex"]
        if cumulative >= 0:
            gamma_flip = item["strike"]
            break

    call_wall = max((s for s in call_oi if s >= spot), key=lambda s: call_oi[s], default=spot * 1.05)
    put_wall  = max((s for s in put_oi  if s <= spot), key=lambda s: put_oi[s],  default=spot * 0.95)

    term = []
    for exp, ivs in sorted(ivs_by_exp.items()):
        avg = sum(ivs) / len(ivs)
        try:
            days = (datetime.strptime(exp, "%Y-%m-%d") - datetime.now()).days
        except Exception:
            days = 30
        term.append({"expiry": exp, "iv": round(avg, 4), "days_to_expiry": days})

    all_ivs = [iv for ivs in ivs_by_exp.values() for iv in ivs]
    atm_iv  = sum(all_ivs) / len(all_ivs) if all_ivs else 0.20
    iv_rank = min(100.0, max(0.0, (atm_iv - 0.10) / 0.70 * 100))
    otm_p = [c["impliedVolatility"] for c in contracts if c.get("type") == "put"
             and spot * 0.90 <= c.get("strike", 0) <= spot * 0.95 and c.get("impliedVolatility")]
    otm_c = [c["impliedVolatility"] for c in contracts if c.get("type") == "call"
             and spot * 1.05 <= c.get("strike", 0) <= spot * 1.10 and c.get("impliedVolatility")]
    skew = (sum(otm_p)/len(otm_p) - sum(otm_c)/len(otm_c)) if otm_p and otm_c else 0.0

    return {
        "symbol": symbol, "as_of": datetime.now(timezone.utc).isoformat(),
        "net_gamma_exposure": round(total_gex, 0), "net_delta_exposure": round(total_delta, 0),
        "net_vanna": 0.0, "net_charm": 0.0,
        "gamma_flip_level": round(gamma_flip, 2),
        "major_call_wall": round(call_wall, 2), "major_put_wall": round(put_wall, 2),
        "iv_rank": round(iv_rank, 1), "iv_percentile": round(iv_rank, 1),
        "atm_iv": round(atm_iv, 4), "skew": round(skew, 4),
        "term_structure": term[:8], "gex_by_strike": gex_list, "_source": source,
    }


def _empty_greeks(symbol: str) -> dict:
    return {
        "symbol": symbol, "as_of": datetime.now(timezone.utc).isoformat(),
        "net_gamma_exposure": 0, "net_delta_exposure": 0, "net_vanna": 0, "net_charm": 0,
        "gamma_flip_level": 0, "major_call_wall": 0, "major_put_wall": 0,
        "iv_rank": 0, "iv_percentile": 0, "atm_iv": 0, "skew": 0,
        "term_structure": [], "gex_by_strike": [],
    }


async def search_tickers(query: str) -> list[dict]:
    try:
        loop = asyncio.get_event_loop()
        def _search():
            r = yf.Search(query, max_results=10)
            return r.quotes if hasattr(r, "quotes") else []
        quotes = await loop.run_in_executor(_executor, _search)
        return [{"symbol": r.get("symbol",""), "name": r.get("longname") or r.get("shortname",""),
                 "exchange": r.get("exchange",""), "type": r.get("quoteType","")}
                for r in quotes if r.get("symbol")]
    except Exception:
        return []
