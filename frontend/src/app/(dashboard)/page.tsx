"use client"

import { useEffect, useState } from "react"
import { newsApi, marketApi } from "@/lib/api"
import { cn, formatPct, getChangeClass, relativeTime, sentimentBg, sentimentLabel } from "@/lib/utils"
import type { DailyDigest, MarketSummary, NewsArticle } from "@/types"
import {
  TrendingDown,
  TrendingUp,
  Minus,
  AlertTriangle,
  Newspaper,
  Activity,
  ChevronRight,
  Loader2,
} from "lucide-react"
import Link from "next/link"

export default function DashboardPage() {
  const [digest, setDigest] = useState<DailyDigest | null>(null)
  const [indices, setIndices] = useState<MarketSummary[]>([])
  const [recentNews, setRecentNews] = useState<NewsArticle[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      newsApi.getDigest().then((r) => setDigest(r.data)).catch(() => {}),
      marketApi.getIndices().then((r) => setIndices(r.data)).catch(() => {}),
      newsApi.getFeed({ limit: 6 }).then((r) => setRecentNews(r.data.articles || [])).catch(() => {}),
    ]).finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  const today = new Date().toLocaleDateString("en-CA", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Good morning, Jack</h1>
          <p className="text-muted-foreground mt-1">{today}</p>
        </div>
        <Link
          href="/news"
          className="flex items-center gap-2 text-sm text-primary hover:underline"
        >
          Full news feed <ChevronRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Market Indices Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {indices.length === 0
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="bg-card border border-border rounded-lg p-4 animate-pulse">
                <div className="h-4 bg-secondary rounded w-16 mb-2" />
                <div className="h-6 bg-secondary rounded w-24 mb-1" />
                <div className="h-4 bg-secondary rounded w-12" />
              </div>
            ))
          : indices.map((idx) => (
              <div key={idx.index} className="bg-card border border-border rounded-lg p-4">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                  {idx.index}
                </p>
                <p className="text-lg font-bold font-mono text-foreground mt-1">
                  {idx.value.toLocaleString()}
                </p>
                <p className={cn("text-sm font-mono", getChangeClass(idx.change_pct))}>
                  {formatPct(idx.change_pct)}
                </p>
              </div>
            ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Morning Digest */}
        <div className="lg:col-span-2 bg-card border border-border rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <Newspaper className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-foreground">Morning Digest</h2>
            {digest?.generated_at && (
              <span className="text-xs text-muted-foreground ml-auto">
                {relativeTime(digest.generated_at)}
              </span>
            )}
          </div>

          {digest?.market_overview ? (
            <div className="space-y-5">
              <p className="text-sm text-foreground leading-relaxed">
                {digest.market_overview}
              </p>

              {(digest.top_risks?.length ?? 0) > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <AlertTriangle className="w-4 h-4 text-red-400" />
                    <h3 className="text-sm font-medium text-red-400">Top Risks Today</h3>
                  </div>
                  <ul className="space-y-2">
                    {digest.top_risks.map((risk, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                        <span className="text-red-400 font-bold mt-0.5 flex-shrink-0">{i + 1}.</span>
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(digest.key_themes?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-2">
                  {digest.key_themes.map((theme, i) => (
                    <span
                      key={i}
                      className="text-xs bg-secondary border border-border text-muted-foreground px-2.5 py-1 rounded-full"
                    >
                      {theme}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <Newspaper className="w-8 h-8 mx-auto mb-3 opacity-40" />
              <p className="text-sm">Digest will appear after market data loads</p>
              <button
                onClick={() => newsApi.refreshFeed()}
                className="mt-3 text-xs text-primary hover:underline"
              >
                Generate now
              </button>
            </div>
          )}
        </div>

        {/* Watchlist Impact */}
        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-foreground">Watchlist Pulse</h2>
          </div>

          {digest?.watchlist_impacts && digest.watchlist_impacts.length > 0 ? (
            <div className="space-y-3">
              {digest.watchlist_impacts.map((item) => (
                <div key={item.symbol} className="border border-border rounded-md p-3">
                  <div className="flex items-center justify-between mb-1">
                    <Link
                      href={`/analysis/${item.symbol}`}
                      className="font-mono font-bold text-sm text-foreground hover:text-primary"
                    >
                      {item.symbol}
                    </Link>
                    <span
                      className={cn(
                        "text-xs px-2 py-0.5 rounded border",
                        sentimentBg(item.sentiment)
                      )}
                    >
                      {sentimentLabel(item.sentiment)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.impact_summary}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <p className="text-sm">Add tickers to your watchlist to see impacts here</p>
              <Link href="/watchlist" className="mt-2 text-xs text-primary hover:underline block">
                Manage watchlist
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Recent News */}
      <div className="bg-card border border-border rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-foreground">Recent News</h2>
          </div>
          <Link href="/news" className="text-xs text-primary hover:underline flex items-center gap-1">
            View all <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        {recentNews.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No news loaded yet — configure your API keys in Settings to enable the news feed.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentNews.map((article) => (
              <NewsCard key={article.id} article={article} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function NewsCard({ article }: { article: NewsArticle }) {
  const SentimentIcon =
    article.sentiment === "bear"
      ? TrendingDown
      : article.sentiment === "bull"
      ? TrendingUp
      : Minus

  return (
    <a
      href={article.original_url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "block p-4 rounded-lg border transition-colors hover:border-primary/50",
        article.sentiment === "bear"
          ? "bear-gradient border-red-500/20"
          : article.sentiment === "bull"
          ? "bull-gradient border-green-500/20"
          : "neutral-gradient border-amber-500/20"
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <span className="text-xs text-muted-foreground">{article.source}</span>
        <div className={cn("flex items-center gap-1 text-xs", sentimentBg(article.sentiment), "px-1.5 py-0.5 rounded border")}>
          <SentimentIcon className="w-3 h-3" />
          {sentimentLabel(article.sentiment)}
        </div>
      </div>
      <h3 className="text-sm font-medium text-foreground leading-snug mb-2 line-clamp-2">
        {article.title}
      </h3>
      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
        {article.summary}
      </p>
      <div className="flex items-center justify-between mt-3">
        <div className="flex gap-1 flex-wrap">
          {article.tickers_mentioned.slice(0, 3).map((t) => (
            <span key={t} className="text-xs font-mono bg-secondary px-1.5 py-0.5 rounded text-foreground">
              {t}
            </span>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{relativeTime(article.published_at)}</span>
      </div>
    </a>
  )
}
