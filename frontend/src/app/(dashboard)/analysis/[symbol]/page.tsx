"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { analysisApi, marketApi, watchlistApi } from "@/lib/api"
import {
  cn,
  formatCurrency,
  formatPct,
  getChangeClass,
  getRiskLabel,
  sentimentBg,
  sentimentColor,
  sentimentLabel,
  relativeTime,
} from "@/lib/utils"
import type { TickerAnalysis, Ticker } from "@/types"
import {
  TrendingDown,
  TrendingUp,
  Minus,
  AlertTriangle,
  BookmarkPlus,
  RefreshCw,
  Loader2,
  Info,
  ArrowLeft,
} from "lucide-react"

export default function AnalysisPage() {
  const { symbol } = useParams<{ symbol: string }>()
  const router = useRouter()
  const [analysis, setAnalysis] = useState<TickerAnalysis | null>(null)
  const [ticker, setTicker] = useState<Ticker | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState<"bear" | "bull" | "neutral">("bear")
  const [watchlistAdded, setWatchlistAdded] = useState(false)

  const load = async (force = false) => {
    if (force) setRefreshing(true)
    else setLoading(true)
    try {
      const [analysisRes, quoteRes] = await Promise.all([
        analysisApi.getTicker(symbol.toUpperCase(), force),
        marketApi.getQuote(symbol.toUpperCase()),
      ])
      setAnalysis(analysisRes.data)
      setTicker(quoteRes.data)
    } catch {
      // handled in UI
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => { load() }, [symbol])

  const handleWatchlist = async () => {
    await watchlistApi.add(symbol.toUpperCase())
    setWatchlistAdded(true)
    setTimeout(() => setWatchlistAdded(false), 2000)
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Generating analysis for {symbol.toUpperCase()}…</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">

      {/* Back + Header */}
      <div>
        <button
          onClick={() => router.push("/analysis")}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          All Analysis
        </button>

        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold font-mono text-foreground">{symbol.toUpperCase()}</h1>
              {ticker && (
                <span className="text-lg font-mono text-muted-foreground">{ticker.name}</span>
              )}
            </div>
            {ticker && (
              <div className="flex items-center gap-4 mt-2">
                <span className="text-2xl font-bold font-mono text-foreground">
                  {formatCurrency(ticker.price || 0, ticker.region === "CA" ? "CAD" : "USD")}
                </span>
                <span className={cn("text-lg font-mono", getChangeClass(ticker.change_pct || 0))}>
                  {formatPct(ticker.change_pct || 0)}
                </span>
              </div>
            )}
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button
              onClick={handleWatchlist}
              className={cn(
                "flex items-center gap-2 px-3 py-2 border rounded-md text-sm transition-colors",
                watchlistAdded
                  ? "bg-green-500/10 text-green-600 border-green-500/30"
                  : "bg-secondary border-border text-foreground hover:bg-accent"
              )}
            >
              <BookmarkPlus className="w-4 h-4" />
              {watchlistAdded ? "Added!" : "Watch"}
            </button>
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="flex items-center gap-2 px-3 py-2 bg-primary text-white rounded-md text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {analysis ? (
        <>
          {/* Verdict banner */}
          <div
            className={cn(
              "p-5 rounded-xl border card-shadow",
              analysis.overall_verdict === "bear"
                ? "bear-gradient border-red-500/30"
                : analysis.overall_verdict === "bull"
                ? "bull-gradient border-green-500/30"
                : "neutral-gradient border-amber-500/30"
            )}
          >
            <div className="flex items-center gap-3 mb-2">
              {analysis.overall_verdict === "bear" ? (
                <TrendingDown className="w-5 h-5 text-red-500" />
              ) : analysis.overall_verdict === "bull" ? (
                <TrendingUp className="w-5 h-5 text-green-500" />
              ) : (
                <Minus className="w-5 h-5 text-amber-500" />
              )}
              <span
                className={cn(
                  "text-sm font-semibold px-2.5 py-0.5 rounded-full border",
                  sentimentBg(analysis.overall_verdict)
                )}
              >
                {sentimentLabel(analysis.overall_verdict)} Verdict
              </span>
              <span className="text-xs text-muted-foreground ml-auto">
                {relativeTime(analysis.generated_at)}
              </span>
            </div>
            <p className="text-base text-foreground font-medium leading-relaxed">
              {analysis.one_line_summary}
            </p>
          </div>

          {/* Contrarian take */}
          <div className="bg-white border border-amber-500/30 rounded-xl p-5 card-shadow">
            <div className="flex items-center gap-2 mb-2">
              <Info className="w-4 h-4 text-amber-500" />
              <h3 className="font-semibold text-amber-600 text-sm">What Most Investors Are Missing</h3>
            </div>
            <p className="text-sm text-foreground leading-relaxed">{analysis.contrarian_take}</p>
          </div>

          {/* Tabs */}
          <div className="flex gap-0 border-b border-border">
            {(["bear", "bull", "neutral"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "px-5 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px",
                  activeTab === tab
                    ? tab === "bear"
                      ? "border-red-500 text-red-600"
                      : tab === "bull"
                      ? "border-green-500 text-green-600"
                      : "border-amber-500 text-amber-600"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {tab === "bear" ? "🐻 Bear Case" : tab === "bull" ? "🐂 Bull Case" : "⚖️ Balanced View"}
              </button>
            ))}
          </div>

          {/* Bear Case */}
          {activeTab === "bear" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-foreground">
                    {analysis.bear_case.title || `Risks & caution on ${symbol.toUpperCase()}`}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Risk rating:{" "}
                    <span className={cn("font-medium", getRiskLabel(analysis.bear_case.risk_rating).color)}>
                      {analysis.bear_case.risk_rating}/10 — {getRiskLabel(analysis.bear_case.risk_rating).label}
                    </span>
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {analysis.bear_case.points.map((point, i) => (
                  <PointCard key={i} point={point} color="red" />
                ))}
              </div>
              <MetricsGrid metrics={analysis.bear_case.key_metrics} />
            </div>
          )}

          {/* Bull Case */}
          {activeTab === "bull" && (
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-foreground">
                  {analysis.bull_case.title || `Opportunities & tailwinds for ${symbol.toUpperCase()}`}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Conviction rating:{" "}
                  <span className="font-medium text-green-600">
                    {analysis.bull_case.conviction_rating}/10
                  </span>
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {analysis.bull_case.points.map((point, i) => (
                  <PointCard key={i} point={point} color="green" />
                ))}
              </div>
              <MetricsGrid metrics={analysis.bull_case.key_metrics} />
            </div>
          )}

          {/* Neutral / Balanced View */}
          {activeTab === "neutral" && (
            <div className="space-y-4">
              <div className="bg-white border border-border rounded-xl p-5 card-shadow">
                <h3 className="font-semibold text-foreground mb-3">Balanced Perspective</h3>
                <p className="text-sm text-foreground leading-relaxed">{analysis.neutral_perspective}</p>
              </div>
              {/* Side by side summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4">
                  <p className="text-xs font-semibold text-red-600 uppercase tracking-wider mb-2">Bear Summary</p>
                  <ul className="space-y-1.5">
                    {analysis.bear_case.points.slice(0, 3).map((p, i) => (
                      <li key={i} className="text-xs text-foreground flex gap-2">
                        <span className="text-red-400 flex-shrink-0">▸</span>
                        <span>{p.heading}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4">
                  <p className="text-xs font-semibold text-green-600 uppercase tracking-wider mb-2">Bull Summary</p>
                  <ul className="space-y-1.5">
                    {analysis.bull_case.points.slice(0, 3).map((p, i) => (
                      <li key={i} className="text-xs text-foreground flex gap-2">
                        <span className="text-green-500 flex-shrink-0">▸</span>
                        <span>{p.heading}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-16 text-muted-foreground bg-white border border-border rounded-xl card-shadow">
          <AlertTriangle className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">Analysis not available for {symbol.toUpperCase()}</p>
          <p className="text-sm mt-1">Check that your Groq API key is configured in Settings</p>
        </div>
      )}
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function PointCard({ point, color }: { point: any; color: "red" | "green" }) {
  const severityBadge =
    point.severity === "high"
      ? "bg-red-500/10 text-red-600 border-red-500/20"
      : point.severity === "medium"
      ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
      : "bg-secondary text-muted-foreground border-border"

  return (
    <div
      className={cn(
        "p-4 rounded-xl border card-shadow",
        color === "red" ? "border-red-500/20 bg-red-500/5" : "border-green-500/20 bg-green-500/5"
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <h4 className="text-sm font-semibold text-foreground leading-tight">{point.heading}</h4>
        <span className={cn("text-xs capitalize px-1.5 py-0.5 rounded border flex-shrink-0", severityBadge)}>
          {point.severity}
        </span>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{point.explanation}</p>
    </div>
  )
}

function MetricsGrid({ metrics }: { metrics: any[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {metrics.map((metric, i) => (
        <div key={i} className="bg-white border border-border rounded-xl p-4 card-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
              {metric.name}
            </span>
            <span
              className={cn(
                "text-xs px-1.5 py-0.5 rounded-full border font-medium",
                sentimentBg(metric.sentiment)
              )}
            >
              {sentimentLabel(metric.sentiment)}
            </span>
          </div>
          <p className="text-xl font-bold font-mono text-foreground">{metric.value}</p>
          <p className="text-xs text-muted-foreground mt-1 leading-snug">{metric.what_it_means}</p>
          <p className={cn("text-xs mt-2 font-medium leading-snug", sentimentColor(metric.sentiment))}>
            {metric.context}
          </p>
        </div>
      ))}
    </div>
  )
}
