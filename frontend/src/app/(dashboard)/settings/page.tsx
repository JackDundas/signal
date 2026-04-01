"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import {
  Settings, Key, CheckCircle2, Circle,
  ExternalLink, Eye, EyeOff, Save, Loader2, Zap,
} from "lucide-react"
import toast from "react-hot-toast"
import axios from "axios"

interface ApiKeyField {
  key: string
  label: string
  badge?: { text: string; color: string }
  description: string
  placeholder: string
  docsUrl: string
  cost: string
  envKey: string
}

const API_KEYS: ApiKeyField[] = [
  {
    key: "groq",
    label: "Groq",
    badge: { text: "FREE", color: "green" },
    description: "Powers all AI features for free: bear/bull analysis, morning digest, news summaries. Uses Llama 3.3 70B — fast and accurate.",
    placeholder: "gsk_...",
    docsUrl: "https://console.groq.com/",
    cost: "100% free · 14,400 requests/day · No credit card",
    envKey: "GROQ_API_KEY",
  },
  {
    key: "anthropic",
    label: "Anthropic (Claude) — Optional",
    description: "Paid alternative to Groq. Uses Claude Sonnet for richer analysis. Only needed if you prefer Claude over Llama.",
    placeholder: "sk-ant-api03-...",
    docsUrl: "https://console.anthropic.com/",
    cost: "Pay-per-use · ~$2–5/day for typical usage",
    envKey: "ANTHROPIC_API_KEY",
  },
  {
    key: "polygon",
    label: "Polygon.io",
    description: "Real-time options chains for the Greeks dashboard. Enables live GEX by strike, vol surface, vanna/charm.",
    placeholder: "your_polygon_api_key",
    docsUrl: "https://polygon.io/",
    cost: "Starter plan ~$29/mo",
    envKey: "POLYGON_API_KEY",
  },
  {
    key: "newsapi",
    label: "NewsAPI",
    badge: { text: "FREE", color: "green" },
    description: "Adds 30+ extra articles per refresh beyond the built-in RSS feeds.",
    placeholder: "your_newsapi_key",
    docsUrl: "https://newsapi.org/",
    cost: "Free developer tier · 100 req/day",
    envKey: "NEWS_API_KEY",
  },
  {
    key: "alpha_vantage",
    label: "Alpha Vantage",
    badge: { text: "FREE", color: "green" },
    description: "Additional market data, Canadian stocks, and economic indicators.",
    placeholder: "your_alpha_vantage_key",
    docsUrl: "https://www.alphavantage.co/support/#api-key",
    cost: "Free tier available",
    envKey: "ALPHA_VANTAGE_API_KEY",
  },
]

