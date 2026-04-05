"""
Risk analytics endpoints: yield curve, Greeks calculator, Monte Carlo,
historical VaR, and energy stress testing.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from math import erf, sqrt, exp, log, pi
import numpy as np

router = APIRouter(prefix="/risk", tags=["risk"])
executor = ThreadPoolExecutor(max_workers=4)


# ─── Normal distribution helpers (no scipy needed) ───────────────────────────

def _ncdf(x: float) -> float:
    return 0.5 * (1.0 + erf(x / sqrt(2.0)))

def _npdf(x: float) -> float:
    return exp(-0.5 * x * x) / sqrt(2.0 * pi)


# ─── Black-Scholes ────────────────────────────────────────────────────────────

def _bs_greeks(S: float, K: float, T: float, r: float, sigma: float, option_type: str) -> dict:
    if T <= 1e-6:
        intrinsic = max(0.0, S - K) if option_type == "call" else max(0.0, K - S)
        return {
            "price": intrinsic, "delta": 1.0 if (S > K and option_type == "call") else 0.0,
            "gamma": 0.0, "theta": 0.0, "vega": 0.0, "rho": 0.0,
            "intrinsic_value": intrinsic, "time_value": 0.0,
        }

    d1 = (log(S / K) + (r + 0.5 * sigma ** 2) * T) / (sigma * sqrt(T))
    d2 = d1 - sigma * sqrt(T)

    if option_type == "call":
        price = S * _ncdf(d1) - K * exp(-r * T) * _ncdf(d2)
        delta = _ncdf(d1)
        rho   = K * T * exp(-r * T) * _ncdf(d2) / 100.0
        theta = (-(S * _npdf(d1) * sigma) / (2.0 * sqrt(T))
                 - r * K * exp(-r * T) * _ncdf(d2)) / 365.0
    else:
        price = K * exp(-r * T) * _ncdf(-d2) - S * _ncdf(-d1)
        delta = -_ncdf(-d1)
        rho   = -K * T * exp(-r * T) * _ncdf(-d2) / 100.0
        theta = (-(S * _npdf(d1) * sigma) / (2.0 * sqrt(T))
                 + r * K * exp(-r * T) * _ncdf(-d2)) / 365.0

    gamma    = _npdf(d1) / (S * sigma * sqrt(T))
    vega     = S * _npdf(d1) * sqrt(T) / 100.0
    intrinsic = max(0.0, S - K) if option_type == "call" else max(0.0, K - S)

    return {
        "price":           round(price, 4),
        "delta":           round(delta, 4),
        "gamma":           round(gamma, 6),
        "theta":           round(theta, 4),
        "vega":            round(vega, 4),
        "rho":             round(rho, 4),
        "intrinsic_value": round(intrinsic, 4),
        "time_value":      round(max(0.0, price - intrinsic), 4),
    }


# ─── Yield curve ─────────────────────────────────────────────────────────────

US_YIELD_MAP = {"3M": "^IRX", "5Y": "^FVX", "10Y": "^TNX", "30Y": "^TYX"}
FULL_CURVE_MATURITIES = [
    ("1M", 1/12), ("3M", 3/12), ("6M", 6/12), ("1Y", 1.0),
    ("2Y", 2.0),  ("3Y", 3.0),  ("5Y", 5.0),  ("7Y", 7.0),
    ("10Y", 10.0), ("20Y", 20.0), ("30Y", 30.0),
]

def _fetch_yield_curve():
    import yfinance as yf

    raw: dict[str, Optional[float]] = {}
    history: dict[str, list] = {}

    for label, sym in US_YIELD_MAP.items():
        try:
            t = yf.Ticker(sym)
            hist = t.history(period="1y")
            if not hist.empty:
                raw[label] = float(hist["Close"].iloc[-1])
                history[label] = [
                    {"date": d.strftime("%Y-%m-%d"), "value": round(float(v), 3)}
                    for d, v in zip(hist.index, hist["Close"])
                ]
        except Exception:
            raw[label] = None

    # Build full curve via linear interpolation between known points
    known_x = [m for lbl, m in [("3M", 3/12), ("5Y", 5.0), ("10Y", 10.0), ("30Y", 30.0)]
               if raw.get(lbl) is not None]
    known_y = [raw[lbl] for lbl in ["3M", "5Y", "10Y", "30Y"] if raw.get(lbl) is not None]

    curve = []
    for label, years in FULL_CURVE_MATURITIES:
        if label in raw and raw[label] is not None:
            curve.append({"maturity": label, "years": years, "yield": raw[label]})
        elif len(known_x) >= 2:
            y_interp = round(float(np.interp(years, known_x, known_y)), 3)
            curve.append({"maturity": label, "years": years, "yield": y_interp, "interpolated": True})

    # Key spreads
    spreads = {}
    if raw.get("10Y") and raw.get("3M"):
        spreads["3M_10Y"] = round(raw["10Y"] - raw["3M"], 3)
    if raw.get("10Y") and raw.get("5Y"):
        spreads["5Y_10Y"] = round(raw["10Y"] - raw["5Y"], 3)
    if raw.get("30Y") and raw.get("10Y"):
        spreads["10Y_30Y"] = round(raw["30Y"] - raw["10Y"], 3)

    inverted = (spreads.get("3M_10Y", 0.0) or 0.0) < 0

    # Historical spread series for chart
    spread_history = []
    if "3M" in history and "10Y" in history:
        h3m  = {d["date"]: d["value"] for d in history["3M"]}
        h10y = {d["date"]: d["value"] for d in history["10Y"]}
        for date in sorted(set(h3m) & set(h10y)):
            spread_history.append({
                "date": date,
                "spread": round(h10y[date] - h3m[date], 3),
                "y10": h10y[date],
                "y3m": h3m[date],
            })

    return {
        "curve": curve,
        "raw": raw,
        "spreads": spreads,
        "inverted": inverted,
        "spread_history": spread_history,
        "as_of": datetime.utcnow().isoformat(),
    }


# ─── Monte Carlo simulation ───────────────────────────────────────────────────

def _run_simulation(tickers: list, weights: list, horizon: int, n_sims: int, confidence: float):
    import pandas as pd
    import yfinance as yf

    w = np.array(weights, dtype=float)

    if len(tickers) == 1:
        raw = yf.download(tickers[0], period="2y", progress=False, auto_adjust=True)["Close"]
        data = raw.to_frame(name=tickers[0]) if isinstance(raw, pd.Series) else raw
    else:
        data = yf.download(tickers, period="2y", progress=False, auto_adjust=True)["Close"]

    data = data.dropna()
    if data.empty:
        raise ValueError("No price data returned")

    returns = data.pct_change().dropna()

    # Re-align to available tickers
    available = [t for t in tickers if t in returns.columns]
    if not available:
        raise ValueError("None of the requested tickers have data")
    returns = returns[available]
    w = w[[tickers.index(t) for t in available]]
    w = w / w.sum()

    mu  = returns.mean().values
    cov = returns.cov().values

    np.random.seed(42)
    try:
        L = np.linalg.cholesky(cov + np.eye(len(available)) * 1e-8)
    except np.linalg.LinAlgError:
        L = np.diag(np.sqrt(np.maximum(np.diag(cov), 0)))

    paths = np.zeros((n_sims, horizon))
    for i in range(n_sims):
        z       = np.random.standard_normal((horizon, len(available)))
        shocks  = z @ L.T
        daily   = mu + shocks
        port    = daily @ w
        paths[i] = np.cumprod(1 + port) - 1

    p10 = np.percentile(paths, 10, axis=0)
    p25 = np.percentile(paths, 25, axis=0)
    p50 = np.percentile(paths, 50, axis=0)
    p75 = np.percentile(paths, 75, axis=0)
    p90 = np.percentile(paths, 90, axis=0)
    pfe = np.percentile(paths, int(confidence * 100), axis=0)

    terminal = paths[:, -1]
    var_pct  = float(np.percentile(terminal, (1 - confidence) * 100))
    tail     = terminal[terminal <= var_pct]
    cvar_pct = float(tail.mean()) if len(tail) > 0 else var_pct

    port_daily = (returns @ w).values
    var_1d  = float(np.percentile(port_daily, (1 - confidence) * 100))
    var_10d = var_1d * sqrt(10)

    fan = [
        {
            "day": d + 1,
            "p10": round(float(p10[d]) * 100, 2),
            "p25": round(float(p25[d]) * 100, 2),
            "p50": round(float(p50[d]) * 100, 2),
            "p75": round(float(p75[d]) * 100, 2),
            "p90": round(float(p90[d]) * 100, 2),
            "pfe": round(float(pfe[d]) * 100, 2),
        }
        for d in range(horizon)
    ]

    return {
        "fan_chart":              fan,
        "terminal_distribution":  [round(float(x) * 100, 2) for x in terminal],
        "var":                    round(var_pct * 100, 2),
        "cvar":                   round(cvar_pct * 100, 2),
        "var_1d":                 round(var_1d * 100, 2),
        "var_10d":                round(var_10d * 100, 2),
        "max_pfe":                round(float(pfe.max()) * 100, 2),
        "expected_return":        round(float(p50[-1]) * 100, 2),
        "n_simulations":          n_sims,
        "horizon_days":           horizon,
        "confidence":             confidence,
        "tickers":                available,
        "weights":                w.tolist(),
    }


# ─── Historical VaR ───────────────────────────────────────────────────────────

def _historical_var(tickers: list, weights: list, confidence: float):
    import pandas as pd
    import yfinance as yf

    w = np.array(weights, dtype=float)

    if len(tickers) == 1:
        raw = yf.download(tickers[0], period="2y", progress=False, auto_adjust=True)["Close"]
        data = raw.to_frame(name=tickers[0]) if isinstance(raw, pd.Series) else raw
    else:
        data = yf.download(tickers, period="2y", progress=False, auto_adjust=True)["Close"]

    data = data.dropna()
    returns = data.pct_change().dropna()
    available = [t for t in tickers if t in returns.columns]
    returns = returns[available]
    w = w[[tickers.index(t) for t in available]]
    w = w / w.sum()

    port = (returns @ w).values
    var_1d  = float(np.percentile(port, (1 - confidence) * 100))
    var_10d = var_1d * sqrt(10)
    cvar    = float(port[port <= var_1d].mean()) if len(port[port <= var_1d]) > 0 else var_1d

    # Histogram
    hist_counts, bin_edges = np.histogram(port * 100, bins=50)
    distribution = [
        {"bin": round(float(bin_edges[i]), 3), "count": int(hist_counts[i])}
        for i in range(len(hist_counts))
    ]

    # Per-asset contribution
    contributions = []
    for i, ticker in enumerate(available):
        col = returns[ticker].values
        a_var = float(np.percentile(col, (1 - confidence) * 100))
        contributions.append({
            "ticker":       ticker,
            "weight":       round(float(w[i]), 4),
            "var_1d":       round(a_var * 100, 2),
            "weighted_var": round(a_var * float(w[i]) * 100, 2),
        })

    return {
        "var_1d":          round(var_1d * 100, 2),
        "var_10d":         round(var_10d * 100, 2),
        "cvar_1d":         round(cvar * 100, 2),
        "distribution":    distribution,
        "contributions":   contributions,
        "n_observations":  len(port),
        "confidence":      confidence,
    }


# ─── Energy stress test ───────────────────────────────────────────────────────

STRESS_SCENARIOS = [
    {
        "id": "oil_crash",
        "name": "Oil Price Crash",
        "description": "WTI drops 40% — demand destruction / OPEC supply war (2020 analogue)",
        "shocks": {"CL=F": -0.40, "BZ=F": -0.38, "CADUSD=X": -0.08, "^GSPTSE": -0.15},
        "tag": "Historical: March 2020",
        "color": "red",
    },
    {
        "id": "oil_spike",
        "name": "Oil Supply Shock",
        "description": "WTI surges 40% on geopolitical disruption (2022 Russia/Ukraine analogue)",
        "shocks": {"CL=F": 0.40, "BZ=F": 0.38, "CADUSD=X": 0.05, "^GSPTSE": 0.08},
        "tag": "Historical: Feb 2022",
        "color": "green",
    },
    {
        "id": "cad_devaluation",
        "name": "CAD Devaluation",
        "description": "Canadian dollar weakens 10% vs USD on trade shock / commodity selloff",
        "shocks": {"CADUSD=X": -0.10, "CL=F": -0.15, "^GSPTSE": -0.10},
        "tag": "Hypothetical",
        "color": "amber",
    },
    {
        "id": "rate_shock",
        "name": "Rate Shock +200bps",
        "description": "Emergency BoC hike — duration assets reprice sharply, credit spreads widen",
        "shocks": {"^TNX": 2.0, "^GSPTSE": -0.18, "CL=F": -0.10},
        "tag": "Stress scenario",
        "color": "red",
    },
    {
        "id": "energy_selloff",
        "name": "Energy Sector Rotation",
        "description": "ESG-driven rotation out of energy equities — 25% sector drawdown",
        "shocks": {"CL=F": -0.25, "BZ=F": -0.22, "^GSPTSE": -0.12, "CADUSD=X": -0.06},
        "tag": "Stress scenario",
        "color": "amber",
    },
    {
        "id": "global_recession",
        "name": "Global Recession",
        "description": "Coordinated multi-factor stress: oil -30%, TSX -20%, CAD -8%",
        "shocks": {"CL=F": -0.30, "BZ=F": -0.28, "^GSPTSE": -0.20, "CADUSD=X": -0.08, "^TNX": -1.0},
        "tag": "Severe stress",
        "color": "red",
    },
]

FACTOR_LABELS = {
    "CL=F":     "WTI Crude Oil",
    "BZ=F":     "Brent Crude",
    "CADUSD=X": "CAD/USD",
    "^GSPTSE":  "TSX Composite",
    "^TNX":     "US 10Y Yield",
}


def _run_stress_test(tickers: list, weights: list):
    import pandas as pd
    import yfinance as yf

    factors = list(FACTOR_LABELS.keys())
    all_syms = list(dict.fromkeys(tickers + factors))

    if len(all_syms) == 1:
        raw = yf.download(all_syms[0], period="2y", progress=False, auto_adjust=True)["Close"]
        data = raw.to_frame(name=all_syms[0]) if isinstance(raw, pd.Series) else raw
    else:
        data = yf.download(all_syms, period="2y", progress=False, auto_adjust=True)["Close"]

    data = data.dropna()
    returns = data.pct_change().dropna()

    w = np.array(weights, dtype=float)
    available = [t for t in tickers if t in returns.columns]
    port_returns = returns[available] @ (w / w.sum())

    # OLS beta of portfolio on each factor
    betas: dict[str, float] = {}
    for fac in factors:
        if fac in returns.columns:
            aligned = pd.concat([port_returns, returns[fac]], axis=1).dropna()
            if len(aligned) > 30:
                cov_mat = np.cov(aligned.values.T)
                betas[fac] = float(cov_mat[0, 1] / cov_mat[1, 1]) if cov_mat[1, 1] != 0 else 0.0
            else:
                betas[fac] = 0.0
        else:
            betas[fac] = 0.0

    results = []
    for s in STRESS_SCENARIOS:
        total = 0.0
        factor_impacts = []
        for fac, shock in s["shocks"].items():
            beta   = betas.get(fac, 0.0)
            impact = beta * shock
            total += impact
            factor_impacts.append({
                "factor":       fac,
                "factor_label": FACTOR_LABELS.get(fac, fac),
                "shock_pct":    round(shock * 100, 1),
                "beta":         round(beta, 3),
                "impact_pct":   round(impact * 100, 2),
            })
        severity = "severe" if total < -0.15 else "moderate" if total < -0.05 else "mild" if total < 0 else "positive"
        results.append({
            "id":               s["id"],
            "name":             s["name"],
            "description":      s["description"],
            "tag":              s["tag"],
            "color":            s["color"],
            "portfolio_impact": round(total * 100, 2),
            "severity":         severity,
            "factor_impacts":   factor_impacts,
        })

    sensitivity = [
        {"factor": f, "label": FACTOR_LABELS[f], "beta": round(betas.get(f, 0.0), 3)}
        for f in factors
    ]

    return {
        "scenarios":          results,
        "factor_sensitivity": sensitivity,
        "tickers":            available,
        "weights":            (w / w.sum()).tolist(),
    }


# ─── Pydantic schemas ─────────────────────────────────────────────────────────

class GreeksRequest(BaseModel):
    spot: float
    strike: float
    days_to_expiry: int
    risk_free_rate: float = 0.045
    volatility: float
    option_type: str = "call"
    quantity: int = 1


class PortfolioRequest(BaseModel):
    tickers: list[str]
    weights: list[float]
    horizon_days: int = 252
    n_simulations: int = 1000
    confidence: float = 0.95


class VaRRequest(BaseModel):
    tickers: list[str]
    weights: list[float]
    confidence: float = 0.95


class StressRequest(BaseModel):
    tickers: list[str]
    weights: list[float]


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/yield-curve")
async def get_yield_curve():
    loop = asyncio.get_event_loop()
    try:
        return await loop.run_in_executor(executor, _fetch_yield_curve)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/greeks")
async def calculate_greeks(req: GreeksRequest):
    if req.option_type not in ("call", "put"):
        raise HTTPException(400, "option_type must be 'call' or 'put'")
    if req.volatility <= 0 or req.volatility > 5:
        raise HTTPException(400, "volatility must be 0–5 (e.g. 0.25 = 25%)")
    if req.spot <= 0 or req.strike <= 0:
        raise HTTPException(400, "spot and strike must be positive")

    T = req.days_to_expiry / 365.0
    g = _bs_greeks(req.spot, req.strike, T, req.risk_free_rate, req.volatility, req.option_type)

    mult = req.quantity * 100
    moneyness = "ATM"
    if req.option_type == "call":
        if req.spot > req.strike * 1.02:  moneyness = "ITM"
        elif req.spot < req.strike * 0.98: moneyness = "OTM"
    else:
        if req.spot < req.strike * 0.98:  moneyness = "ITM"
        elif req.spot > req.strike * 1.02: moneyness = "OTM"

    breakeven = (req.strike + g["price"]) if req.option_type == "call" else (req.strike - g["price"])

    # P&L at expiry across a range of spot prices (for chart)
    lo, hi = req.spot * 0.7, req.spot * 1.3
    spot_range = np.linspace(lo, hi, 60)
    pnl_at_expiry = []
    for s in spot_range:
        intrinsic = max(0.0, s - req.strike) if req.option_type == "call" else max(0.0, req.strike - s)
        pnl_at_expiry.append({
            "spot": round(float(s), 2),
            "pnl":  round((intrinsic - g["price"]) * mult, 2),
        })

    return {
        **g,
        "dollar_delta": round(g["delta"] * req.spot * mult, 2),
        "dollar_gamma": round(g["gamma"] * req.spot ** 2 * 0.01 * mult, 2),
        "dollar_theta": round(g["theta"] * mult, 2),
        "dollar_vega":  round(g["vega"] * mult, 2),
        "moneyness":    moneyness,
        "breakeven":    round(breakeven, 2),
        "pnl_at_expiry": pnl_at_expiry,
    }


@router.post("/monte-carlo")
async def run_monte_carlo(req: PortfolioRequest):
    if len(req.tickers) != len(req.weights):
        raise HTTPException(400, "tickers and weights must be the same length")
    if abs(sum(req.weights) - 1.0) > 0.02:
        raise HTTPException(400, "weights must sum to 1.0")
    if req.n_simulations > 5000:
        raise HTTPException(400, "max 5 000 simulations per request")
    loop = asyncio.get_event_loop()
    try:
        return await loop.run_in_executor(
            executor, _run_simulation,
            req.tickers, req.weights, req.horizon_days, req.n_simulations, req.confidence,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/var")
async def calculate_var(req: VaRRequest):
    if len(req.tickers) != len(req.weights):
        raise HTTPException(400, "tickers and weights must be the same length")
    if abs(sum(req.weights) - 1.0) > 0.02:
        raise HTTPException(400, "weights must sum to 1.0")
    loop = asyncio.get_event_loop()
    try:
        return await loop.run_in_executor(
            executor, _historical_var,
            req.tickers, req.weights, req.confidence,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/stress-test")
async def run_stress_test(req: StressRequest):
    if len(req.tickers) != len(req.weights):
        raise HTTPException(400, "tickers and weights must be the same length")
    loop = asyncio.get_event_loop()
    try:
        return await loop.run_in_executor(
            executor, _run_stress_test,
            req.tickers, req.weights,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
