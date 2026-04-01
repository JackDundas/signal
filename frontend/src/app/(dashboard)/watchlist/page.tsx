"use client"

import { useEffect, useState } from "react"
import { watchlistApi, analysisApi } from "@/lib/api"
import {
  cn, formatCurrency, formatPct, getChangeClass,
  sentimentBg, sentimentLabel, relativeTime,
} from "@/lib/utils"
import type { WatchlistItem } from "@/types"
import {
  BookMarked, Plus, Trash2, TrendingDown, TrendingUp,
  Minus, ExternalLink, Loader2, Search, X, ChevronRight,
} from "lucide-react"
import Link from "next/link"
import toast from "react-hot-toast"

export default function WatchlistPage() {
  const [items, setItems]       = useState<WatchlistItem[]>([])
  const [loading, setLoading]   = useState(true)
  const [adding, setAdding]     = useState(false)
  const [newSymbol, setNewSymbol] = useState("")
  const [showAdd, setShowAdd]   = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await watchlistApi.get()
      setItems(res.data)
    } catch {
      toast.error("Failed to load watchlist")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleAdd = async () => {
    const sym = newSymbol.trim().toUpperCase()
    if (!sym) return
    setAdding(true)
    try {
      await watchlistApi.add(sym)
      setNewSymbol("")
      setShowAdd(false)
      toast.success(`${sym} added to watchlist`)
      await load()
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || `Failed to add ${sym}`)
    } finally {
      setAdding(false)
    }
  }

  const handleRemove = async (symbol: string) => {
    try {
      await watchlistApi.remove(symbol)
      setItems(prev => prev.filter(i => i.symbol !== symbol))
      toast.success(`${symbol} removed`)
    } catch {
      toast.error("Failed to remove")
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Watchlist</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track positions with live quotes and one-click analysis
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-md text-sm hover:bg-primary/90 transition-colors"
        >
          {showAdd ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showAdd ? "Cancel" : "Add Ticker"}
        </button>
      </div>

      {/* Add ticker form */}
      {showAdd && (
        <div className="flex gap-3 p-4 bg-card border border-primary/30 rounded-lg">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="e.g. AAPL, RY.TO, SHOP.TO"
              value={newSymbol}
              onChange={e => setNewSymbol(e.target.value.toUpperCase())}
              onKeyDown={e => e.key === "Enter" && handleAdd()}
              autoFocus
              className="w-full pl-9 pr-3 py-2 bg-secondary border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary font-mono"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={adding || !newSymbol.trim()}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-md text-sm disabled:opacity-50 hover:bg-primary/90 transition-colors"
          >
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Add
          </button>
          <p className="self-center text-xs text-muted-foreground">
            Use exchange suffix for Canadian stocks: <span className="font-mono">RY.TO</span>
          </p>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center h-48">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : items.length === 0 ? (
        <EmptyWatchlist onAdd={() => setShowAdd(true)} />
      ) : (
        <div className="space-y-3">
          {items.map(item => (
            <WatchlistRow key={item.symbol} item={item} onRemove={handleRemove} />
          ))}
        </div>
      )}
    </div>
  )
}

function WatchlistRow({
  item,
  onRemove,
}: {
  item: WatchlistItem
  onRemove: (s: string) => void
}) {
  const quote = (item as any).quote
  const analysis = item.latest_analysis

  const SentimentIcon = analysis?.overall_verdict === "bear" ? TrendingDown
    : analysis?.overall_verdict === "bull" ? TrendingUp : Minus

  return (
    <div className="bg-card border border-border rounded-lg p-4 hover:border-primary/30 transition-colors">
      <div className="flex items-center gap-4">
        {/* Symbol + Name */}
        <div className="min-w-[120px]">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-foreground text-lg">{item.symbol}</span>
            {item.region && (
              <span className="text-xs text-muted-foreground bg-secondary px-1.5 py-0.5 rounded">
                {item.region}
              </span>
            )}
          </div>
          {item.name && (
            <p className="text-xs text-muted-foreground truncate max-w-[160px]">{item.name}</p>
          )}
        </div>

        {/* Price */}
        {quote ? (
          <div className="min-w-[120px]">
            <p className="font-mono font-bold text-foreground text-xl">
              {formatCurrency(quote.price, item.region === "CA" ? "CAD" : "USD")}
            </p>
            <p className={cn("text-sm font-mono", getChangeClass(quote.change_pct))}>
              {quote.change >= 0 ? "+" : ""}{formatCurrency(quote.change, item.region === "CA" ? "CAD" : "USD")} ({formatPct(quote.change_pct)})
            </p>
          </div>
        ) : (
          <div className="min-w-[120px]">
            <p className="text-muted-foreground text-sm">Loading…</p>
          </div>
        )}

        {/* Analysis verdict */}
        {analysis ? (
          <div className="flex items-center gap-2">
            <span className={cn("flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border", sentimentBg(analysis.overall_verdict))}>
              <SentimentIcon className="w-3 h-3" />
              {sentimentLabel(analysis.overall_verdict)}
            </span>
            <p className="text-xs text-muted-foreground max-w-[200px] truncate hidden lg:block">
              {analysis.one_line_summary}
            </p>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">No analysis yet</span>
        )}

        {/* Notes */}
        {item.notes && (
          <p className="text-xs text-muted-foreground italic flex-1 truncate hidden xl:block">
            "{item.notes}"
          </p>
        )}

        {/* Added date */}
        <span className="text-xs text-muted-foreground hidden lg:block ml-auto">
          Added {relativeTime((item as any).added_at)}
        </span>

        {/* Actions */}
        <div className="flex items-center gap-2 ml-auto flex-shrink-0">
          <Link
            href={`/analysis/${item.symbol}`}
            className="flex items-center gap-1 px-3 py-1.5 bg-secondary border border-border rounded-md text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
          >
            Analyse <ChevronRight className="w-3 h-3" />
          </Link>
          <button
            onClick={() => onRemove(item.symbol)}
            className="p-1.5 rounded-md text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Alert levels */}
      {(item.alert_price_above || item.alert_price_below) && (
        <div className="mt-2 pt-2 border-t border-border flex gap-4 text-xs">
          {item.alert_price_above && (
            <span className="text-green-400">
              ↑ Alert above {formatCurrency(item.alert_price_above)}
            </span>
          )}
          {item.alert_price_below && (
            <span className="text-red-400">
              ↓ Alert below {formatCurrency(item.alert_price_below)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function EmptyWatchlist({ onAdd }: { onAdd: () => void }) {
  const SUGGESTIONS = ["SPY", "QQQ", "RY.TO", "ENB.TO", "SHOP.TO", "NVDA", "GC=F"]
  return (
    <div className="text-center py-16">
      <BookMarked className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-30" />
      <h3 className="text-lg font-semibold text-foreground mb-2">Your watchlist is empty</h3>
      <p className="text-sm text-muted-foreground mb-6">
        Add Canadian, US, or global tickers to track with live quotes and AI analysis.
      </p>
      <div className="flex flex-wrap justify-center gap-2 mb-6">
        {SUGGESTIONS.map(s => (
          <span key={s} className="font-mono text-xs bg-secondary border border-border px-3 py-1.5 rounded text-muted-foreground">
            {s}
          </span>
        ))}
      </div>
      <button
        onClick={onAdd}
        className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-md text-sm mx-auto hover:bg-primary/90"
      >
        <Plus className="w-4 h-4" /> Add your first ticker
      </button>
    </div>
  )
}
