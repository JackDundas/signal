"use client"

import { useEffect, useState } from "react"
import { alertsApi } from "@/lib/api"
import { cn, relativeTime } from "@/lib/utils"
import type { Alert } from "@/types"
import {
  Bell, BellOff, CheckCheck, Trash2,
  AlertTriangle, Info, TrendingDown, Activity, Loader2,
} from "lucide-react"
import toast from "react-hot-toast"

const SEVERITY_STYLES: Record<string, string> = {
  critical: "border-red-500/40 bg-red-500/5",
  high:     "border-red-500/20 bg-red-500/5",
  medium:   "border-amber-500/20 bg-amber-500/5",
  low:      "border-border bg-card",
}

const SEVERITY_BADGE: Record<string, string> = {
  critical: "bg-red-500/20 text-red-400 border-red-500/30",
  high:     "bg-red-500/10 text-red-400 border-red-500/20",
  medium:   "bg-amber-500/10 text-amber-400 border-amber-500/20",
  low:      "bg-secondary text-muted-foreground border-border",
}

const TYPE_ICONS: Record<string, any> = {
  price:  TrendingDown,
  news:   Info,
  greeks: Activity,
  macro:  AlertTriangle,
}

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<"all" | "unread">("all")

  const load = async () => {
    setLoading(true)
    try {
      const res = await alertsApi.getAll()
      setAlerts(res.data)
    } catch {
      toast.error("Failed to load alerts")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleMarkRead = async (id: string) => {
    await alertsApi.markRead(id)
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, read: true } : a))
  }

  const handleMarkAllRead = async () => {
    await alertsApi.markAllRead()
    setAlerts(prev => prev.map(a => ({ ...a, read: true })))
    toast.success("All alerts marked as read")
  }

  const handleDismiss = async (id: string) => {
    await alertsApi.dismiss(id)
    setAlerts(prev => prev.filter(a => a.id !== id))
  }

  const displayed = filter === "unread" ? alerts.filter(a => !a.read) : alerts
  const unreadCount = alerts.filter(a => !a.read).length

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Alerts</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Price movements, news triggers, and Greeks changes
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="flex items-center gap-2 px-4 py-2 bg-secondary border border-border rounded-md text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all read ({unreadCount})
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 border-b border-border">
        {(["all", "unread"] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px capitalize",
              filter === f
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {f === "unread" ? `Unread (${unreadCount})` : "All Alerts"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : displayed.length === 0 ? (
        <EmptyAlerts filter={filter} />
      ) : (
        <div className="space-y-2">
          {displayed.map(alert => (
            <AlertRow
              key={alert.id}
              alert={alert}
              onMarkRead={handleMarkRead}
              onDismiss={handleDismiss}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function AlertRow({
  alert,
  onMarkRead,
  onDismiss,
}: {
  alert: Alert
  onMarkRead: (id: string) => void
  onDismiss: (id: string) => void
}) {
  const Icon = TYPE_ICONS[alert.type] ?? Info

  return (
    <div
      className={cn(
        "flex items-start gap-4 p-4 rounded-lg border transition-colors",
        SEVERITY_STYLES[alert.severity],
        !alert.read && "ring-1 ring-primary/10"
      )}
    >
      <div className="flex-shrink-0 mt-0.5">
        <Icon className={cn(
          "w-4 h-4",
          alert.severity === "critical" || alert.severity === "high" ? "text-red-400" :
          alert.severity === "medium" ? "text-amber-400" : "text-muted-foreground"
        )} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          {alert.symbol && (
            <span className="font-mono font-bold text-sm text-foreground">{alert.symbol}</span>
          )}
          <span className={cn("text-xs px-2 py-0.5 rounded border capitalize", SEVERITY_BADGE[alert.severity])}>
            {alert.severity}
          </span>
          <span className="text-xs text-muted-foreground bg-secondary px-2 py-0.5 rounded capitalize">
            {alert.type}
          </span>
          {!alert.read && (
            <span className="w-2 h-2 bg-primary rounded-full flex-shrink-0" />
          )}
        </div>
        <p className="text-sm text-foreground leading-relaxed">{alert.message}</p>
        <p className="text-xs text-muted-foreground mt-1">{relativeTime(alert.created_at)}</p>
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {!alert.read && (
          <button
            onClick={() => onMarkRead(alert.id)}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="Mark as read"
          >
            <CheckCheck className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          onClick={() => onDismiss(alert.id)}
          className="p-1.5 rounded-md text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
          title="Dismiss"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

function EmptyAlerts({ filter }: { filter: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <BellOff className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-30" />
      <h3 className="text-lg font-semibold text-foreground mb-2">
        {filter === "unread" ? "All caught up" : "No alerts"}
      </h3>
      <p className="text-sm text-muted-foreground max-w-sm">
        {filter === "unread"
          ? "You have no unread alerts. Alerts appear here when price levels are triggered or important news arrives."
          : "Alerts will appear here when price levels are hit, significant news lands, or Greeks thresholds are breached."}
      </p>
    </div>
  )
}