export default function SettingsPage() {
  const [values, setValues]   = useState<Record<string, string>>({})
  const [visible, setVisible] = useState<Record<string, boolean>>({})
  const [saving, setSaving]   = useState(false)
  const [health, setHealth]   = useState<Record<string, boolean> | null>(null)
  const [provider, setProvider] = useState<string>("groq")

  const checkHealth = async () => {
    try {
      const res = await axios.get("/api/../health")
      setHealth({
        groq:          res.data.ai_enabled && res.data.ai_provider === "groq",
        anthropic:     res.data.ai_enabled && res.data.ai_provider === "anthropic",
        polygon:       res.data.polygon_enabled,
        newsapi:       res.data.newsapi_enabled,
        alpha_vantage: false,
      })
      setProvider(res.data.ai_provider || "groq")
    } catch {
      toast.error("Could not reach backend")
    }
  }

  useState(() => { checkHealth() })

  const handleSave = async () => {
    setSaving(true)
    try {
      await axios.post("/api/settings/api-keys", values)
      toast.success("Keys saved — backend will reload automatically", { duration: 4000 })
      await checkHealth()
    } catch {
      toast.error("Save failed — add keys manually to backend/.env")
    } finally {
      setSaving(false)
    }
  }

  const statusItems = [
    { key: "groq",          label: "AI (Groq)" },
    { key: "anthropic",     label: "AI (Claude)" },
    { key: "polygon",       label: "Live Greeks" },
    { key: "newsapi",       label: "NewsAPI" },
  ]

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Configure API keys to unlock features. Keys are stored in{" "}
          <code className="text-xs bg-secondary px-1.5 py-0.5 rounded font-mono">backend/.env</code>
        </p>
      </div>

      {/* Feature status */}
      {health && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {statusItems.map(f => (
            <div key={f.key} className={cn(
              "flex items-center gap-2 p-3 rounded-lg border text-sm",
              health[f.key] ? "border-green-500/30 bg-green-500/5" : "border-border bg-card"
            )}>
              {health[f.key]
                ? <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                : <Circle className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
              <span className={health[f.key] ? "text-green-400" : "text-muted-foreground"}>
                {f.label}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Quick start banner if no AI is active */}
      {health && !health.groq && !health.anthropic && (
        <div className="bg-primary/10 border border-primary/30 rounded-lg p-4 flex items-start gap-3">
          <Zap className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-foreground">Get AI analysis for free in 2 minutes</p>
            <p className="text-xs text-muted-foreground mt-1">
              1. Sign up at{" "}
              <a href="https://console.groq.com/" target="_blank" rel="noopener noreferrer"
                className="text-primary hover:underline">console.groq.com</a>{" "}
              (no credit card) · 2. Create an API key · 3. Paste it below and hit Save
            </p>
          </div>
        </div>
      )}

      {/* API key cards */}
      <div className="space-y-4">
        {API_KEYS.map(field => (
          <div key={field.key} className={cn(
            "bg-card border rounded-lg p-5",
            field.key === "groq" ? "border-primary/30" : "border-border"
          )}>
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-primary flex-shrink-0" />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-foreground text-sm">{field.label}</h3>
                    {field.badge && (
                      <span className={cn(
                        "text-xs px-1.5 py-0.5 rounded border",
                        field.badge.color === "green"
                          ? "bg-green-500/20 text-green-400 border-green-500/30"
                          : "bg-primary/20 text-primary border-primary/30"
                      )}>
                        {field.badge.text}
                      </span>
                    )}
                    {health?.[field.key] && (
                      <span className="text-xs bg-green-500/20 text-green-400 border border-green-500/30 px-1.5 py-0.5 rounded flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">{field.description}</p>
                </div>
              </div>
              <a
                href={field.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-primary hover:underline flex-shrink-0 ml-4"
              >
                Get key <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="relative">
              <input
                type={visible[field.key] ? "text" : "password"}
                placeholder={field.placeholder}
                value={values[field.key] || ""}
                onChange={e => setValues(prev => ({ ...prev, [field.key]: e.target.value }))}
                className="w-full pr-10 pl-3 py-2 bg-secondary border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary font-mono"
              />
              <button
                onClick={() => setVisible(prev => ({ ...prev, [field.key]: !prev[field.key] }))}
                className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
              >
                {visible[field.key] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              <span className="font-mono">{field.envKey}</span> · {field.cost}
            </p>
          </div>
        ))}
      </div>

      {/* Manual instructions */}
      <div className="bg-card border border-amber-500/20 rounded-lg p-5">
        <h3 className="font-semibold text-amber-400 text-sm mb-2 flex items-center gap-2">
          <Settings className="w-4 h-4" />
          Manual Setup (More Secure)
        </h3>
        <p className="text-sm text-muted-foreground mb-3">
          Add keys directly to{" "}
          <code className="font-mono text-xs bg-secondary px-1.5 py-0.5 rounded">backend/.env</code>{" "}
          then restart the backend:
        </p>
        <pre className="text-xs bg-secondary rounded-md p-3 font-mono text-foreground overflow-x-auto">{`# backend/.env
AI_PROVIDER=groq
GROQ_API_KEY=gsk_...

# Restart:
pkill -f uvicorn && cd backend && python3 -m uvicorn app.main:app --port 8000`}</pre>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving || Object.keys(values).filter(k => values[k]).length === 0}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-md text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save & Apply
        </button>
      </div>
    </div>
  )
}
