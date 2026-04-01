"use client"

import { useEffect, useState } from "react"
import { marketApi } from "@/lib/api"
import { cn, formatPct, getChangeClass } from "@/lib/utils"
import { Activity, Info, Loader2, TrendingDown, TrendingUp, Minus } from "lucide-react"

// ── Data definitions ──────────────────────────────────────────────
const OIL_SYMBOLS = [
  { symbol: "^OVX",    label: "OVX",       description: "Oil Volatility Index — the 'VIX for crude oil'" },
  { symbol: "CL=F",    label: "WTI Crude", description: "West Texas Intermediate — North American benchmark" },
  { symbol: "BZ=F",    label: "Brent",     description: "Brent Crude — global benchmark, used for pricing Canadian heavy oil" },
]

const FX_SYMBOLS = [
  { symbol: "CADUSD=X",  label: "CAD / USD",  description: "Canadian dollar vs US dollar. Falls when oil drops or USD strengthens." },
  { symbol: "EURUSD=X",  label: "EUR / USD",  description: "Euro vs US dollar. Key gauge of global USD demand." },
  { symbol: "GBPUSD=X",  label: "GBP / USD",  description: "British pound vs US dollar." },
  { symbol: "DX-Y.NYB",  label: "DXY",        description: "US Dollar Index. Stronger DXY typically weighs on oil and CAD." },
  { symbol: "USDJPY=X",  label: "USD / JPY",  description: "US dollar vs Japanese yen. Key safe-haven FX pair." },
]

interface Quote {
  symbol: string
  price: number
  change: number
  change_pct: number
  name?: string
}

// ── OVX interpretation ────────────────────────────────────────────
function ovxContext(ovx: number): { label: string; colour: string; detail: string } {
  if (ovx >= 50) return {
    label: "Extreme fear",
    colour: "text-red-600",
    detail: "Oil market is pricing in severe uncertainty. Large price swings expected. Options are very expensive."
  }
  if (ovx >= 35) return {
    label: "Elevated vol",
    colour: "text-orange-500",
    detail: "Meaningful uncertainty in the oil market. Hedging costs are high. Watch for directional moves."
  }
  if (ovx >= 20) return {
    label: "Normal range",
    colour: "text-amber-500",
    detail: "Oil market volatility is within normal bounds. No unusual stress signals."
  }
  return {
    label: "Suppressed vol",
    colour: "text-green-600",
    detail: "Oil market is calm. Low hedging demand. Complacency risk — sharp moves can surprise."
  }
}

