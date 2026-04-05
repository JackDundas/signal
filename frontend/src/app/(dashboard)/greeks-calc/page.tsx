"use client"

import { useState } from "react"
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from "recharts"
import { cn } from "@/lib/utils"
import api from "@/lib/api"

interface GreeksResult {
  price: number
  delta: number
  gamma: number
  theta: number
  vega: number
  rho: number
  intrinsic_value: number
  time_value: number
  dollar_delta: number
  dollar_gamma: number
  dollar_theta: number
  dollar_vega: number
  moneyness: "ITM" | "ATM" | "OTM"
  breakeven: number
  pnl_at_expiry: { spot: number; pnl: number }[]
}

const GREEK_INFO: Record<string, { label: string; desc: string; sign: "pos" | "neg" | "neutral" }> = {
  delta: { label: "Delta (Δ)", desc: "Change in option price per $1 move in underlying", sign: "pos" },
  gamma: { label: "Gamma (Γ)", desc: "Rate of change in delta per $1 move", sign: "pos" },
  theta: { label: "Theta (Θ)", desc: "Daily time decay — P&L lost per day", sign: "neg" },
  vega:  { label: "Vega (ν)", desc: "Change in option price per 1% move in implied vol", sign: "pos" },
  rho:   { label: "Rho (ρ)", desc: "Change in option price per 1% move in risk-free rate", sign: "neutral" },
}

