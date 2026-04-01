"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Search, TrendingUp, TrendingDown, Minus, BarChart2, ArrowRight } from "lucide-react"
import { cn } from "@/lib/utils"

const POPULAR_TICKERS = [
  { symbol: "SPY",   name: "S&P 500 ETF",          type: "ETF" },
  { symbol: "QQQ",   name: "Nasdaq 100 ETF",        type: "ETF" },
  { symbol: "AAPL",  name: "Apple Inc.",             type: "Equity" },
  { symbol: "NVDA",  name: "Nvidia Corp.",           type: "Equity" },
  { symbol: "MSFT",  name: "Microsoft Corp.",        type: "Equity" },
  { symbol: "TSLA",  name: "Tesla Inc.",             type: "Equity" },
  { symbol: "AMZN",  name: "Amazon.com Inc.",        type: "Equity" },
  { symbol: "GOOGL", name: "Alphabet Inc.",          type: "Equity" },
  { symbol: "CNQ",   name: "Canadian Natural Res.",  type: "Equity" },
  { symbol: "TD",    name: "TD Bank",                type: "Equity" },
  { symbol: "SU",    name: "Suncor Energy",          type: "Equity" },
  { symbol: "IWM",   name: "Russell 2000 ETF",       type: "ETF" },
]

export default function AnalysisIndexPage() {
  const router = useRouter()
  const [query, setQuery] = useState("")

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const sym = query.trim().toUpperCase()
    if (sym) router.push(`/analysis/${sym}`)
  }

  const filtered = POPULAR_TICKERS.filter(
    (t) =>
      t.symbol.toLowerCase().includes(query.toLowerCase()) ||
      t.name.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div className="max-w-3xl mx-auto space-y-8">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">AI Analysis</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Balanced bull and bear analysis powered by AI — search any ticker to get started
        </p>
      </div>

      {/* Search */}
      <form onSubmit={handleSubmit}>
        <div className="relative">
          <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-muted-foreground" />
          <input
            autoFocus
            type="text"
            placeholder="Enter a ticker symbol (e.g. AAPL, SPY, CNQ...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-11 pr-14 py-3 text-base bg-white border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all card-shadow"
          />
          <button
            type="submit"
            disabled={!query.trim()}
            className="absolute right-2 top-2 px-3 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Analyse
          </button>
        </div>
      </form>

      {/* What you get */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            icon: <TrendingDown className="w-5 h-5 text-red-500" />,
            title: "Bear Case",
            desc: "Risks, concerns, and what could go wrong — with specific metrics",
          },
          {
            icon: <TrendingUp className="w-5 h-5 text-green-500" />,
            title: "Bull Case",
            desc: "Tailwinds, opportunities, and reasons for optimism",
          },
          {
            icon: <Minus className="w-5 h-5 text-amber-500" />,
            title: "Contrarian Take",
            desc: "What most investors are missing or getting wrong",
          },
        ].map((item) => (
          <div key={item.title} className="bg-white border border-border rounded-xl p-4 card-shadow">
            <div className="flex items-center gap-2 mb-2">
              {item.icon}
              <span className="font-semibold text-sm text-foreground">{item.title}</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Popular tickers */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Popular Tickers
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(query ? filtered : POPULAR_TICKERS).map((ticker) => (
            <button
              key={ticker.symbol}
              onClick={() => router.push(`/analysis/${ticker.symbol}`)}
              className="flex items-center justify-between px-4 py-3 bg-white border border-border rounded-xl text-left hover:border-primary/40 hover:bg-primary/5 transition-all card-shadow group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <BarChart2 className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground font-mono">{ticker.symbol}</p>
                  <p className="text-xs text-muted-foreground">{ticker.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                  {ticker.type}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
              </div>
            </button>
          ))}
        </div>
        {query && filtered.length === 0 && (
          <div className="text-center py-6 text-muted-foreground text-sm">
            No matches — press Enter to analyse &ldquo;{query.toUpperCase()}&rdquo; directly
          </div>
        )}
      </div>
    </div>
  )
}
