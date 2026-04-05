"use client"

import { useState } from "react"
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Cell,
} from "recharts"
import { Plus, Trash2, Zap, TrendingDown, TrendingUp, Minus } from "lucide-react"
import { cn } from "@/lib/utils"
import api from "@/lib/api"

interface FactorImpact {
  factor: string
  factor_label: string
  shock_pct: number
  beta: number
  impact_pct: number
}
interface Scenario {
  id: string
  name: string
  description: string
  tag: string
  color: "red" | "green" | "amber"
  portfolio_impact: number
  severity: "severe" | "moderate" | "mild" | "positive"
  factor_impacts: FactorImpact[]
}
interface StressResult {
  scenarios: Scenario[]
  factor_sensitivity: { factor: string; label: string; beta: number }[]
  tickers: string[]
  weights: number[]
}

const ENERGY_TICKERS = ["ENB.TO", "SU.TO", "CNQ.TO", "TRP.TO", "CVE.TO", "CL=F"]
const MIXED_TICKERS  = ["XIU.TO", "RY.TO", "TD.TO", "SPY", "ENB.TO"]

const SEVERITY_STYLE: Record<string, string> = {
  severe:   "bg-red-50 border-red-200",
  moderate: "bg-amber-50 border-amber-200",
  mild:     "bg-yellow-50 border-yellow-200",
  positive: "bg-green-50 border-green-200",
}
const SEVERITY_LABEL: Record<string, string> = {
  severe: "text-red-700", moderate: "text-amber-700", mild: "text-yellow-700", positive: "text-green-700"
}

