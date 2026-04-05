import axios from "axios"

// In production (Vercel), NEXT_PUBLIC_API_URL points to the Render backend.
// In local dev, requests go to /api which Next.js proxies to localhost:8000.
const baseURL = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL}/api`
  : "/api"

const api = axios.create({
  baseURL,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
})

// ─── News ─────────────────────────────────────────────────────────────────────

export const newsApi = {
  getFeed: (params?: {
    asset_class?: string
    region?: string
    sentiment?: string
    sort_by?: "impact" | "recent"
    limit?: number
    offset?: number
  }) => api.get("/news/feed", { params }),

  getDigest: (date?: string) =>
    api.get("/news/digest", { params: { date } }),

  getArticle: (id: string) => api.get(`/news/articles/${id}`),

  refreshFeed: () => api.post("/news/refresh"),
}

// ─── Analysis ─────────────────────────────────────────────────────────────────

export const analysisApi = {
  getTicker: (symbol: string, force_refresh = false) =>
    api.get(`/analysis/ticker/${symbol}`, { params: { force_refresh } }),

  getBearCase: (symbol: string) =>
    api.get(`/analysis/ticker/${symbol}/bear`),

  getContrarian: (symbol: string) =>
    api.get(`/analysis/ticker/${symbol}/contrarian`),
}

// ─── Greeks ───────────────────────────────────────────────────────────────────

export const greeksApi = {
  getMarketGreeks: (symbol: string) =>
    api.get(`/greeks/market/${symbol}`),

  getGEXProfile: (symbol: string) =>
    api.get(`/greeks/gex/${symbol}`),

  getVolSurface: (symbol: string) =>
    api.get(`/greeks/vol-surface/${symbol}`),

  getExplained: (symbol: string) =>
    api.get(`/greeks/explained/${symbol}`),
}

// ─── Market Data ──────────────────────────────────────────────────────────────

export const marketApi = {
  getQuote: (symbol: string) => api.get(`/market/quote/${symbol}`),

  getQuotes: (symbols: string[]) =>
    api.post("/market/quotes", { symbols }),

  getIndices: () => api.get("/market/indices"),

  search: (query: string) =>
    api.get("/market/search", { params: { q: query } }),
}

// ─── Watchlist ────────────────────────────────────────────────────────────────

export const watchlistApi = {
  get: () => api.get("/watchlist"),
  add: (symbol: string, notes?: string) =>
    api.post("/watchlist", { symbol, notes }),
  remove: (symbol: string) => api.delete(`/watchlist/${symbol}`),
  update: (symbol: string, data: { notes?: string; alert_price_above?: number; alert_price_below?: number }) =>
    api.patch(`/watchlist/${symbol}`, data),
}

// ─── Alerts ───────────────────────────────────────────────────────────────────

export const alertsApi = {
  getAll: () => api.get("/alerts"),
  markRead: (id: string) => api.patch(`/alerts/${id}/read`),
  markAllRead: () => api.patch("/alerts/read-all"),
  dismiss: (id: string) => api.delete(`/alerts/${id}`),
}

// ─── Risk ─────────────────────────────────────────────────────────────────────

export const riskApi = {
  getYieldCurve: () => api.get("/risk/yield-curve"),

  calculateGreeks: (params: {
    spot: number; strike: number; days_to_expiry: number
    risk_free_rate?: number; volatility: number
    option_type?: "call" | "put"; quantity?: number
  }) => api.post("/risk/greeks", params),

  runMonteCarlo: (params: {
    tickers: string[]; weights: number[]
    horizon_days?: number; n_simulations?: number; confidence?: number
  }) => api.post("/risk/monte-carlo", params),

  calculateVar: (params: {
    tickers: string[]; weights: number[]; confidence?: number
  }) => api.post("/risk/var", params),

  runStressTest: (params: {
    tickers: string[]; weights: number[]
  }) => api.post("/risk/stress-test", params),
}

export default api
