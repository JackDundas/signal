"use client"

import { useState, useEffect } from "react"
import { Bell, Search, RefreshCw } from "lucide-react"
import { cn, formatPct, getChangeClass } from "@/lib/utils"
import { marketApi, alertsApi } from "@/lib/api"
import type { MarketSummary, Alert } from "@/types"

const INDICES = ["SPY", "TSX", "QQQ", "IWM", "VIX", "DXY", "USDCAD", "GC=F", "CL=F"]

export function TopBar() {
  const [indices, setIndices] = useState<MarketSummary[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [search, setSearch] = useState("")
  const [refreshing, setRefreshing] = useState(false)

  const unreadAlerts = alerts.filter((a) => !a.read).length

  useEffect(() => {
    marketApi.getIndices().then((r) => setIndices(r.data)).catch(() => {})
    alertsApi.getAll().then((r) => setAlerts(r.data)).catch(() => {})
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await marketApi.getIndices().then((r) => setIndices(r.data))
    } finally {
      setTimeout(() => setRefreshing(false), 800)
    }
  }

  return (
    <header className="h-14 border-b border-border bg-white flex items-center gap-4 px-4 sticky top-0 z-40" style={{ boxShadow: "0 1px 3px rgba(15,23,35,0.06)" }}>
      {/* Ticker tape */}
      <div className="flex-1 overflow-hidden">
        <div className="flex items-center gap-6 animate-ticker whitespace-nowrap">
          {[...indices, ...indices].map((idx, i) => (
            <span key={i} className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground font-medium">{idx.index}</span>
              <span className="font-mono text-foreground">{idx.value.toLocaleString()}</span>
              <span className={cn("font-mono text-xs", getChangeClass(idx.change_pct))}>
                {formatPct(idx.change_pct)}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={handleRefresh}
          className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
        </button>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search ticker..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 py-1.5 text-sm bg-secondary border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary w-44"
          />
        </div>

        <button className="relative p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
          <Bell className="w-4 h-4" />
          {unreadAlerts > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 rounded-full text-white text-xs flex items-center justify-center">
              {unreadAlerts > 9 ? "9+" : unreadAlerts}
            </span>
          )}
        </button>

        <div className="w-px h-6 bg-border mx-1" />
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs font-bold">
            JD
          </div>
          {!false && <span className="text-sm text-muted-foreground hidden lg:block">Jack</span>}
        </div>
      </div>
    </header>
  )
}
