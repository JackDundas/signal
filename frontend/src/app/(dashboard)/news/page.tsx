"use client"

import { useEffect, useState, useCallback } from "react"
import { newsApi } from "@/lib/api"
import { cn, relativeTime, sentimentBg, sentimentLabel } from "@/lib/utils"
import type { NewsArticle, Sentiment, AssetClass, Region } from "@/types"
import {
  Newspaper, RefreshCw, TrendingDown, TrendingUp,
  Minus, ExternalLink, Filter, Loader2, X, Flame, Clock,
} from "lucide-react"

// ─── Filter config ─────────────────────────────────────────────────────────────

const SENTIMENTS: { value: Sentiment | "all"; label: string }[] = [
  { value: "all",     label: "All" },
  { value: "bear",    label: "Bearish" },
  { value: "bull",    label: "Bullish" },
  { value: "neutral", label: "Neutral" },
]

const ASSET_CLASSES: { value: AssetClass | "all"; label: string }[] = [
  { value: "all",          label: "All Assets" },
  { value: "equity",       label: "Equities" },
  { value: "fixed_income", label: "Fixed Income" },
  { value: "commodity",    label: "Commodities" },
  { value: "fx",           label: "FX" },
]

const REGIONS: { value: Region | "all"; label: string }[] = [
  { value: "all",    label: "All Regions" },
  { value: "CA",     label: "🇨🇦 Canada" },
  { value: "US",     label: "🇺🇸 United States" },
  { value: "GLOBAL", label: "🌐 Global" },
]

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function NewsPage() {
  const [articles, setArticles] = useState<NewsArticle[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [sortBy, setSortBy] = useState<"impact" | "recent">("impact")
  const [sentiment, setSentiment] = useState<Sentiment | "all">("all")
  const [assetClass, setAssetClass] = useState<AssetClass | "all">("all")
  const [region, setRegion] = useState<Region | "all">("all")
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const LIMIT = 24

  const load = useCallback(async (reset = false) => {
    const newOffset = reset ? 0 : offset
    if (reset) setLoading(true)
    try {
      const res = await newsApi.getFeed({
        sentiment: sentiment === "all" ? undefined : sentiment,
        asset_class: assetClass === "all" ? undefined : assetClass,
        region: region === "all" ? undefined : region,
        sort_by: sortBy,
        limit: LIMIT,
        offset: newOffset,
      })
      const newArticles: NewsArticle[] = res.data.articles || []
      setArticles(prev => reset ? newArticles : [...prev, ...newArticles])
      setHasMore(newArticles.length === LIMIT)
      if (!reset) setOffset(newOffset + LIMIT)
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }, [sentiment, assetClass, region, sortBy, offset])

  useEffect(() => {
    setOffset(0)
    load(true)
  }, [sentiment, assetClass, region, sortBy]) // eslint-disable-line

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await newsApi.refreshFeed()
      await new Promise(r => setTimeout(r, 2000))
      await load(true)
    } finally {
      setRefreshing(false)
    }
  }

  const filtersActive = sentiment !== "all" || assetClass !== "all" || region !== "all"
  const topStories = sortBy === "impact"
    ? articles.filter(a => a.impact_level === "high").slice(0, 3)
    : []
  const remainingArticles = sortBy === "impact"
    ? articles.filter(a => !(a.impact_level === "high" && topStories.includes(a)))
    : articles

  return (
    <div className="space-y-5 max-w-7xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">News Feed</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Aggregated from 14+ sources · ranked by market impact
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
          {refreshing ? "Fetching…" : "Refresh"}
        </button>
      </div>

      {/* Sort toggle + filters */}
      <div className="bg-white border border-border rounded-xl card-shadow">

        {/* Sort toggle */}
        <div className="flex items-center gap-1 p-3 border-b border-border">
          <button
            onClick={() => setSortBy("impact")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
              sortBy === "impact"
                ? "bg-orange-500/10 text-orange-600 border border-orange-500/30"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <Flame className="w-3.5 h-3.5" />
            Top Stories
          </button>
          <button
            onClick={() => setSortBy("recent")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
              sortBy === "recent"
                ? "bg-primary/10 text-primary border border-primary/30"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <Clock className="w-3.5 h-3.5" />
            Latest
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 p-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Filter className="w-3.5 h-3.5" />
            Filter:
          </div>

          {/* Sentiment */}
          <div className="flex gap-1">
            {SENTIMENTS.map(s => (
              <button
                key={s.value}
                onClick={() => setSentiment(s.value)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-medium transition-colors border",
                  sentiment === s.value
                    ? s.value === "bear" ? "bg-red-500/15 text-red-600 border-red-500/30"
                      : s.value === "bull" ? "bg-green-500/15 text-green-600 border-green-500/30"
                      : s.value === "neutral" ? "bg-amber-500/15 text-amber-600 border-amber-500/30"
                      : "bg-primary/15 text-primary border-primary/30"
                    : "bg-secondary text-muted-foreground border-transparent hover:border-border"
                )}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="w-px h-4 bg-border" />

          {/* Asset class */}
          <div className="flex gap-1">
            {ASSET_CLASSES.map(a => (
              <button
                key={a.value}
                onClick={() => setAssetClass(a.value)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-medium transition-colors border",
                  assetClass === a.value
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-secondary text-muted-foreground border-transparent hover:border-border"
                )}
              >
                {a.label}
              </button>
            ))}
          </div>

          <div className="w-px h-4 bg-border" />

          {/* Region */}
          <div className="flex gap-1">
            {REGIONS.map(r => (
              <button
                key={r.value}
                onClick={() => setRegion(r.value)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-medium transition-colors border",
                  region === r.value
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-secondary text-muted-foreground border-transparent hover:border-border"
                )}
              >
                {r.label}
              </button>
            ))}
          </div>

          {filtersActive && (
            <button
              onClick={() => { setSentiment("all"); setAssetClass("all"); setRegion("all") }}
              className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="w-3 h-3" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : articles.length === 0 ? (
        <EmptyState onRefresh={handleRefresh} refreshing={refreshing} />
      ) : (
        <>
          {/* ── Top Stories hero section (impact mode only) ── */}
          {topStories.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-500" />
                <h2 className="text-sm font-semibold text-foreground">Top Stories</h2>
                <span className="text-xs text-muted-foreground">highest market impact in the last 48 h</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {topStories.map((article, i) => (
                  <FeaturedCard key={article.id} article={article} rank={i + 1} />
                ))}
              </div>
            </section>
          )}

          {/* ── Article count ── */}
          {!loading && (
            <p className="text-xs text-muted-foreground">
              {remainingArticles.length} {topStories.length > 0 ? "more" : ""} articles
              {sentiment !== "all" && ` · ${sentimentLabel(sentiment as Sentiment)}`}
              {assetClass !== "all" && ` · ${ASSET_CLASSES.find(a => a.value === assetClass)?.label}`}
              {region !== "all" && ` · ${REGIONS.find(r => r.value === region)?.label}`}
            </p>
          )}

          {/* ── Main grid ── */}
          {remainingArticles.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {remainingArticles.map(article => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          )}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => load(false)}
                className="px-6 py-2 bg-white border border-border rounded-lg text-sm text-muted-foreground hover:text-foreground transition-colors card-shadow"
              >
                Load more
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ─── Featured (hero) card — used for top-impact stories ────────────────────────

function FeaturedCard({ article, rank }: { article: NewsArticle; rank: number }) {
  const Icon = article.sentiment === "bear" ? TrendingDown
    : article.sentiment === "bull" ? TrendingUp : Minus

  const borderMap: Record<string, string> = {
    bear:    "border-red-500/25",
    bull:    "border-green-500/25",
    neutral: "border-amber-500/25",
  }
  const bgMap: Record<string, string> = {
    bear:    "bg-red-500/4",
    bull:    "bg-green-500/4",
    neutral: "bg-amber-500/4",
  }

  return (
    <a
      href={article.original_url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group flex flex-col p-5 rounded-xl border transition-all hover:shadow-md hover:-translate-y-0.5",
        borderMap[article.sentiment] ?? "border-border",
        bgMap[article.sentiment] ?? "bg-white",
        "relative overflow-hidden"
      )}
    >
      {/* Rank badge */}
      <div className="absolute top-3 right-3 w-6 h-6 rounded-full bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
        <span className="text-[10px] font-bold text-orange-600">#{rank}</span>
      </div>

      {/* Impact + sentiment row */}
      <div className="flex items-center gap-2 mb-3">
        <span className="flex items-center gap-1 text-xs font-semibold text-orange-600 bg-orange-500/10 border border-orange-500/20 px-2 py-0.5 rounded-full">
          <Flame className="w-3 h-3" />
          High Impact
        </span>
        <span className={cn("text-xs px-2 py-0.5 rounded-full border flex items-center gap-1", sentimentBg(article.sentiment))}>
          <Icon className="w-2.5 h-2.5" />
          {sentimentLabel(article.sentiment)}
        </span>
      </div>

      {/* Title — larger for featured */}
      <h3 className="text-base font-semibold text-foreground leading-snug mb-2 line-clamp-3 flex-1 group-hover:text-primary transition-colors">
        {article.title}
      </h3>

      {/* AI summary */}
      {article.summary && (
        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3 mb-3">
          {article.summary}
        </p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between mt-auto pt-3 border-t border-border">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">{article.source}</span>
          {article.tickers_mentioned.slice(0, 3).map(t => (
            <span key={t} className="text-xs font-mono bg-secondary px-1.5 py-0.5 rounded text-foreground">
              {t}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{relativeTime(article.published_at)}</span>
          <ExternalLink className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>
    </a>
  )
}

// ─── Standard article card ─────────────────────────────────────────────────────

function ArticleCard({ article }: { article: NewsArticle }) {
  const Icon = article.sentiment === "bear" ? TrendingDown
    : article.sentiment === "bull" ? TrendingUp : Minus

  return (
    <a
      href={article.original_url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col p-4 rounded-xl border border-border bg-white card-shadow transition-all hover:border-primary/30 hover:shadow-md hover:-translate-y-0.5"
    >
      {/* Source row */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs text-muted-foreground font-medium truncate">
            {article.source}
          </span>
          {/* Impact dot for medium-impact articles */}
          {article.impact_level === "high" && (
            <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-orange-500" title="High impact" />
          )}
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className={cn("text-xs px-2 py-0.5 rounded-full border flex items-center gap-1", sentimentBg(article.sentiment))}>
            <Icon className="w-2.5 h-2.5" />
            {sentimentLabel(article.sentiment)}
          </span>
          <ExternalLink className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>

      {/* Title */}
      <h3 className="text-sm font-semibold text-foreground leading-snug mb-2 line-clamp-2 flex-1 group-hover:text-primary transition-colors">
        {article.title}
      </h3>

      {/* AI Summary */}
      {article.summary && (
        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 mb-3">
          {article.summary}
        </p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between mt-auto pt-2.5 border-t border-border">
        <div className="flex gap-1 flex-wrap">
          {article.tickers_mentioned.slice(0, 3).map(t => (
            <span key={t} className="text-xs font-mono bg-secondary px-1.5 py-0.5 rounded text-foreground">
              {t}
            </span>
          ))}
          {article.tickers_mentioned.length === 0 && article.regions.map(r => (
            <span key={r} className="text-xs bg-secondary px-1.5 py-0.5 rounded text-muted-foreground">
              {r}
            </span>
          ))}
        </div>
        <span className="text-xs text-muted-foreground flex-shrink-0">
          {relativeTime(article.published_at)}
        </span>
      </div>
    </a>
  )
}

// ─── Empty state ───────────────────────────────────────────────────────────────

function EmptyState({ onRefresh, refreshing }: { onRefresh: () => void; refreshing: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center bg-white border border-border rounded-xl card-shadow">
      <Newspaper className="w-12 h-12 text-muted-foreground opacity-20 mb-4" />
      <h3 className="text-lg font-semibold text-foreground mb-2">No articles yet</h3>
      <p className="text-sm text-muted-foreground mb-6 max-w-sm">
        Signal pulls from 14 sources including Globe &amp; Mail, Reuters, Financial Post,
        and Yahoo Finance — no API key needed.
      </p>
      <button
        onClick={onRefresh}
        disabled={refreshing}
        className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-lg text-sm hover:bg-primary/90 disabled:opacity-50"
      >
        <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
        {refreshing ? "Fetching articles…" : "Fetch news now"}
      </button>
    </div>
  )
}