export default function StressTestPage() {
  const [positions, setPositions] = useState([
    { ticker: "ENB.TO", weight: "40" },
    { ticker: "SU.TO",  weight: "35" },
    { ticker: "CNQ.TO", weight: "25" },
  ])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [result, setResult]     = useState<StressResult | null>(null)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)

  const total = positions.reduce((s, p) => s + (parseFloat(p.weight) || 0), 0)
  const weightOk = Math.abs(total - 100) < 1

  const run = async () => {
    if (!weightOk) { setError("Weights must sum to 100%"); return }
    setLoading(true); setError(null)
    try {
      const res = await api.post("/risk/stress-test", {
        tickers: positions.map(p => p.ticker.toUpperCase().trim()),
        weights: positions.map(p => (parseFloat(p.weight) || 0) / 100),
      })
      setResult(res.data)
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? "Stress test failed")
    } finally {
      setLoading(false)
    }
  }

  const addRow  = () => setPositions(p => [...p, { ticker: "", weight: "0" }])
  const removeRow = (i: number) => setPositions(p => p.filter((_, idx) => idx !== i))
  const updateRow = (i: number, field: "ticker" | "weight", val: string) =>
    setPositions(p => p.map((r, idx) => idx === i ? { ...r, [field]: val } : r))

  const barData = result?.scenarios.map(s => ({
    name: s.name.replace("Energy ", "").replace(" Shock", "").replace("Global ", "Glob. "),
    impact: s.portfolio_impact,
    severity: s.severity,
  })) ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Energy Stress Test</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Portfolio P&L under 6 macro scenarios · Beta-adjusted factor impact
        </p>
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
                    min="0" max="100"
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
                Total: {total.toFixed(0)}%
              </span>
            </div>

            {/* Preset portfolios */}
            <div className="border-t border-border pt-3 space-y-2">
              <p className="text-xs text-slate-400">Presets</p>
              <button
                onClick={() => setPositions([
                  { ticker: "ENB.TO", weight: "40" },
                  { ticker: "SU.TO",  weight: "35" },
                  { ticker: "CNQ.TO", weight: "25" },
                ])}
                className="w-full text-left px-2.5 py-2 text-xs border border-border rounded-lg hover:bg-secondary text-slate-600"
              >
                <span className="font-medium">Energy Heavy</span> — ENB / SU / CNQ
              </button>
              <button
                onClick={() => setPositions([
                  { ticker: "XIU.TO", weight: "30" },
                  { ticker: "RY.TO",  weight: "30" },
                  { ticker: "ENB.TO", weight: "25" },
                  { ticker: "SPY",    weight: "15" },
                ])}
                className="w-full text-left px-2.5 py-2 text-xs border border-border rounded-lg hover:bg-secondary text-slate-600"
              >
                <span className="font-medium">Canadian Balanced</span> — TSX / Banks / Energy / US
              </button>
            </div>

            <button
              onClick={run}
              disabled={loading || !weightOk}
              className="w-full flex items-center justify-center gap-2 mt-4 py-2.5 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              <Zap className="w-4 h-4" />
              {loading ? "Running scenarios…" : "Run Stress Test"}
            </button>
            {error && <p className="text-red-600 text-xs mt-2">{error}</p>}
          </div>

          {/* Factor sensitivity */}
          {result && (
            <div className="bg-white border border-border rounded-xl card-shadow p-5">
              <h2 className="text-sm font-semibold text-slate-700 mb-3">Portfolio Factor Betas</h2>
              <div className="space-y-2">
                {result.factor_sensitivity.map(f => {
                  const abs = Math.abs(f.beta)
                  const positive = f.beta >= 0
                  return (
                    <div key={f.factor} className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-700 truncate">{f.label}</p>
                        <div className="flex items-center gap-1 mt-0.5">
                          <div className="flex-1 bg-secondary rounded-full h-1.5 overflow-hidden">
                            <div
                              className={cn("h-full rounded-full", positive ? "bg-blue-400" : "bg-red-400")}
                              style={{ width: `${Math.min(abs * 100, 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                      <span className={cn(
                        "text-xs font-mono font-semibold w-12 text-right",
                        f.beta > 0 ? "text-blue-600" : f.beta < 0 ? "text-red-600" : "text-slate-400"
                      )}>
                        {f.beta.toFixed(3)}
                      </span>
                    </div>
                  )
                })}
              </div>
              <p className="text-xs text-slate-400 mt-3">
                Beta = portfolio sensitivity to factor return. 1.0 means 1% factor move → ~1% portfolio move.
              </p>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="lg:col-span-2 space-y-4">
          {!result && !loading && (
            <div className="bg-white border border-border rounded-xl card-shadow p-10 flex flex-col items-center justify-center text-center gap-2 min-h-[200px]">
              <Zap className="w-8 h-8 text-slate-300" />
              <p className="text-slate-400 text-sm">Build your portfolio and run the stress test</p>
            </div>
          )}

          {loading && (
            <div className="bg-white border border-border rounded-xl card-shadow p-8 flex items-center justify-center text-slate-500 text-sm">
              <div className="text-center space-y-2">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                <p>Estimating factor betas and applying shocks…</p>
              </div>
            </div>
          )}

          {result && !loading && (
            <>
              {/* Summary bar chart */}
              <div className="bg-white border border-border rounded-xl card-shadow p-5">
                <h2 className="text-sm font-semibold text-slate-700 mb-1">Scenario Comparison</h2>
                <p className="text-xs text-slate-500 mb-3">Estimated portfolio P&L impact per scenario</p>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={barData} layout="vertical" margin={{ top: 4, right: 16, left: 80, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={v => `${v > 0 ? "+" : ""}${v}%`} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} width={80} />
                    <Tooltip formatter={(v: number) => [`${v > 0 ? "+" : ""}${v.toFixed(2)}%`, "Portfolio Impact"]} contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }} />
                    <ReferenceLine x={0} stroke="#94a3b8" />
                    <Bar dataKey="impact" radius={[0, 4, 4, 0]}>
                      {barData.map((entry, i) => (
                        <Cell
                          key={i}
                          fill={
                            entry.severity === "severe" ? "#dc2626"
                            : entry.severity === "moderate" ? "#f97316"
                            : entry.severity === "positive" ? "#16a34a"
                            : "#eab308"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Scenario cards */}
              <div className="space-y-3">
                {result.scenarios.map(s => {
                  const open = expanded === s.id
                  const pos  = s.portfolio_impact >= 0
                  return (
                    <div key={s.id} className={cn("border rounded-xl overflow-hidden transition-all", SEVERITY_STYLE[s.severity])}>
                      <button
                        className="w-full flex items-center gap-3 px-4 py-3 text-left"
                        onClick={() => setExpanded(open ? null : s.id)}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-900">{s.name}</span>
                            <span className="text-xs px-1.5 py-0.5 bg-white/70 rounded text-slate-500">{s.tag}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">{s.description}</p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {pos ? <TrendingUp className="w-4 h-4 text-green-600" /> : <TrendingDown className="w-4 h-4 text-red-600" />}
                          <span className={cn(
                            "text-lg font-bold font-mono",
                            pos ? "text-green-600" : "text-red-600"
                          )}>
                            {pos ? "+" : ""}{s.portfolio_impact.toFixed(2)}%
                          </span>
                          <span className={cn("text-xs capitalize font-medium px-1.5 py-0.5 rounded", SEVERITY_LABEL[s.severity])}>
                            {s.severity}
                          </span>
                        </div>
                      </button>

                      {open && (
                        <div className="px-4 pb-4 border-t border-black/5">
                          <p className="text-xs text-slate-500 mt-3 mb-2 font-medium uppercase tracking-wide">Factor breakdown</p>
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-slate-400 border-b border-black/10">
                                <th className="text-left pb-1 font-medium">Factor</th>
                                <th className="text-right pb-1 font-medium">Shock</th>
                                <th className="text-right pb-1 font-medium">Beta</th>
                                <th className="text-right pb-1 font-medium">Impact</th>
                              </tr>
                            </thead>
                            <tbody>
                              {s.factor_impacts.map(f => (
                                <tr key={f.factor} className="border-b border-black/5">
                                  <td className="py-1.5 text-slate-700">{f.factor_label}</td>
                                  <td className={cn("py-1.5 text-right font-mono", f.shock_pct >= 0 ? "text-green-600" : "text-red-600")}>
                                    {f.shock_pct > 0 ? "+" : ""}{f.shock_pct}%
                                  </td>
                                  <td className="py-1.5 text-right font-mono text-slate-600">{f.beta.toFixed(3)}</td>
                                  <td className={cn("py-1.5 text-right font-mono font-medium", f.impact_pct >= 0 ? "text-green-600" : "text-red-600")}>
                                    {f.impact_pct > 0 ? "+" : ""}{f.impact_pct.toFixed(2)}%
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              <p className="text-xs text-slate-400 text-center px-4">
                Impact estimated via OLS beta regression on 2 years of daily returns.
                Methodology: portfolio return ≈ Σ(βᵢ × factor shockᵢ). For illustration purposes.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