// ── Component ─────────────────────────────────────────────────────
export default function GreeksPage() {
  const [oilQuotes, setOilQuotes]   = useState<Record<string, Quote>>({})
  const [fxQuotes, setFxQuotes]     = useState<Record<string, Quote>>({})
  const [loading, setLoading]       = useState(true)

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true)
      const fetches = [...OIL_SYMBOLS, ...FX_SYMBOLS].map(({ symbol }) =>
        marketApi.getQuote(symbol)
          .then((r) => ({ symbol, data: r.data as Quote }))
          .catch(() => null)
      )
      const results = await Promise.all(fetches)
      const oilMap: Record<string, Quote> = {}
      const fxMap:  Record<string, Quote> = {}
      results.forEach((r) => {
        if (!r) return
        if (OIL_SYMBOLS.find((s) => s.symbol === r.symbol)) oilMap[r.symbol] = r.data
        else fxMap[r.symbol] = r.data
      })
      setOilQuotes(oilMap)
      setFxQuotes(fxMap)
      setLoading(false)
    }
    fetchAll()
  }, [])

  const ovx = oilQuotes["^OVX"]
  const ovxCtx = ovx ? ovxContext(ovx.price) : null

  return (
    <div className="space-y-8 max-w-7xl mx-auto">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Volatility & FX</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Oil market volatility, crude benchmarks, and key currency pairs
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* ── Oil Volatility Banner ─────────────────────────────── */}
          {ovx && ovxCtx && (
            <div className="bg-white border border-border rounded-xl p-6 card-shadow">
              <div className="flex items-center gap-2 mb-4">
                <Activity className="w-4 h-4 text-primary" />
                <h2 className="font-semibold text-foreground">Oil Volatility (OVX)</h2>
                <Tooltip text="OVX measures 30-day implied volatility of WTI crude oil options — like the VIX, but for oil. High OVX = large price swings expected. Important for CAD and energy stocks." />
              </div>
              <div className="flex flex-col md:flex-row md:items-center gap-6">
                <div className="flex items-end gap-4">
                  <div>
                    <p className="text-5xl font-bold font-mono text-foreground">{ovx.price.toFixed(1)}</p>
                    <p className={cn("text-sm font-mono mt-1", getChangeClass(ovx.change_pct))}>
                      {formatPct(ovx.change_pct)} today
                    </p>
                  </div>
                  <div className="mb-1">
                    <span className={cn("text-lg font-semibold", ovxCtx.colour)}>{ovxCtx.label}</span>
                  </div>
                </div>
                <div className="flex-1 bg-secondary rounded-lg px-4 py-3">
                  <p className="text-sm text-foreground leading-relaxed">{ovxCtx.detail}</p>
                  <div className="flex gap-4 mt-3 text-xs text-muted-foreground">
                    <span><strong className="text-foreground">Below 20</strong> — calm</span>
                    <span><strong className="text-amber-600">20–35</strong> — normal</span>
                    <span><strong className="text-orange-500">35–50</strong> — elevated</span>
                    <span><strong className="text-red-600">50+</strong> — fear</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Crude Oil Benchmarks ──────────────────────────────── */}
          <div>
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Crude Oil</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {OIL_SYMBOLS.map(({ symbol, label, description }) => {
                const q = oilQuotes[symbol]
                return (
                  <QuoteCard
                    key={symbol}
                    symbol={symbol}
                    label={label}
                    description={description}
                    quote={q}
                    isFx={false}
                  />
                )
              })}
            </div>
            <div className="mt-3 p-4 bg-white border border-border rounded-lg card-shadow">
              <p className="text-xs text-muted-foreground leading-relaxed">
                <strong className="text-foreground">Why it matters for Canadian investors:</strong>{" "}
                Canada is a major oil exporter — WTI prices directly influence TSX energy stocks (CNQ, SU, CVE),
                the Canadian dollar, and Alberta government revenues. Brent-WTI spread reflects pipeline constraints
                and export dynamics.
              </p>
            </div>
          </div>

          {/* ── FX Rates ─────────────────────────────────────────── */}
          <div>
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Foreign Exchange</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {FX_SYMBOLS.map(({ symbol, label, description }) => {
                const q = fxQuotes[symbol]
                return (
                  <QuoteCard
                    key={symbol}
                    symbol={symbol}
                    label={label}
                    description={description}
                    quote={q}
                    isFx={true}
                  />
                )
              })}
            </div>
            <div className="mt-3 p-4 bg-white border border-border rounded-lg card-shadow">
              <p className="text-xs text-muted-foreground leading-relaxed">
                <strong className="text-foreground">CAD dynamics:</strong>{" "}
                CAD/USD typically moves with oil prices and risk appetite. A stronger DXY generally
                pressures CAD. Bank of Canada rate decisions vs. Fed policy divergence is the key structural driver.
                Watch USD/JPY as a global risk-off signal — yen strength often precedes broader market stress.
              </p>
            </div>
          </div>

          {/* ── Options Greeks coming soon ───────────────────────── */}
          <div className="bg-white border border-border rounded-xl p-6 card-shadow">
            <div className="flex items-start gap-3">
              <Info className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-foreground">Full Options Greeks — coming with Polygon.io</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Add a Polygon.io API key in Settings to unlock gamma exposure by strike (GEX),
                  put/call walls, dealer positioning, vol surface, and skew for WTI options and FX options.
                  These are the metrics most relevant for understanding where large players are positioned.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────

function QuoteCard({ symbol, label, description, quote, isFx }: {
  symbol: string
  label: string
  description: string
  quote?: Quote
  isFx: boolean
}) {
  const Icon = !quote ? Minus
    : quote.change_pct > 0 ? TrendingUp
    : quote.change_pct < 0 ? TrendingDown
    : Minus

  const isOVX = symbol === "^OVX"

  return (
    <div className="bg-white border border-border rounded-xl p-5 card-shadow">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{description}</p>
        </div>
        {quote && (
          <Icon className={cn("w-4 h-4 flex-shrink-0 ml-2",
            quote.change_pct > 0.2 ? "text-green-500"
            : quote.change_pct < -0.2 ? "text-red-500"
            : "text-muted-foreground"
          )} />
        )}
      </div>
      {quote ? (
        <>
          <p className="text-2xl font-bold font-mono text-foreground">
            {isFx
              ? quote.price.toFixed(4)
              : isOVX
              ? quote.price.toFixed(1)
              : `$${quote.price.toFixed(2)}`
            }
          </p>
          <p className={cn("text-sm font-mono mt-1", getChangeClass(quote.change_pct))}>
            {quote.change >= 0 ? "+" : ""}{isFx ? quote.change.toFixed(4) : quote.change.toFixed(2)}{" "}
            ({formatPct(quote.change_pct)})
          </p>
        </>
      ) : (
        <div className="h-8 bg-secondary rounded animate-pulse w-24 mt-2" />
      )}
    </div>
  )
}

function Tooltip({ text }: { text: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative inline-flex">
      <button
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        className="text-muted-foreground hover:text-foreground"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {show && (
        <div className="absolute left-0 top-6 z-50 bg-white border border-border rounded-lg p-3 text-xs text-foreground w-72 shadow-xl leading-relaxed">
          {text}
        </div>
      )}
    </div>
  )
}
