import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"
import { Sentiment } from "@/types"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(value: number, currency = "USD", decimals = 2): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

export function formatNumber(value: number, decimals = 2): string {
  if (Math.abs(value) >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1)}B`
  }
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`
  }
  return value.toFixed(decimals)
}

export function formatPct(value: number, decimals = 2): string {
  const sign = value >= 0 ? "+" : ""
  return `${sign}${value.toFixed(decimals)}%`
}

export function formatChange(value: number, currency = "USD"): string {
  const sign = value >= 0 ? "+" : ""
  return `${sign}${formatCurrency(value, currency)}`
}

export function sentimentColor(sentiment: Sentiment): string {
  switch (sentiment) {
    case "bear": return "text-red-600"
    case "bull": return "text-green-600"
    case "neutral": return "text-amber-600"
  }
}

export function sentimentBg(sentiment: Sentiment): string {
  switch (sentiment) {
    case "bear": return "bg-red-500/10 text-red-600 border-red-500/20"
    case "bull": return "bg-green-500/10 text-green-600 border-green-500/20"
    case "neutral": return "bg-amber-500/10 text-amber-600 border-amber-500/20"
  }
}

export function sentimentLabel(sentiment: Sentiment): string {
  switch (sentiment) {
    case "bear": return "Bearish"
    case "bull": return "Bullish"
    case "neutral": return "Neutral"
  }
}

export function relativeTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric" })
}

export function getChangeClass(value: number): string {
  if (value > 0) return "text-green-600"
  if (value < 0) return "text-red-600"
  return "text-muted-foreground"
}

export function getRiskLabel(score: number): { label: string; color: string } {
  if (score >= 8) return { label: "High Risk", color: "text-red-400" }
  if (score >= 5) return { label: "Moderate Risk", color: "text-amber-400" }
  return { label: "Low Risk", color: "text-green-400" }
}