export default function GreeksCalcPage() {
  const [spot, setSpot]     = useState("150")
  const [strike, setStrike] = useState("150")
  const [dte, setDte]       = useState("30")
  const [vol, setVol]       = useState("25")
  const [rfr, setRfr]       = useState("4.5")
  const [type, setType]     = useState<"call" | "put">("call")
  const [qty, setQty]       = useState("1")

  const [result, setResult] = useState<GreeksResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]   = useState<string | null>(null)

  const calculate = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.post("/risk/greeks", {
        spot:            parseFloat(spot),
        strike:          parseFloat(strike),
        days_to_expiry:  parseInt(dte),
        risk_free_rate:  parseFloat(rfr) / 100,
        volatility:      parseFloat(vol) / 100,
        option_type:     type,
        quantity:        parseInt(qty),
      })
      setResult(res.data)
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? "Calculation failed")
    } finally {
      setLoading(false)
    }
  }

  const moneynessColor = {
    ITM: "text-green-600 bg-green-50 border-green-200",
    ATM: "text-amber-600 bg-amber-50 border-amber-200",
    OTM: "text-red-600 bg-red-50 border-red-200",
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Options Greeks Calculator</h1>
        <p className="text-sm text-slate-500 mt-0.5">Black-Scholes pricer — Delta, Gamma, Theta, Vega, Rho</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Inputs */}
        <div className="bg-white border border-border rounded-xl card-shadow p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700">Parameters</h2>

          {/* Option type toggle */}
          <div>
            <label className="text-xs text-slate-500 mb-1 block">Option Type</label>
            <div className="flex rounded-lg border border-border overflow-hidden">
              {(["call", "put"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={cn(
                    "flex-1 py-2 text-sm font-medium capitalize transition-colors",
                    type === t
                      ? t === "call" ? "bg-green-600 text-white" : "bg-red-600 text-white"
                      : "bg-white text-slate-600 hover:bg-secondary"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {[
            { label: "Spot Price ($)", value: spot, set: setSpot, step: "0.5" },
            { label: "Strike Price ($)", value: strike, set: setStrike, step: "0.5" },
            { label: "Days to Expiry", value: dte, set: setDte, step: "1", min: "1" },
            { label: "Implied Volatility (%)", value: vol, set: setVol, step: "1", min: "1" },
            { label: "Risk-Free Rate (%)", value: rfr, set: setRfr, step: "0.1" },
            { label: "Contracts (qty × 100 shares)", value: qty, set: setQty, step: "1", min: "1" },
          ].map(({ label, value, set, step, min }) => (
            <div key={label}>
              <label className="text-xs text-slate-500 mb-1 block">{label}</label>
              <input
                type="number"
                value={value}
                step={step}
                min={min}
                onChange={(e) => set(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          ))}

          {/* Vol slider */}
          <div>
            <label className="text-xs text-slate-500 mb-1 block">
              Vol slider: <span className="font-medium text-slate-700">{vol}%</span>
            </label>
            <input
              type="range" min="1" max="150" step="1"
              value={vol}
              onChange={(e) => setVol(e.target.value)}
              className="w-full accent-primary"
            />
          </div>

          <button
            onClick={calculate}
            disabled={loading}
            className="w-full py-2.5 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {loading ? "Calculating…" : "Calculate Greeks"}
          </button>

          {error && <p className="text-red-600 text-xs">{error}</p>}
        </div>

        {/* Results */}
        <div className="lg:col-span-2 space-y-4">
          {!result ? (
            <div className="bg-white border border-border rounded-xl card-shadow p-8 flex items-center justify-center text-slate-400 text-sm h-full min-h-[200px]">
              Enter parameters and click Calculate to see results
            </div>
          ) : (
            <>
              {/* Summary row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-border rounded-xl card-shadow p-4">
                  <p className="text-xs text-slate-500">Option Price</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">${result.price.toFixed(4)}</p>
                  <p className="text-xs text-slate-400 mt-1">per share</p>
                </div>
                <div className="bg-white border border-border rounded-xl card-shadow p-4">
                  <p className="text-xs text-slate-500">Intrinsic / Time</p>
                  <p className="text-lg font-bold text-slate-900 mt-1">
                    ${result.intrinsic_value.toFixed(2)} / ${result.time_value.toFixed(2)}
                  </p>
                </div>
                <div className="bg-white border border-border rounded-xl card-shadow p-4">
                  <p className="text-xs text-slate-500">Moneyness</p>
                  <span className={cn(
                    "inline-block mt-1 px-2.5 py-1 text-sm font-bold rounded-md border",
                    moneynessColor[result.moneyness]
                  )}>
                    {result.moneyness}
                  </span>
                </div>
                <div className="bg-white border border-border rounded-xl card-shadow p-4">
                  <p className="text-xs text-slate-500">Breakeven</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">${result.breakeven.toFixed(2)}</p>
                </div>
              </div>

              {/* Greeks grid */}
              <div className="bg-white border border-border rounded-xl card-shadow p-5">
                <h2 className="text-sm font-semibold text-slate-700 mb-3">Greeks</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(GREEK_INFO).map(([key, info]) => {
                    const raw = result[key as keyof GreeksResult] as number
                    const dollar = result[`dollar_${key}` as keyof GreeksResult] as number | undefined
                    const negative = raw < 0
                    return (
                      <div key={key} className="bg-secondary/30 rounded-lg p-3">
                        <p className="text-xs font-medium text-slate-500">{info.label}</p>
                        <p className={cn(
                          "text-xl font-bold mt-1",
                          info.sign === "neg" ? "text-red-600" : info.sign === "pos" ? "text-green-600" : "text-slate-800"
                        )}>
                          {raw.toFixed(key === "gamma" ? 5 : 4)}
                        </p>
                        {dollar !== undefined && (
                          <p className={cn("text-xs mt-0.5 font-medium", negative ? "text-red-500" : "text-slate-500")}>
                            ${dollar.toFixed(2)} / contract
                          </p>
                        )}
                        <p className="text-xs text-slate-400 mt-1 leading-snug">{info.desc}</p>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* P&L at expiry chart */}
              <div className="bg-white border border-border rounded-xl card-shadow p-5">
                <h2 className="text-sm font-semibold text-slate-700 mb-1">P&L at Expiry</h2>
                <p className="text-xs text-slate-500 mb-3">
                  Total P&L across {qty} contract{parseInt(qty) !== 1 ? "s" : ""} ({parseInt(qty) * 100} shares)
                </p>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={result.pnl_at_expiry} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis
                      dataKey="spot"
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                      interval={9}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <Tooltip
                      formatter={(v: number) => [`$${v.toFixed(2)}`, "P&L"]}
                      labelFormatter={(l) => `Spot: $${l}`}
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }}
                    />
                    <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 2" />
                    <ReferenceLine
                      x={parseFloat(spot)}
                      stroke="#2563eb"
                      strokeDasharray="4 2"
                      label={{ value: "Current", position: "top", fontSize: 10, fill: "#2563eb" }}
                    />
                    <Line
                      type="monotone"
                      dataKey="pnl"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
