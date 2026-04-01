// ─── Market Data ────────────────────────────────────────────────────────────

export type AssetClass = "equity" | "option" | "fixed_income" | "commodity" | "fx" | "crypto"
export type Region = "CA" | "US" | "GLOBAL"
export type Sentiment = "bear" | "bull" | "neutral"
export type AlertSeverity = "low" | "medium" | "high" | "critical"

export interface Ticker {
  symbol: string
  name: string
  exchange: string
  region: Region
  asset_class: AssetClass
  price?: number
  change?: number
  change_pct?: number
  volume?: number
  market_cap?: number
  last_updated?: string
}

export interface MarketSummary {
  index: string
  name: string
  value: number
  change: number
  change_pct: number
  region: Region
}

// ─── News ────────────────────────────────────────────────────────────────────

export interface NewsArticle {
  id: string
  title: string
  summary: string
  source: string
  source_url: string
  published_at: string
  asset_classes: AssetClass[]
  tickers_mentioned: string[]
  regions: Region[]
  sentiment: Sentiment
  relevance_score: number       // 0–1, AI-assigned market importance
  impact_level: "high" | "medium" | "low"  // derived from relevance_score
  original_url: string
}

export interface DailyDigest {
  date: string
  generated_at: string
  market_overview: string
  top_risks: string[]
  key_themes: string[]
  articles: NewsArticle[]
  watchlist_impacts: WatchlistImpact[]
}

export interface WatchlistImpact {
  symbol: string
  impact_summary: string
  sentiment: Sentiment
  articles: string[]  // article ids
}

// ─── Analysis ────────────────────────────────────────────────────────────────

export interface BearCase {
  title: string
  points: AnalysisPoint[]
  risk_rating: number  // 1-10, higher = more risk
  key_metrics: MetricExplanation[]
}

export interface BullCase {
  title: string
  points: AnalysisPoint[]
  conviction_rating: number  // 1-10
  key_metrics: MetricExplanation[]
}

export interface AnalysisPoint {
  heading: string
  explanation: string  // plain English
  severity: "low" | "medium" | "high"
}

export interface MetricExplanation {
  name: string
  value: string | number
  what_it_means: string  // plain English explanation
  context: string        // is this good or bad right now?
  sentiment: Sentiment
}

export interface TickerAnalysis {
  symbol: string
  generated_at: string
  overall_verdict: Sentiment
  one_line_summary: string
  bear_case: BearCase
  bull_case: BullCase
  neutral_perspective: string
  contrarian_take: string   // the thing most people are missing
  time_horizon: "short" | "medium" | "long"
  analyst_consensus?: string
}

// ─── Greeks ──────────────────────────────────────────────────────────────────

export interface MarketGreeks {
  symbol: string
  as_of: string
  // Aggregate market Greeks
  net_gamma_exposure: number   // $ GEX
  net_delta_exposure: number
  net_vanna: number
  net_charm: number
  // Key levels
  gamma_flip_level: number    // price where gamma flips neg/pos
  major_call_wall: number
  major_put_wall: number
  // Vol surface
  iv_rank: number             // 0-100
  iv_percentile: number
  atm_iv: number
  skew: number                // put/call skew
  term_structure: TermStructurePoint[]
  // Strike breakdown
  gex_by_strike: GEXByStrike[]
}

export interface TermStructurePoint {
  expiry: string
  iv: number
  days_to_expiry: number
}

export interface GEXByStrike {
  strike: number
  call_gex: number
  put_gex: number
  net_gex: number
  open_interest: number
}

export interface GreeksExplained {
  delta: MetricExplanation
  gamma: MetricExplanation
  theta: MetricExplanation
  vega: MetricExplanation
  vanna: MetricExplanation
  charm: MetricExplanation
}

// ─── Watchlist ────────────────────────────────────────────────────────────────

export interface WatchlistItem {
  id: string
  symbol: string
  ticker: Ticker
  added_at: string
  notes?: string
  alert_price_above?: number
  alert_price_below?: number
  latest_analysis?: TickerAnalysis
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

export interface Alert {
  id: string
  symbol: string
  message: string
  severity: AlertSeverity
  created_at: string
  read: boolean
  type: "price" | "news" | "greeks" | "macro"
}
