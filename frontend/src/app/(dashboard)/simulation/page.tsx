"use client"

import { useState } from "react"
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts"
import { Plus, Trash2, Play, AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"
import api from "@/lib/api"

interface FanPoint {
  day: number; p10: number; p25: number; p50: number; p75: number; p90: number; pfe: number
}
interface SimResult {
  fan_chart: FanPoint[]
  terminal_distribution: number[]
  var: number; cvar: number; var_1d: number; var_10d: number
  max_pfe: number; expected_return: number
  n_simulations: number; horizon_days: number; confidence: number
  tickers: string[]; weights: number[]
}
interface VaRResult {
  var_1d: number; var_10d: number; cvar_1d: number
  distribution: { bin: number; count: number }[]
  contributions: { ticker: string; weight: number; var_1d: number; weighted_var: number }[]
  n_observations: number; confidence: number
}

const POPULAR = ["SPY", "QQQ", "ENB.TO", "SU.TO", "CNQ.TO", "RY.TO", "AAPL", "MSFT"]

export default function SimulationPage() {
  const [positions, setPositions] = useState([{ ticker: "SPY", weight: "60" }, { ticker: "QQQ", weight: "40" }])
  const [horizon, setHorizon] = useState("252")
  const [nsims, setNsims]     = useState("1000")
  const [conf, setConf]       = useState("0.95")
  const [tab, setTab]         = useState<"mc" | "var">("mc")

  const [mcResult, setMcResult]   = useState<SimResult | null>(null)
  const [varResult, setVarResult] = useState<VaRResult | null>(null)
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState<string | null>(null)

  const totalWeight = positions.reduce((s, p) => s + (parseFloat(p.weight) || 0), 0)
  const weightOk = Math.abs(totalWeight - 100) < 1

  const tickers = positions.map(p => p.ticker.toUpperCase().trim()).filter(Boolean)
  const weights = positions.map(p => (parseFloat(p.weight) || 0) / 100)

  const run = async () => {
    if (!weightOk) { setError("Weights must sum to 100%"); return }
    setLoading(true); setError(null)
    try {
      if (tab === "mc") {
        const res = await api.post("/risk/monte-carlo", {
          tickers, weights,
          horizon_days: parseInt(horizon),
          n_simulations: parseInt(nsims),
          confidence: parseFloat(conf),
        })
        setMcResult(res.data)
      } else {
        const res = await api.post("/risk/var", {
          tickers, weights,
          confidence: parseFloat(conf),
        })
        setVarResult(res.data)
      }
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? "Simulation failed")
    } finally {
      setLoading(false)
    }
  }

  const addRow = () => setPositions(p => [...p, { ticker: "", weight: "0" }])
  const removeRow = (i: number) => setPositions(p => p.filter((_, idx) => idx !== i))
  const updateRow = (i: number, field: "ticker" | "weight", val: string) =>
    setPositions(p => p.map((r, idx) => idx === i ? { ...r, [field]: val } : r))

  // Build histogram data for MC terminal distribution
  const buildTerminalHist = (vals: number[]) => {
    if (!vals.length) return []
    const min = Math.min(...vals), max = Math.max(...vals)
    const bins = 40
    const size = (max - min) / bins
    const counts = Array(bins).fill(0)
    vals.forEach(v => {
      const i = Math.min(Math.floor((v - min) / size), bins - 1)
      counts[i]++
    })
    return counts.map((c, i) => ({ bin: round2(min + i * size), count: c }))
  }

  const termHist = mcResult ? buildTerminalHist(mcResult.terminal_distribution) : []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Risk Simulation</h1>
        <p className="text-sm text-slate-500 mt-0.5">Monte Carlo GBM · Historical VaR/CVaR · Potential Future Exposure</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Inputs */}
        <div className="space-y-4">
          <div className="bg-white border border-border rounded-xl card-shadow p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">Portfolio</h2>

            <div className="space-y-2 mb-3">
              {positions.map((pos, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    placeholder="Ticker"
                    value={pos.ticker}
                    onChange={e => updateRow(i, "ticker", e.target.value.toUpperCase())}
                    className="flex-1 px-2.5 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 uppercase"
                  />
                  <input
                    type="number"
                    placeholder="%"
                    value={pos.weight}
                    min="0"
                    max="100"
                    onChange={e => updateRow(i, "weight", e.target.value)}
                    className="w-16 px-2.5 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  {positions.length > 1 && (
                    <button onClick={() => removeRow(i)} className="text-slate-400 hover:text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between mb-3">
              <button onClick={addRow} className="flex items-center gap-1 text-xs text-primary hover:underline">
                <Plus className="w-3 h-3" /> Add ticker
              </button>
              <span className={cn("text-xs font-medium", weightOk ? "text-green-600" : "text-amber-600")}>
                Total: {totalWeight.toFixed(0)}%
              </span>
            </div>

            {/* Popular tickers */}
            <div className="border-t border-border pt-3">
              <p className="text-xs text-slate-400 mb-2">Quick add</p>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR.map(t => (
                  <button
                    key={t}
                    onClick={() => setPositions(p => [...p, { ticker: t, weight: "0" }])}
                    className="px-2 py-0.5 text-xs bg-secondary rounded-md hover:bg-secondary/70 text-slate-600"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-border rounded-xl card-shadow p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-700">Settings</h2>

            {/* Mode toggle */}
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Mode</label>
              <div className="flex rounded-lg border border-border overflow-hidden">
                {([["mc", "Monte Carlo"], ["var", "Historical VaR"]] as const).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setTab(val)}
                    className={cn(
                      "flex-1 py-2 text-xs font-medium transition-colors",
                      tab === val ? "bg-primary text-white" : "bg-white text-slate-600 hover:bg-secondary"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {tab === "mc" && (
              <>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Horizon (days)</label>
                  <select
                    value={horizon}
                    onChange={e => setHorizon(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border rounded-lg"
                  >
                    <option value="30">30 days (~1 month)</option>
                    <option value="90">90 days (~1 quarter)</option>
                    <option value="252">252 days (~1 year)</option>
                    <option value="504">504 days (~2 years)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Simulations</label>
                  <select
                    value={nsims}
                    onChange={e => setNsims(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border rounded-lg"
                  >
                    <option value="500">500 (fast)</option>
                    <option value="1000">1 000 (standard)</option>
                    <option value="2000">2 000 (precise)</option>
                    <option value="5000">5 000 (slow)</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="text-xs text-slate-500 mb-1 block">Confidence Level</label>
              <div className="flex rounded-lg border border-border overflow-hidden">
                {[["0.95", "95%"], ["0.99", "99%"]].map(([val, label]) => (
                  <button key={val} onClick={() => setConf(val)}
                    className={cn("flex-1 py-2 text-sm font-medium transition-colors",
                      conf === val ? "bg-primary text-white" : "bg-white text-slate-600 hover:bg-secondary")}
                  >{label}</button>
                ))}
              </div>
            </div>

            <button
              onClick={run}
              disabled={loading || !weightOk}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              <Play className="w-4 h-4" />
              {loading ? "Running…" : "Run Simulation"}
            </button>
            {error && <p className="text-red-600 text-xs">{error}</p>}
          </div>
        </div>

        {/* Results */}
        <div className="lg:col-span-2 space-y-4">
          {tab === "mc" && !mcResult && !loading && (
            <EmptyState msg="Configure portfolio and run Monte Carlo simulation" />
          )}
          {tab === "var" && !varResult && !loading && (
            <EmptyState msg="Configure portfolio and run historical VaR analysis" />
          )}

          {loading && (
            <div className="bg-white border border-border rounded-xl card-shadow p-8 flex items-center justify-center text-slate-500 text-sm">
              <div className="text-center space-y-2">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                <p>Running {tab === "mc" ? `${nsims} simulations` : "historical analysis"}…</p>
              </div>
            </div>
          )}

          {/* Monte Carlo results */}
          {tab === "mc" && mcResult && !loading && (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: `VaR (${Math.round(mcResult.confidence * 100)}%)`, value: `${mcResult.var.toFixed(2)}%`, sub: `${mcResult.horizon_days}d horizon`, color: "text-red-600" },
                  { label: "CVaR (Expected Shortfall)", value: `${mcResult.cvar.toFixed(2)}%`, sub: "Tail loss", color: "text-red-600" },
                  { label: "1-Day VaR", value: `${mcResult.var_1d.toFixed(2)}%`, sub: "Historical", color: "text-amber-600" },
                  { label: "Max PFE", value: `${mcResult.max_pfe.toFixed(2)}%`, sub: "95th pct path", color: "text-amber-600" },
                ].map(({ label, value, sub, color }) => (
                  <div key={label} className="bg-white border border-border rounded-xl card-shadow p-4">
                    <p className="text-xs text-slate-500 leading-snug">{label}</p>
                    <p className={cn("text-xl font-bold mt-1", color)}>{value}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{sub}</p>
                  </div>
                ))}
              </div>

              {/* Fan chart */}
              <div className="bg-white border border-border rounded-xl card-shadow p-5">
                <h2 className="text-sm font-semibold text-slate-700 mb-1">Portfolio Path — Fan Chart</h2>
                <p className="text-xs text-slate-500 mb-3">
                  10th–90th percentile bands · PFE = {Math.round(mcResult.confidence * 100)}th pct exposure
                </p>
                <ResponsiveContainer width="100%" height={230}>
                  <AreaChart data={mcResult.fan_chart} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <defs>
                      {[
                        { id: "g90", color: "#bbf7d0", opacity: 0.5 },
                        { id: "g75", color: "#86efac", opacity: 0.5 },
                        { id: "g25", color: "#fca5a5", opacity: 0.5 },
                        { id: "g10", color: "#f87171", opacity: 0.4 },
                      ].map(({ id, color }) => (
                        <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={color} stopOpacity={0.6} />
                          <stop offset="95%" stopColor={color} stopOpacity={0.1} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} interval={Math.floor(mcResult.horizon_days / 6)} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={v => `${v > 0 ? "+" : ""}${v}%`} />
                    <Tooltip formatter={(v: number, n: string) => [`${v.toFixed(2)}%`, n]} contentStyle={{ fontSize: 11, borderRadius: 8, border: "1px solid #e2e8f0" }} />
                    <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 2" />
                    <Area type="monotone" dataKey="p90" fill="url(#g90)" stroke="#16a34a" strokeWidth={1} strokeDasharray="3 2" />
                    <Area type="monotone" dataKey="p75" fill="url(#g75)" stroke="#22c55e" strokeWidth={1} />
                    <Area type="monotone" dataKey="p50" fill="none" stroke="#2563eb" strokeWidth={2.5} />
                    <Area type="monotone" dataKey="p25" fill="url(#g25)" stroke="#f97316" strokeWidth={1} />
                    <Area type="monotone" dataKey="p10" fill="url(#g10)" stroke="#dc2626" strokeWidth={1} strokeDasharray="3 2" />
                    <Line type="monotone" dataKey="pfe" stroke="#7c3aed" strokeWidth={1.5} strokeDasharray="5 3" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
                <div className="flex flex-wrap gap-3 mt-2">
                  {[
                    { color: "#16a34a", label: "90th pct" },
                    { color: "#22c55e", label: "75th pct" },
                    { color: "#2563eb", label: "Median" },
                    { color: "#f97316", label: "25th pct" },
                    { color: "#dc2626", label: "10th pct" },
                    { color: "#7c3aed", label: "PFE (95th)" },
                  ].map(({ color, label }) => (
                    <span key={label} className="flex items-center gap-1 text-xs text-slate-500">
                      <span className="w-3 h-0.5 inline-block rounded" style={{ background: color }} />
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Terminal distribution */}
              <div className="bg-white border border-border rounded-xl card-shadow p-5">
                <h2 className="text-sm font-semibold text-slate-700 mb-1">Terminal Return Distribution</h2>
                <p className="text-xs text-slate-500 mb-3">
                  Distribution of {mcResult.n_simulations} simulated portfolio returns at day {mcResult.horizon_days}
                </p>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={termHist} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="bin" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} tickFormatter={v => `${v > 0 ? "+" : ""}${v.toFixed(0)}%`} interval={7} />
                    <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: number) => [v, "Simulations"]} labelFormatter={l => `Return: ${parseFloat(l).toFixed(1)}%`} contentStyle={{ fontSize: 11, borderRadius: 8, border: "1px solid #e2e8f0" }} />
                    <ReferenceLine x={mcResult.var} stroke="#dc2626" strokeDasharray="4 2" label={{ value: `VaR`, fontSize: 10, fill: "#dc2626", position: "top" }} />
                    <Bar dataKey="count" fill="#3b82f6" opacity={0.7} radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}

          {/* Historical VaR results */}
          {tab === "var" && varResult && !loading && (
            <>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: `${Math.round(varResult.confidence * 100)}% VaR (1-day)`, value: `${varResult.var_1d.toFixed(2)}%`, color: "text-red-600" },
                  { label: `${Math.round(varResult.confidence * 100)}% VaR (10-day)`, value: `${varResult.var_10d.toFixed(2)}%`, color: "text-red-600" },
                  { label: "CVaR / Expected Shortfall", value: `${varResult.cvar_1d.toFixed(2)}%`, color: "text-red-600" },
                ].map(({ label, value, color }) => (
                  <div key={label} className="bg-white border border-border rounded-xl card-shadow p-4">
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className={cn("text-2xl font-bold mt-1", color)}>{value}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{varResult.n_observations} observations</p>
                  </div>
                ))}
              </div>

              {/* P&L histogram */}
              <div className="bg-white border border-border rounded-xl card-shadow p-5">
                <h2 className="text-sm font-semibold text-slate-700 mb-1">Daily Return Distribution</h2>
                <p className="text-xs text-slate-500 mb-3">2 years of daily portfolio returns · VaR marked</p>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={varResult.distribution} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="bin" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} tickFormatter={v => `${parseFloat(v).toFixed(1)}%`} interval={7} />
                    <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: number) => [v, "Days"]} labelFormatter={l => `Return: ${parseFloat(l).toFixed(2)}%`} contentStyle={{ fontSize: 11, borderRadius: 8, border: "1px solid #e2e8f0" }} />
                    <ReferenceLine x={varResult.var_1d} stroke="#dc2626" strokeDasharray="4 2" label={{ value: `VaR`, fontSize: 10, fill: "#dc2626", position: "top" }} />
                    <Bar dataKey="count" fill="#3b82f6" opacity={0.7} radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Per-asset contributions */}
              <div className="bg-white border border-border rounded-xl card-shadow p-5">
                <h2 className="text-sm font-semibold text-slate-700 mb-3">VaR Contributions by Asset</h2>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500 border-b border-border">
                      <th className="text-left pb-2 font-medium">Ticker</th>
                      <th className="text-right pb-2 font-medium">Weight</th>
                      <th className="text-right pb-2 font-medium">Asset VaR 1d</th>
                      <th className="text-right pb-2 font-medium">Wtd Contribution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {varResult.contributions.map(c => (
                      <tr key={c.ticker} className="border-b border-border/50">
                        <td className="py-2 font-medium text-slate-900">{c.ticker}</td>
                        <td className="py-2 text-right text-slate-600">{(c.weight * 100).toFixed(1)}%</td>
                        <td className="py-2 text-right text-red-600 font-mono">{c.var_1d.toFixed(2)}%</td>
                        <td className="py-2 text-right text-red-600 font-mono">{c.weighted_var.toFixed(2)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function EmptyState({ msg }: { msg: string }) {
  return (
    <div className="bg-white border border-border rounded-xl card-shadow p-10 flex flex-col items-center justify-center text-center gap-2 min-h-[200px]">
      <Play className="w-8 h-8 text-slate-300" />
      <p className="text-slate-400 text-sm">{msg}</p>
    </div>
  )
}

function round2(n: number) { return Math.round(n * 100) / 100 }
