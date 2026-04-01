from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.base import get_db
from app.services.market_data import get_options_chain, get_quote

router = APIRouter(prefix="/greeks", tags=["greeks"])


@router.get("/market/{symbol}")
async def get_market_greeks(symbol: str, db: AsyncSession = Depends(get_db)):
    """Get full market-wide Greeks dashboard for a symbol."""
    symbol = symbol.upper()
    data = await get_options_chain(symbol)
    if data:
        return data
    return {
        "error": "Greeks data unavailable",
        "message": "Configure Polygon.io API key for full options data. yfinance is used as fallback.",
        "symbol": symbol,
    }


@router.get("/gex/{symbol}")
async def get_gex_profile(symbol: str):
    """Get GEX profile (gamma exposure by strike)."""
    symbol = symbol.upper()
    data = await get_options_chain(symbol)
    if data:
        return {
            "symbol": symbol,
            "gex_by_strike": data.get("gex_by_strike", []),
            "net_gamma_exposure": data.get("net_gamma_exposure"),
            "gamma_flip_level": data.get("gamma_flip_level"),
            "as_of": data.get("as_of"),
        }
    return {"error": "No data", "symbol": symbol}


@router.get("/vol-surface/{symbol}")
async def get_vol_surface(symbol: str):
    """Get volatility term structure."""
    symbol = symbol.upper()
    data = await get_options_chain(symbol)
    if data:
        return {
            "symbol": symbol,
            "term_structure": data.get("term_structure", []),
            "atm_iv": data.get("atm_iv"),
            "iv_rank": data.get("iv_rank"),
            "skew": data.get("skew"),
            "as_of": data.get("as_of"),
        }
    return {"error": "No data", "symbol": symbol}


@router.get("/explained/{symbol}")
async def get_greeks_explained(symbol: str):
    """
    Return plain-English explanations of current Greeks readings.
    Static educational content + dynamic context.
    """
    symbol = symbol.upper()
    data = await get_options_chain(symbol)

    base = {
        "symbol": symbol,
        "delta": {
            "name": "Delta",
            "value": "N/A",
            "what_it_means": "Delta measures how much an option's price moves for every $1 move in the underlying. A delta of 0.5 means the option moves $0.50 for every $1 the stock moves.",
            "context": "Market delta exposure shows how many shares worth of directional risk dealers are carrying.",
            "sentiment": "neutral",
        },
        "gamma": {
            "name": "Gamma",
            "value": "N/A",
            "what_it_means": "Gamma is the rate of change of delta. High gamma means delta changes quickly — options near expiry have the most gamma. For the market, positive GEX means dealers buy dips and sell rips (stabilizing).",
            "context": "When net GEX is negative, dealers amplify moves rather than dampen them.",
            "sentiment": "neutral",
        },
        "theta": {
            "name": "Theta (Time Decay)",
            "value": "N/A",
            "what_it_means": "Theta is how much an option loses in value each day due to time passing, all else equal. The closer to expiration, the faster options decay.",
            "context": "In aggregate, theta drain accelerates in the final 30 days before expiry.",
            "sentiment": "neutral",
        },
        "vega": {
            "name": "Vega (Vol Sensitivity)",
            "value": "N/A",
            "what_it_means": "Vega measures how much an option's price changes for a 1% change in implied volatility. High vega = option is very sensitive to vol changes.",
            "context": "When IV rank is high, long vega positions are expensive. When IV rank is low, buying protection (long vega) is relatively cheap.",
            "sentiment": "neutral",
        },
        "vanna": {
            "name": "Vanna",
            "value": "N/A",
            "what_it_means": "Vanna measures how delta changes as volatility changes. It creates hedging flows when vol moves — dealers re-hedge deltas when IV spikes or drops.",
            "context": "Vanna flows are most powerful during vol spikes near expiry and can accelerate market moves.",
            "sentiment": "neutral",
        },
        "charm": {
            "name": "Charm (Delta Decay)",
            "value": "N/A",
            "what_it_means": "Charm is the rate at which delta changes over time. As options approach expiry, deltas of OTM options decay toward zero, forcing dealers to unwind hedges.",
            "context": "Charm flows are strongest in the week before large options expirations (OpEx). They can create predictable directional pressure.",
            "sentiment": "neutral",
        },
    }

    if data:
        gex = data.get("net_gamma_exposure", 0)
        iv_rank = data.get("iv_rank", 50)
        skew = data.get("skew", 0)

        base["gamma"]["value"] = f"${gex / 1e9:.2f}B net GEX"
        base["gamma"]["sentiment"] = "bull" if gex > 0 else "bear"
        base["gamma"]["context"] = (
            f"Net GEX is {'positive' if gex > 0 else 'negative'} at ${gex/1e9:.2f}B. "
            f"{'Dealers are long gamma — they will sell rallies and buy dips, dampening volatility.' if gex > 0 else 'Dealers are short gamma — they chase moves, amplifying volatility. Be careful.'}"
        )

        base["vega"]["value"] = f"{iv_rank:.0f} IV Rank"
        base["vega"]["sentiment"] = "bear" if iv_rank > 70 else ("bull" if iv_rank < 30 else "neutral")
        base["vega"]["context"] = (
            f"IV rank is {iv_rank:.0f}/100. "
            f"{'Options are expensive — selling premium has edge.' if iv_rank > 70 else ('Options are cheap — buying protection is relatively inexpensive.' if iv_rank < 30 else 'Options are fairly priced at current vol levels.')}"
        )

        base["vanna"]["value"] = f"Skew: {skew*100:.1f}%"
        base["vanna"]["sentiment"] = "bear" if skew > 0.03 else "neutral"
        base["vanna"]["context"] = (
            f"Put/call skew is {skew*100:.1f}%. "
            f"{'Market is paying significantly more for downside protection (puts) — reflects fear and hedging demand.' if skew > 0.03 else 'Skew is relatively flat — no extreme fear or complacency.'}"
        )

    return base
