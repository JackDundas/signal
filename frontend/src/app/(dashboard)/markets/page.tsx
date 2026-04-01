"use client"

import { useEffect, useState } from "react"
import { marketApi } from "@/lib/api"
import { cn, formatCurrency, formatPct, getChangeClass } from "@/lib/utils"
import type { MarketSummary } from "@/types"
import { Globe, Loader2, TrendingDown, TrendingUp, Minus, RefreshCw } from "lucide-react"
import Link from "next/link"

const GROUPS = [
  {
    label: "🇨🇦 Canadian Markets",
    region: "CA",
    symbols: ["^GSPTSE", "RY", "TD", "ENB", "SHOP", "CNQ", "SU", "CADUSD=X"],
    description: "TSX Composite, major banks, energy, and CAD/USD",
  },
  {
    label: "🇺🇸 US Markets",
    region: "US",
    symbols: ["^GSPC", "^IXIC", "^RUT", "^VIX", "SPY", "QQQ", "IWM", "^TNX"],
    description: "S&P 500, NASDAQ, Russell 2000, VIX, and key ETFs",
  },
  {
    label: "🌐 Commodities & FX",
    region: "GLOBAL",
    symbols: ["GC=F", "CL=F", "SI=F", "HG=F", "DX-Y.NYB", "EURUSD=X", "GBPUSD=X", "JPYUSD=X"],
    description: "Gold, WTI Oil, Silver, Copper, DXY, and major currency pairs",
  },
]

const LABEL_MAP: Record<string, string> = {
  "^GSPTSE": "TSX Composite",
  "^GSPC":   "S&P 500",
  "^IXIC":   "NASDAQ",
  "^RUT":    "Russell 2K",
  "^VIX":    "VIX",
  "^TNX":    "10Y UST Yield",
  "GC=F":    "Gold",
  "CL=F":    "WTI Oil",
  "SI=F":    "Silver",
  "HG=F":    "Copper",
  "DX-Y.NYB":"DXY",
  "CADUSD=X":"CAD/USD",
  "EURUSD=X":"EUR/USD",
  "GBPUSD=X":"GBP/USD",
  "JPYUSD=X":"JPY/USD",
  "SPY":     "S&P 500 ETF",
  "QQQ":     "NASDAQ ETF",
  "IWM":     "Russell 2K ETF",
  "RY":      "Royal Bank",
  "TD":      "TD Bank",
  "ENB":     "Enbridge",
  "SHOP":    "Shopify",
  "CNQ":     "Canadian Natural",
  "SU":      "Suncor",
}

export default function MarketsPage() {
  const [quotes, setQuotes] = useState<Record<string, any>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const allSymbols = GROUPS.flatMap(g => g.symbols)

  const load = async () => {
    try {
      const res = await marketApi.getQuotes(allSymbols)
      setQuotes(res.data)
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  useEffect(() => { load() }, [])

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Markets</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Canadian, US, and global market overview
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2 bg-secondary border border-border rounded-md text-sm text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="space-y-6">
          {GROUPS.map(group => (
            <MarketGroup
              key={group.label}
              group={group}
              quotes={quotes}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function MarketGroup({
  group,
  quotes,
}: {
  group: typeof GROUPS[0]
  quotes: Record<string, any>
}) {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-border">
        <h2 className="font-semibold text-foreground">{group.label}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">{group.description}</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border">
        {group.symbols.map(symbol => {
          const q = quotes[symbol]
          const label = LABEL_MAP[symbol] || symbol
          const isEquity = !symbol.startsWith("^") && !symbol.includes("=") && !symbol.includes("=F")

          return (
            <div key={symbol} className="bg-card p-4 hover:bg-secondary/40 transition-colors">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="text-xs text-muted-foreground font-mono">{symbol}</p>
                  <p className="text-xs text-foreground font-medium truncate max-w-[120px]">{label}</p>
                </div>
                {isEquity && (
                  <Link
                    href={`/analysis/${symbol}`}
                    className="text-xs text-primary hover:underline flex-shrink-0 ml-1"
                  >
                    Analyse →
                  </Link>
                )}
              </div>

              {q ? (
                <>
                  <p className="text-xl font-bold font-mono text-foreground">
                    {symbol.includes("=X") || symbol.includes("DX-Y")
                      ? q.price.toFixed(4)
                      : symbol === "^TNX"
                      ? `${q.price.toFixed(2)}%`
                      : formatCurrency(q.price, group.region === "CA" && isEquity ? "CAD" : "USD")}
                  </p>
                  <div className={cn("flex items-center gap-1 mt-1 text-sm font-mono", getChangeClass(q.change_pct))}>
                    {q.change_pct > 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : q.change_pct < 0 ? (
                      <TrendingDown className="w-3 h-3" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {formatPct(q.change_pct)}
                  </div>
                </>
              ) : (
                <div className="space-y-1.5 mt-1">
                  <div className="h-6 bg-secondary rounded animate-pulse w-24" />
                  <div className="h-4 bg-secondary rounded animate-pulse w-16" />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
